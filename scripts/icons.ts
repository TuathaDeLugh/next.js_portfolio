// Makes every size of the site's icon from src/app/icon.svg, the toucan on the home page's branch. Run it after changing the drawing.
//   node scripts/icons.ts
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const drawing = readFileSync('src/app/icon.svg', 'utf8');
const png = (size: number, svg = drawing) => sharp(Buffer.from(svg), { density: Math.max(72, (72 * size) / 16) }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

// iPhones round the corners themselves, and paint anything clear black.
writeFileSync('src/app/apple-icon.png', await png(180, drawing.replace(' rx="15"', '')));
for (const size of [192, 512]) writeFileSync(`public/icon-${size}x${size}.png`, await png(size));

// An .ico is a list of pictures: a short header, 16 bytes about each, and then the pictures.
const sizes = [16, 32, 48];
const pictures = await Promise.all(sizes.map((size) => png(size)));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let from = head.length;
sizes.forEach((size, i) => {
  const at = 6 + 16 * i;
  head.writeUInt8(size, at);
  head.writeUInt8(size, at + 1);
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(pictures[i].length, at + 8);
  head.writeUInt32LE(from, at + 12);
  from += pictures[i].length;
});
writeFileSync('src/app/favicon.ico', Buffer.concat([head, ...pictures]));
