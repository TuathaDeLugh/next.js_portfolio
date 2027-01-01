import { randomUUID } from 'node:crypto';
import { createTransport } from 'nodemailer';
import { ME } from '../../../content/live';
import { checkLetter, type Letter } from '../../../lib/letter';
import { createLimit } from '../../../lib/limit';
import { hasDatabase, letters } from '../../../server/db';
import { latest } from '../../../server/site';

export const runtime = 'nodejs';

const BIGGEST = 20_000;
const MINUTES = 60_000;
// Kept in memory, so each running copy of the site counts for itself.
const perVisitor = createLimit(5, 10 * MINUTES);
const everyone = createLimit(100, 60 * MINUTES);

const answer = (status: number, body: object) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** The body as text, or null once it turns out bigger than any real letter. It stops reading there. */
async function read(request: Request) {
  if (Number(request.headers.get('content-length')) > BIGGEST) return null;
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let text = '';
  for (let size = 0; reader; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > BIGGEST) {
      void reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

const sender = () => process.env.CONTACT_FROM || process.env.SMTP_USER;
const canMail = () => Boolean(process.env.SMTP_HOST && sender());

async function mail(letter: Letter) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, CONTACT_TO } = process.env;
  const port = Number(SMTP_PORT) || 587;
  // Without the database, the address in the files still does.
  if (!CONTACT_TO) await latest().catch(() => {});
  await createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  }).sendMail({
    from: { name: 'Portfolio', address: sender()! },
    to: CONTACT_TO || ME.email,
    replyTo: { name: letter.name, address: letter.email },
    subject: `Message from ${letter.name}`,
    text: `${letter.message}\n\n${letter.name}\n${letter.email}\n`,
  });
}

const keep = async (letter: Letter) => void (await (await letters()).insertOne({ _id: randomUUID(), at: new Date(), read: false, ...letter }));

export async function POST(request: Request) {
  // Only this site's own form. Browsers set these headers and pages can't fake them.
  const origin = request.headers.get('origin');
  const from = request.headers.get('sec-fetch-site');
  if ((from && from !== 'same-origin') || (origin && URL.parse(origin)?.host !== request.headers.get('host'))) return answer(403, { problem: 'refused' });

  let input: Record<string, unknown>;
  try {
    const raw = await read(request);
    if (raw === null) return answer(413, { problem: 'invalid', mistakes: { message: 'Your message is too long to send from here.' } });
    input = JSON.parse(raw);
    if (typeof input !== 'object' || input === null) throw new TypeError();
  } catch {
    return answer(400, { problem: 'invalid', mistakes: {} });
  }

  const { letter, mistakes } = checkLetter(input);
  if (Object.keys(mistakes).length) return answer(400, { problem: 'invalid', mistakes });
  // People never see this field. Tell a robot it worked and drop the message.
  if (input.website) return answer(200, { sent: true });

  const visitor = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  if (!perVisitor(visitor) || !everyone('all')) return answer(429, { problem: 'busy' });

  // It's emailed to me and kept for the admin page. One of the two is enough for it to have arrived.
  const ways = [canMail() && mail(letter), hasDatabase() && keep(letter)].filter((way) => way !== false);
  if (!ways.length) return answer(503, { problem: 'off' });
  const done = await Promise.allSettled(ways);
  // The reason goes in the server's log. Never the letter itself.
  for (const one of done) if (one.status === 'rejected') console.error('A contact message could not be sent or kept:', one.reason instanceof Error ? one.reason.message : one.reason);
  return done.some(({ status }) => status === 'fulfilled') ? answer(200, { sent: true }) : answer(502, { problem: 'failed' });
}
