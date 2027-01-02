/** What every form that anyone can send has in common. */

const BIGGEST = 20_000;

export const answer = (status: number, body: object) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Whether it comes from this site's own pages. Browsers set these headers and pages can't fake them. */
export function ours(request: Request) {
  const origin = request.headers.get('origin');
  const from = request.headers.get('sec-fetch-site');
  return !((from && from !== 'same-origin') || (origin && URL.parse(origin)?.host !== request.headers.get('host')));
}

export const visitorOf = (request: Request) => request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';

/** The body as text, or null once it turns out bigger than anything a person writes here. It stops reading there. */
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

/** The fields that were sent, or what's wrong with them. */
export async function fieldsOf(request: Request): Promise<Record<string, unknown> | 'big' | 'broken'> {
  try {
    const raw = await read(request);
    if (raw === null) return 'big';
    const input: unknown = JSON.parse(raw);
    return typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : 'broken';
  } catch {
    return 'broken';
  }
}
