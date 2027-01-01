// Frame rates at rest, one page after another, in an ordinary browser window of the forest.
//   node scripts/speed.ts <width>x<height> <page>...      (home is a dot; no slash in front)
import { launch, sleep } from './browser.ts';

const [size, ...paths] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const site = `${process.env.SITE ?? 'http://localhost:3210'}/`;
type Checked = Window & { __forest?: () => { zones: string[]; density: number; quality: string; calls: number; triangles: number } };
const browser = await launch();
try {
  for (const path of paths) {
    const page = await browser.page({ width, height, touch: width < 700 });
    const began = Date.now();
    await page.go(site + (path === '.' ? '' : path.replace('.?', '?')));
    await page.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 25000);
    const up = Date.now() - began;
    await page.until(() => (window as Checked).__forest!().zones.length === 4, 12000);
    await sleep(7000); // the quality control needs a few readings to settle
    const out = await page.evaluate(async () => {
      const gaps: number[] = [];
      await new Promise<void>((done) => {
        let last = performance.now();
        const look = (now: number) => {
          gaps.push(now - last);
          last = now;
          if (gaps.length < 90 && performance.now() < 1e9) requestAnimationFrame(look);
          else done();
        };
        requestAnimationFrame(look);
      });
      gaps.sort((a, b) => a - b);
      const r = (window as Checked).__forest!();
      return `${r.quality}, ${(1000 / gaps[45]).toFixed(0)} fps, slow frames ${gaps[85].toFixed(0)} ms, density ${r.density}, ${r.calls} calls, ${(r.triangles / 1000).toFixed(0)}k triangles, zones ${r.zones.length}`;
    });
    console.log(`${path} up in ${up} ms: ${out}`);
    await page.close();
  }
} finally {
  await browser.close();
}
