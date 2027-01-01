import { hasDatabase, uploads } from '../../../server/db';

const gone = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

/** A picture or a PDF that was uploaded on the admin page. Its name comes from what's in it, so it can be kept for good. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hasDatabase() || !/^[0-9a-f]{32}$/.test(id)) return gone();
  const file = await (await uploads()).findOne({ _id: id });
  if (!file) return gone();
  return new Response(new Uint8Array(file.bytes.buffer), { headers: { 'Content-Type': file.type, 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
