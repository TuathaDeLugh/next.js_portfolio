import { createHash, randomUUID } from 'node:crypto';

/**
 * My own storage, at bucket.umangsailor.com. Uploaded pictures and PDFs are kept there, in a folder that only this site uses.
 *
 * It lets anyone write to it, so what comes back is only trusted when it's still what was sent. A file is asked for by what's in it.
 */
const BUCKET = 'portfolio';
const FOLDER = 'forest';
const ENDINGS: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };

/** The name a file has on this site, made from what's in it. */
export const idOf = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex').slice(0, 32);

async function ask(path: string, how: RequestInit = {}) {
  const address = (process.env.BUCKET_URL || 'https://bucket.umangsailor.com').replace(/\/+$/, '');
  const headers = new Headers(how.headers);
  if (process.env.BUCKET_KEY) headers.set('Authorization', `Bearer ${process.env.BUCKET_KEY}`);
  return fetch(`${address}${path}`, { ...how, headers, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
}
const fine = (answer: Response) => {
  if (!answer.ok) throw new Error(`The bucket answered ${answer.status}`);
};

/** Where a picture that comes with the code is. */
export const pathOf = (id: string) => `${FOLDER}/${id}.webp`;

/** Sends a file and gives back its path. An upload gets a new name each time, so two databases never share a file that one of them deletes. */
export async function put(bytes: Uint8Array<ArrayBuffer>, type: string, called: string = randomUUID()) {
  const name = `${called}.${ENDINGS[type]}`;
  const form = new FormData();
  form.set('bucket', BUCKET);
  form.set('folder', FOLDER);
  form.set('randomName', 'false');
  form.set('files', new Blob([bytes], { type }), name);
  fine(await ask('/upload', { method: 'POST', body: form }));
  return `${FOLDER}/${name}`;
}

/** The file, or null when it's gone or somebody changed it. Fails when the bucket doesn't answer. */
export async function get(path: string, id: string) {
  // Cloudflare stands in front and remembers an answer for hours, "not found" too. So a bad one is asked for again, past it.
  for (const past of ['', `?past=${randomUUID()}`]) {
    const answer = await ask(`/storage/${BUCKET}/${path}${past}`);
    if (answer.status === 404) continue;
    fine(answer);
    const bytes = new Uint8Array(await answer.arrayBuffer());
    if (idOf(bytes) === id) return bytes;
  }
  return null;
}

export async function drop(paths: string[]) {
  if (!paths.length) return;
  fine(await ask('/files', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bucket: BUCKET, names: paths }) }));
}
