// Takes pictures of pages and says how fast they draw.
//   node scripts/look.ts <folder> <width>x<height> <page[#stop]>...   (home is a dot; no slash in front)
import { launch, sleep } from './browser.ts';

const [folder, size, ...paths] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const site = `${process.env.SITE ?? 'http://localhost:3210'}/`;
type Checked = Window & { __forest?: () => Record<string, unknown> };
const browser = await launch();
try {
  await Promise.all(
    paths.map(async (path, i) => {
      await sleep(i * 300);
      const page = await browser.page({ width, height, touch: width < 700 });
      const began = Date.now();
      await page.go(site + path.replace(/^\.$/, ''));
      const up = await page.until(() => document.documentElement.dataset.forest !== undefined, 45000);
      const took = Date.now() - began;
      await sleep(3800);
      const name = `${path === '.' ? 'home' : path.replace(/[/#]+/g, '-')}-${width}`;
      await page.shot(`${folder}/${name}.jpg`);
      const info = await page.evaluate(() => {
        const r = (window as Checked).__forest?.();
        return JSON.stringify({ forest: document.documentElement.dataset.forest, ...(r && { place: r.place, fps: (r.fps as number[]).slice(-4), density: r.density, calls: r.calls, triangles: r.triangles, zones: r.zones, ready: r.ready }) });
      });
      console.log(name, up ? `up after ${took} ms` : 'NEVER CAME UP', info, page.problems.length ? `\n  PROBLEMS ${page.problems.slice(0, 4).join('\n  ').slice(0, 1800)}` : '');
      await page.close();
    }),
  );
} finally {
  await browser.close();
}
