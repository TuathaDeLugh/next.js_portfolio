import { PICTURES } from '../../../content/images';
import { get, pathOf } from '../../../server/bucket';
import { hasDatabase, type Upload, uploads } from '../../../server/db';

const no = (status: number, words: string) => new Response(words, { status, headers: { 'Cache-Control': 'no-store' } });

/** A picture that comes with the code, or a picture or a PDF that was uploaded on the admin page. Its name comes from what's in it, so it can be kept for good. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{32}$/.test(id)) return no(404, 'Not found');
  const ours = Object.values(PICTURES).some(({ src }) => src === `/files/${id}`);
  const file: Pick<Upload, 'type' | 'path' | 'bytes'> | null = ours ? { type: 'image/webp', path: pathOf(id) } : hasDatabase() ? await (await uploads()).findOne({ _id: id }) : null;
  if (!file) return no(404, 'Not found');
  let bytes: Uint8Array<ArrayBuffer> | null = null;
  let down = false;
  try {
    if (file.path) bytes = await get(file.path, id);
    if (file.path && !bytes) console.error(`The file ${id} is gone from the bucket, or was changed there.`);
  } catch (error) {
    down = true;
    console.error(`The file ${id} could not be read from the bucket:`, error instanceof Error ? error.message : error);
  }
  if (!bytes && file.bytes) bytes = new Uint8Array(file.bytes.buffer);
  if (!bytes) return down ? no(502, 'The file can’t be reached right now') : no(404, 'Not found');
  // `s-maxage` lets the host keep it too, so the bucket is hardly ever asked.
  return new Response(bytes, { headers: { 'Content-Type': file.type, 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' } });
}
