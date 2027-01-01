// A picture of every stop of a page, one push of the wheel (or one swipe) at a time.
//   node scripts/stops.ts <folder> <width>x<height> <page>...
import { launch, sleep } from './browser.ts';

const [folder, size, ...paths] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const phone = width < 700;
const browser = await launch();
type Checked = Window & { __forest?: () => { fps: number[]; density: number } };
try {
  await Promise.all(
    paths.map(async (path, n) => {
      await sleep(n * 1500);
      const page = await browser.page({ width, height, touch: phone });
      await page.go(`${process.env.SITE ?? 'http://localhost:3000'}/${path === '.' ? '' : path}`);
      await page.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 30000);
      await sleep(3000);
      const many = await page.evaluate(() => document.querySelectorAll('[data-stop]').length);
      const name = path === '.' ? 'home' : path.replace(/\W+/g, '-');
      for (let i = 0; i < many; i++) {
        if (i) {
          if (phone) await page.evaluate((to: number) => document.querySelectorAll('[data-stop]')[to].scrollIntoView({ behavior: 'instant' }), i);
          else await page.evaluate((to: number) => window.scrollTo({ top: document.querySelectorAll('[data-stop]')[to].getBoundingClientRect().top + scrollY, behavior: 'instant' }), i);
          await sleep(2600);
        }
        await page.shot(`${folder}/stop-${name}-${i}-${width}.jpg`, { quality: 80 });
      }
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const r = await page.evaluate(() => JSON.stringify((window as Checked).__forest?.().fps.slice(-3)));
      console.log(`${name}: ${many} stops, ${wide > 0 ? `${wide} px TOO WIDE` : 'fits'}, fps ${r}`, page.problems.filter((p) => !p.includes('/stills/')).slice(0, 2).join(' '));
      await page.close();
    }),
  );
} finally {
  await browser.close();
}
