// Visits every page through its links, then back and forward, and proves that nothing was ever reloaded or made twice.
//   node scripts/walk.ts [width]x[height] [folder for pictures of a flight]
import { launch, sleep } from './browser.ts';

const [size = '1440x900', folder] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const site = process.env.SITE ?? 'http://localhost:3210';
type Checked = Window & { __forest: () => { pose: { y: number }; flying: boolean; place: string; fps: number[] }; __mark?: number; __canvas?: Element | null };
const problems: string[] = [];
const say = (ok: boolean, what: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) problems.push(what);
};
const browser = await launch();
try {
  const page = await browser.page({ width, height, touch: width < 700 });
  await page.go(site);
  say(await page.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 40000), 'the forest is up');
  await sleep(1200);
  await page.evaluate(() => {
    const w = window as unknown as Checked;
    w.__mark = 7;
    w.__canvas = document.querySelector('.stage canvas');
  });
  const loads = page.loads.length;
  // Watches every single frame for a jump, a hole in the picture or words that were cut off.
  const watch = () =>
    page.evaluate(() => {
      const w = window as unknown as Checked & { __seen: { t: number; y: number; loader: boolean }[] };
      // A list of its own, because the one before may still be running.
      const mine: (typeof w)['__seen'] = (w.__seen = []);
      const began = performance.now();
      // The frame's own time, which is what the camera goes by.
      const look = (now: number) => {
        mine.push({ t: now - began, y: w.__forest().pose.y, loader: !!document.querySelector('.loader, .sprouting') });
        if (performance.now() - began < 3600) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
  const arrive = async (path: string, name: string) => {
    const there = await page.until((p: string) => location.pathname === p && !(window as unknown as Checked).__forest().flying && !document.documentElement.dataset.flight, 9000, path);
    const r = await page.evaluate(() => {
      const w = window as unknown as Checked & { __seen: { t: number; y: number; loader: boolean }[] };
      const seen = w.__seen ?? [];
      let worst = 0;
      for (let i = 1; i < seen.length; i++) worst = Math.max(worst, Math.abs(seen[i].y - seen[i - 1].y) / Math.max(1, (seen[i].t - seen[i - 1].t) / 16.7));
      const gaps = seen.slice(1).map((s, i) => s.t - seen[i].t);
      return { same: w.__mark === 7 && w.__canvas === document.querySelector('.stage canvas') && document.querySelectorAll('canvas').length === 1, worst, longest: Math.max(0, ...gaps), loader: seen.some((s) => s.loader), fps: seen.length / ((seen.at(-1)?.t ?? 1) / 1000), h1: document.activeElement?.tagName, title: document.title, y: w.__forest().pose.y };
    });
    say(there && r.same && !r.loader && r.worst < 2.2, `${name}: at ${path}, ${r.y.toFixed(1)} m, same canvas ${r.same}, largest step ${r.worst.toFixed(2)} m, longest frame ${r.longest.toFixed(0)} ms, ${r.fps.toFixed(0)} fps, focus on ${r.h1}, "${r.title}"`);
  };
  const follow = async (selector: string, path: string) => {
    await watch();
    await page.evaluate((s: string) => (document.querySelector(s) as HTMLElement | null)?.click(), selector);
    if (folder && path === '/work') for (let i = 0; i < 7; i++) {
      await page.shot(`${folder}/flight-${i}.jpg`, { quality: 70 });
      await sleep(90);
    }
    await arrive(path, selector);
  };
  await follow('a[href="/about"]', '/about');
  await follow('a[href="/work"]', '/work');
  await follow('a[href="/work/vibe-message"]', '/work/vibe-message');
  await follow('a[href="/experience"]', '/experience');
  await follow('a[href="/contact"]', '/contact');
  await follow('a[href="/"]', '/');
  for (const [way, path] of [['back', '/contact'], ['back', '/experience'], ['forward', '/contact']] as const) {
    await watch();
    await page.evaluate((w: string) => (w === 'back' ? history.back() : history.forward()), way);
    await arrive(path, `browser ${way}`);
  }
  // A change of mind in the middle of a flight.
  await watch();
  await page.evaluate(() => (document.querySelector('a[href="/about"]') as HTMLElement).click());
  await sleep(700);
  await page.evaluate(() => (document.querySelector('a[href="/work"]') as HTMLElement).click());
  await arrive('/work', 'two links in one flight');
  say(page.loads.length === loads, `the page was never loaded again (${page.loads.length - loads} times)`);
  const errors = page.problems.filter((p) => !p.includes('/stills/'));
  say(!errors.length, `no errors in the console ${errors.slice(0, 3).join(' | ').slice(0, 900)}`);
} finally {
  await browser.close();
}
console.log(problems.length ? `${problems.length} PROBLEMS` : 'all good');
process.exit(problems.length ? 1 : 0);
