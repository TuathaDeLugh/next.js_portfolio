import { randomUUID } from 'node:crypto';
import { checkNote } from '../../../lib/flower';
import { createLimit } from '../../../lib/limit';
import { flowers, hasDatabase } from '../../../server/db';
import { answer, fieldsOf, ours, visitorOf } from '../../../server/post';

export const runtime = 'nodejs';

const MINUTES = 60_000;
/** With this many waiting, no more are taken until I've been through them. */
const WAITING = 300;
// Kept in memory, so each running copy of the site counts for itself.
const perVisitor = createLimit(3, 10 * MINUTES);
const everyone = createLimit(60, 60 * MINUTES);

export async function POST(request: Request) {
  if (!ours(request)) return answer(403, { problem: 'refused' });
  const input = await fieldsOf(request);
  if (input === 'big') return answer(413, { problem: 'invalid', mistakes: { note: 'Your note is too long.' } });
  if (input === 'broken') return answer(400, { problem: 'invalid', mistakes: {} });
  const { flower, slips } = checkNote(input);
  if (Object.keys(slips).length) return answer(400, { problem: 'invalid', mistakes: slips });
  // People never see this field. Tell a robot it worked and drop the note.
  if (input.website) return answer(200, { sent: true });
  if (!hasDatabase()) return answer(503, { problem: 'off' });
  if (!perVisitor(visitorOf(request)) || !everyone('all')) return answer(429, { problem: 'busy' });
  try {
    const all = await flowers();
    if ((await all.countDocuments({ planted: null }, { limit: WAITING })) >= WAITING) return answer(429, { problem: 'busy' });
    await all.insertOne({ _id: randomUUID(), at: new Date(), planted: null, ...flower });
    return answer(200, { sent: true });
  } catch (error) {
    // The reason goes in the server's log. Never the note itself.
    console.error('A flower could not be kept:', error instanceof Error ? error.message : error);
    return answer(502, { problem: 'failed' });
  }
}
