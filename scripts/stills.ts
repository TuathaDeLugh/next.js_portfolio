// Takes the still pictures that stand in where the forest can't run, and the pictures shown when a page is shared. From the real forest.
//   node scripts/stills.ts [page or wide, tall, preview]...      (with the site running; SITE says where)
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { launch, sleep } from './browser.ts';

const site = process.env.SITE ?? 'http://localhost:3000';
/** Every page there is, from the site's own list, and one that isn't there. */
const paths = [...(await (await fetch(`${site}/sitemap.xml`)).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url).pathname);
const PLACES = [...paths.map((path) => ({ path, id: path === '/' ? 'home' : path.slice(1) })), { path: '', id: 'lost' }];
mkdirSync('public/stills', { recursive: true });
mkdirSync('public/previews', { recursive: true });
const browser = await launch();
// The words go, the forest stays. Kept apart from the page's own style, so nothing has to be changed for it.
const bare = `document.head.insertAdjacentHTML('beforeend', '<style>main, .header, .loader, nav[aria-label="Map"], .tags { visibility: hidden !important }</style>')`;
const SHAPES = [['wide', 1600, 1000], ['tall', 780, 1380], ['preview', 1200, 630]] as const;
const asked = process.argv.slice(2);
const shapes = SHAPES.filter(([name]) => asked.includes(name));
const only = asked.filter((a) => !SHAPES.some(([name]) => name === a));
try {
  await Promise.all((shapes.length ? shapes : SHAPES).map(async ([name, width, height]) => {
    const page = await browser.page({ width: name === 'tall' ? 390 : width, height: name === 'tall' ? 690 : height, scale: name === 'tall' ? 2 : 1 });
    for (const { id, path } of PLACES.filter((p) => !only.length || only.includes(p.id))) {
      const file = id.replace('/', '-');
      if (name === 'preview' && id === 'lost') continue;
      await page.go(site + (path || '/nothing-here'));
      await page.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 30000);
      // A preview keeps its words, because it stands for the page. Leaves need a moment to open.
      if (name !== 'preview') await page.evaluate(bare);
      await sleep(id.startsWith('work') ? 3600 : 1500);
      const shot = `${process.env.TEMP ?? '/tmp'}/forest-still-${name}.png`;
      await page.shot(shot);
      const picture = sharp(shot);
      if (name === 'preview') await picture.jpeg({ quality: 84 }).toFile(`public/previews/${file}.jpg`);
      else await picture.resize(width, height, { fit: 'cover' }).webp({ quality: 72 }).toFile(`public/stills/${file}-${name}.webp`);
    }
    await page.close();
  }));
} finally {
  await browser.close();
}
