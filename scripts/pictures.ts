// Puts the pictures of src/content/images in the bucket: npm run pictures
// One that's already there and unchanged is left alone, so this also brings back what was lost or changed.
import { readdirSync, readFileSync } from 'node:fs';
import { PICTURES } from '../src/content/images.ts';
import { get, idOf, pathOf, put } from '../src/server/bucket.ts';

const folder = 'src/content/images';
const all = await Promise.all(
  readdirSync(folder).filter((file) => file.endsWith('.webp')).map(async (file) => {
    const bytes = new Uint8Array(readFileSync(`${folder}/${file}`));
    const id = idOf(bytes);
    const there = Boolean(await get(pathOf(id), id));
    if (!there) await put(bytes, 'image/webp', id);
    const good = there || Boolean(await get(pathOf(id), id));
    const name = file.replace('.webp', '');
    const known = PICTURES[name]?.src === `/files/${id}`;
    console.log(`${!good ? 'FAILED ' : there ? 'there  ' : 'sent   '} ${name}${known ? '' : `: write src: '/files/${id}' and its size in src/content/images.ts`}`);
    return good && known;
  }),
);
process.exitCode = all.every(Boolean) ? 0 : 1;
