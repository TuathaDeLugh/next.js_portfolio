// Checks the site in every state it has to work in. Each part is separate, so several can run at the same time.
// PAGES=work,contact limits the parts that look at the main pages.
//   node scripts/modes.ts <folder for pictures> <part>...     direct still nogl noscript narrow keys wheel contrast contrastphone notes
import { launch, sleep } from './browser.ts';

const [folder, ...parts] = process.argv.slice(2);
const site = process.env.SITE ?? 'http://localhost:3210';
const PAGES = [...(await (await fetch(`${site}/sitemap.xml`)).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname.slice(1));
const MAIN = ['', 'about', 'work', 'experience', 'contact'];
const named = (path: string) => path.replaceAll('/', '-') || 'home';
let wrong = 0;
const say = (ok: boolean, what: string) => {
  if (!ok) wrong++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
type Browser = Awaited<ReturnType<typeof launch>>;
type Page = Awaited<ReturnType<Browser['page']>>;
const up = (page: Page) => page.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 40000);
/** What a reader gets: the heading, whether it can be seen, and whether anything sticks out sideways. */
const state = (page: Page) =>
  page.evaluate(() => {
    const h = document.querySelector('h1');
    let shown = 1;
    for (let e: Element | null = h; e; e = e.parentElement) shown *= Number(getComputedStyle(e).opacity);
    const out = [...document.querySelectorAll('main *')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && getComputedStyle(e).position !== 'absolute' && (r.right > innerWidth + 1 || r.left < -1);
    });
    return { title: document.title, h1: h?.textContent ?? '', shown, wide: document.documentElement.scrollWidth - innerWidth, out: out.slice(0, 3).map((e) => `${e.tagName}.${e.className}`), loader: !!document.querySelector('.loader, .sprouting')?.getClientRects().length };
  });
const clean = (page: Page, path: string) => {
  const left = page.problems.filter((p) => !(path === 'no-such-page' && p.includes('404')));
  say(!left.length, `${named(path)}: no errors${left.length ? ` ${left.slice(0, 2).join(' | ').slice(0, 300)}` : ''}`);
};

/** Every line of words in two groups of pages side by side. Waits for nothing but the scroll to settle. */
async function contrast(browser: Browser, width: number, height: number) {
    const lab = await browser.page({ width: 300, height: 300 });
      await Promise.all(
        [[...MAIN.slice(0, 2)], [...MAIN.slice(2), PAGES.find((p) => p.startsWith('work/'))!]].map(async (paths) => {
          for (const path of paths) {
            const page = await browser.page({ width, height, touch: width < 700 });
            await page.go(`${site}/${path}`);
            await up(page);
            await sleep(900);
            const many = await page.evaluate(() => document.querySelectorAll('main [data-stop]').length);
            let worst = { ratio: 99, text: '' };
            const low: string[] = [];
            for (let i = 0; i < many; i++) {
              await page.evaluate((to: number) => window.scrollTo({ top: document.querySelectorAll('main [data-stop]')[to].getBoundingClientRect().top + scrollY, behavior: 'instant' }), i);
              await sleep(1900);
              const lines = await page.evaluate(() => {
                const found: { x: number; y: number; w: number; h: number; colour: string; need: number; text: string }[] = [];
                const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                  if (!n.textContent?.trim() || !n.parentElement?.closest('main, .tags') || !n.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
                  const c = getComputedStyle(n.parentElement!);
                  const range = document.createRange();
                  range.selectNodeContents(n);
                  const size = parseFloat(c.fontSize);
                  for (const r of range.getClientRects()) if (r.width > 4 && r.top > 64 && r.bottom < innerHeight - 4 && r.left >= 0 && r.right <= innerWidth) found.push({ x: r.left, y: r.top, w: r.width, h: r.height, colour: c.color, need: size >= 24 || (size >= 18.6 && Number(c.fontWeight) >= 700) ? 3 : 4.5, text: n.textContent.trim().slice(0, 30) });
                }
                const style = document.createElement('style');
                style.id = 'bare';
                style.textContent = ':is(main, .tags) * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; transition: none !important }';
                document.head.append(style);
                return found;
              });
              const { data } = await page.cdp('Page.captureScreenshot', { format: 'png' });
              await page.evaluate(() => document.getElementById('bare')?.remove());
              const ratios = await lab.evaluate(
                async (png: string, rows: typeof lines) => {
                  const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]));
                  const g = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })!;
                  g.drawImage(image, 0, 0);
                  const light = (r: number, gr: number, b: number) => [r, gr, b].map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0);
                  return rows.map(({ x, y, w, h, colour }) => {
                    const [r, gr, b, a = 1] = colour.match(/[\d.]+/g)!.map(Number);
                    const d = g.getImageData(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))).data;
                    const all: number[] = [];
                    for (let k = 0; k < d.length; k += 28) {
                      const back = light(d[k], d[k + 1], d[k + 2]);
                      const ink = light(r * a + d[k] * (1 - a), gr * a + d[k + 1] * (1 - a), b * a + d[k + 2] * (1 - a));
                      all.push((Math.max(back, ink) + 0.05) / (Math.min(back, ink) + 0.05));
                    }
                    // The worst twentieth of the line.
                    return all.sort((p, q) => p - q)[Math.floor(all.length * 0.05)];
                  });
                },
                data as string,
                lines,
              );
              ratios.forEach((ratio, k) => {
                if (ratio / lines[k].need < worst.ratio / 4.5) worst = { ratio: (ratio / lines[k].need) * 4.5, text: lines[k].text };
                if (ratio < lines[k].need) low.push(`#${i} "${lines[k].text}" ${ratio.toFixed(1)} of ${lines[k].need}`);
              });
            }
            say(!low.length, `Contrast ${width}, ${named(path)}: ${low.length ? `${low.length} lines low: ${low.slice(0, 5).join('; ')}` : `worst ${worst.ratio.toFixed(1)} (as if 4.5 is needed)`}`);
            await page.close();
          }
        }),
      );
}

const ONLY = process.env.PAGES?.split(',');
if (ONLY) MAIN.splice(0, MAIN.length, ...ONLY);

const checks: Record<string, (browser: Browser) => Promise<void>> = {
  /** Every address by itself, and again after a refresh. */
  async direct(browser) {
    for (const path of [...PAGES, 'no-such-page']) {
      const page = await browser.page();
      const status = (await fetch(`${site}/${path}`)).status;
      await page.go(`${site}/${path}`);
      const first = await up(page);
      const a = await state(page);
      await page.reload();
      const second = await up(page);
      await sleep(900);
      const b = await state(page);
      say(first && second && a.h1 === b.h1 && b.shown > 0.9 && status === (path === 'no-such-page' ? 404 : 200), `${named(path)}: ${status}, "${b.h1}", "${b.title}"`);
      clean(page, path);
      await page.close();
    }
  },
  /** Motion off: a link changes the place at once. */
  async still(browser) {
    const page = await browser.page({ still: true });
    await page.go(site);
    await up(page);
    await page.evaluate(() => void ((window as Window & { __c?: Element | null }).__c = document.querySelector('.stage canvas')));
    for (const path of ['about', 'work', 'experience', 'contact']) {
      await page.click(`header a[href="/${path}"]`);
      const began = Date.now();
      await page.until((to: string) => location.pathname === `/${to}` && !document.documentElement.dataset.flight, 8000, path);
      const took = Date.now() - began;
      await sleep(700);
      const s = await state(page);
      const same = await page.evaluate(() => (window as Window & { __c?: Element | null }).__c === document.querySelector('.stage canvas'));
      say(took < 1200 && s.shown > 0.9 && same, `Motion off, ${path}: there in ${took} ms, same canvas ${same}`);
      await page.shot(`${folder}/still-${path}.jpg`, { quality: 75 });
    }
    clean(page, 'motion off');
    await page.close();
  },
  async nogl(browser) {
    for (const path of [...MAIN, PAGES.find((p) => p.startsWith('work/'))!]) {
      const page = await browser.page();
      await page.go(`${site}/${path}`);
      const off = await page.until(() => document.documentElement.dataset.forest === 'off' && !document.querySelector('.sprouting'), 15000);
      await sleep(500);
      const s = await state(page);
      say(off && s.shown > 0.9 && s.wide <= 0, `No WebGL, ${named(path)}: still picture, words shown`);
      await page.shot(`${folder}/nogl-${named(path)}.jpg`, { quality: 75 });
      const left = page.problems.filter((p) => !/webgl/i.test(p));
      say(!left.length, `No WebGL, ${named(path)}: no other errors ${left.slice(0, 2).join(' | ').slice(0, 300)}`);
      await page.close();
    }
  },
  async noscript(browser) {
    for (const path of [...MAIN, PAGES.find((p) => p.startsWith('work/'))!]) {
      const page = await browser.page({ script: false });
      await page.go(`${site}/${path}`);
      await sleep(600);
      const s = await state(page);
      say(s.shown > 0.9 && !s.loader && s.wide <= 0, `No JavaScript, ${named(path)}: "${s.h1}" shown, loader ${s.loader}`);
      await page.shot(`${folder}/noscript-${named(path)}.jpg`, { quality: 75 });
      await page.close();
    }
  },
  async narrow(browser) {
    for (const path of [...PAGES, 'no-such-page']) {
      const page = await browser.page({ width: 320, height: 640, touch: true });
      await page.go(`${site}/${path}`);
      await up(page);
      await sleep(500);
      const s = await state(page);
      say(s.wide <= 0 && !s.out.length, `320 px, ${named(path)}: ${s.wide > 0 ? `${s.wide} px too wide` : 'fits'} ${s.out.join(' ')}`);
      if (MAIN.includes(path)) await page.shot(`${folder}/narrow-${named(path)}.jpg`, { quality: 75 });
      await page.close();
    }
  },
  /** The keyboard alone: everything reachable, every focus visible, and a link followed with Enter. */
  async keys(browser) {
    for (const path of ['', 'work', 'contact']) {
      const page = await browser.page();
      await page.go(`${site}/${path}`);
      await up(page);
      await sleep(600);
      const seen: string[] = [];
      const bad: string[] = [];
      for (let i = 0; i < 60; i++) {
        await page.key('Tab');
        await sleep(path === 'work' ? 260 : 60);
        const at = await page.evaluate(() => {
          const e = document.activeElement as HTMLElement | null;
          if (!e || e === document.body) return null;
          const r = e.getBoundingClientRect(), c = getComputedStyle(e);
          return { name: `${e.tagName.toLowerCase()} ${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 24) || e.getAttribute('name')}`, ring: (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== 'none', inside: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth };
        });
        if (!at) break;
        if (!at.ring) bad.push(`${at.name} (no ring)`);
        if (!at.inside) bad.push(`${at.name} (off screen)`);
        seen.push(at.name);
      }
      say(seen.length > 5 && !bad.length, `Keyboard, ${named(path)}: ${seen.length} places, first "${seen[0]}" ${bad.slice(0, 4).join('; ')}`);
      await page.close();
    }
    const page = await browser.page();
    await page.go(site);
    await up(page);
    await page.evaluate(() => document.querySelector<HTMLElement>('header a[href="/about"]')!.focus());
    await page.key('Enter');
    const there = await page.until(() => location.pathname === '/about' && !document.documentElement.dataset.flight && document.activeElement?.tagName === 'H1', 9000);
    say(there, 'Keyboard: Enter flies to About and the heading has the focus');
    await page.close();
  },
  /** One push of the wheel at a time, from the first stop of Home to Contact, then one push back. */
  async wheel(browser) {
    const page = await browser.page();
    await page.go(site);
    await up(page);
    await sleep(900);
    const at = () =>
      page.evaluate(() => {
        const mids = [...document.querySelectorAll('main [data-stop]')].map((e) => Math.abs(e.getBoundingClientRect().top));
        const i = mids.indexOf(Math.min(...mids));
        return { path: location.pathname, stop: i, of: mids.length, off: Math.round(mids[i] ?? 0), y: Math.round(scrollY) };
      });
    const push = async (way: number) => {
      for (let i = 0; i < 3; i++) {
        await page.wheel(way * 90);
        await sleep(16);
      }
      await sleep(1350);
      await page.until(() => !document.documentElement.dataset.flight, 5000);
      await sleep(250);
    };
    const seen: string[] = [];
    let here = await at();
    seen.push(`${here.path}#${here.stop}`);
    const counts: Record<string, number> = { [here.path]: here.of };
    for (let i = 0; i < 30 && here.path !== '/contact'; i++) {
      await page.shot(`${folder}/wheel-${named(here.path.slice(1))}-${here.stop}.jpg`, { quality: 75 });
      await push(1);
      here = await at();
      counts[here.path] = here.of;
      const name = `${here.path}#${here.stop}`;
      if (seen.at(-1) !== name) seen.push(name);
      else seen.push(`${name} (again, y ${here.y})`);
    }
    console.log(`     ${seen.join('  ')}`);
    const all = Object.entries(counts).flatMap(([p, n]) => Array.from({ length: n }, (_, i) => `${p}#${i}`));
    const missed = all.filter((n) => !seen.includes(n));
    say(here.path === '/contact' && !missed.length, `Wheel: every stop in turn${missed.length ? `, missed ${missed.join(' ')}` : ''}`);
    await push(-1);
    here = await at();
    say(here.path === '/experience' && here.stop === here.of - 1, `Wheel: a push up from Contact goes back to the end of Experience (${here.path}#${here.stop})`);
    clean(page, 'wheel');
    await page.close();
  },
  /** Measures the picture behind every line of words, with the words taken away. */
  contrast: (browser) => contrast(browser, 1440, 900),
  contrastphone: (browser) => contrast(browser, 390, 844),
  async notes(browser) {
    for (const path of [...MAIN, PAGES.find((p) => p.startsWith('work/'))!]) {
      const page = await browser.page();
      await page.go(`${site}/${path}`);
      await up(page);
      await page.evaluate(() => document.querySelector<HTMLElement>('[data-setting="notes"]')!.click());
      await sleep(2600);
      await page.shot(`${folder}/notes-${named(path)}.jpg`, { quality: 80 });
      clean(page, `notes ${named(path)}`);
      await page.close();
    }
  },
};

for (const part of parts) {
  const browser = await launch({ flags: part === 'nogl' ? ['--disable-3d-apis'] : [] });
  try {
    await checks[part](browser);
  } catch (error) {
    say(false, `${part} stopped: ${error}`);
  } finally {
    await browser.close();
  }
}
console.log(wrong ? `${wrong} problems` : 'all good');
process.exitCode = wrong ? 1 : 0;
