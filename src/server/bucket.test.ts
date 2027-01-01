import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PICTURES } from '../content/images';
import { drop, get, idOf, put } from './bucket';

const bytes = new Uint8Array([1, 2, 3]);
let asked: { url: string; how: RequestInit }[] = [];
const answer = (body: BodyInit | null, status = 200) =>
  vi.stubGlobal('fetch', async (url: string, how: RequestInit) => {
    asked.push({ url, how });
    return new Response(body, { status });
  });

beforeEach(() => {
  asked = [];
  vi.stubEnv('BUCKET_URL', 'https://bucket.test/');
  vi.stubEnv('BUCKET_KEY', '');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('a file goes into the folder of this site, under a new name each time', async () => {
  answer('{}');
  const path = await put(bytes, 'image/webp');
  expect(path).toMatch(/^forest\/[0-9a-f-]{36}\.webp$/);
  expect(await put(bytes, 'image/webp')).not.toBe(path);
  const form = asked[0].how.body as FormData;
  expect(asked[0].url).toBe('https://bucket.test/upload');
  expect([form.get('bucket'), form.get('folder'), form.get('randomName')]).toEqual(['portfolio', 'forest', 'false']);
  expect(`forest/${(form.get('files') as File).name}`).toBe(path);
});

test('a file that was changed in the bucket is not handed out', async () => {
  answer(bytes);
  expect(await get('forest/a.webp', idOf(bytes))).toEqual(bytes);
  expect(await get('forest/a.webp', idOf(new Uint8Array([9])))).toBeNull();
});

test('a missing file is null, and a bucket in trouble is an error', async () => {
  answer(null, 404);
  expect(await get('forest/a.webp', idOf(bytes))).toBeNull();
  answer(null, 502);
  await expect(get('forest/a.webp', idOf(bytes))).rejects.toThrow('502');
  await expect(put(bytes, 'image/png')).rejects.toThrow('502');
  await expect(drop(['forest/a.webp'])).rejects.toThrow('502');
});

test('deleting nothing asks nothing', async () => {
  answer('{}');
  await drop([]);
  expect(asked).toEqual([]);
});

test('the key is sent once there is one', async () => {
  answer('{}');
  await drop(['forest/a.webp']);
  vi.stubEnv('BUCKET_KEY', 'secret');
  await drop(['forest/a.webp']);
  expect(asked.map(({ how }) => new Headers(how.headers).get('Authorization'))).toEqual([null, 'Bearer secret']);
});

test('an old "not found" is asked for again, past whoever remembers it', async () => {
  vi.stubGlobal('fetch', async (url: string) => (url.includes('?past=') ? new Response(bytes) : new Response(null, { status: 404 })));
  expect(await get('forest/a.webp', idOf(bytes))).toEqual(bytes);
});

test('the pictures of the code have the address of their originals', () => {
  const originals = readdirSync('src/content/images').map((file) => [file.replace('.webp', ''), `/files/${idOf(readFileSync(`src/content/images/${file}`))}`]);
  expect(Object.fromEntries(Object.entries(PICTURES).map(([name, { src }]) => [name, src]))).toEqual(Object.fromEntries(originals));
});
