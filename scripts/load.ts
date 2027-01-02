// Says how long the forest takes to come up for somebody who was never here, in a new browser each time, and where that time goes.
//   node scripts/load.ts <rounds> <page>...      (home is a dot; no slash in front)
import { launch, sleep } from './browser.ts';

const [rounds, ...paths] = process.argv.slice(2);
const site = `${process.env.SITE ?? 'http://localhost:3210'}/`;
const middle = (all: number[]) => all.sort((a, b) => a - b)[all.length >> 1];
for (const path of paths) {
  const seen: Record<string, number[]> = {};
  const note = (what: string, ms: number) => (seen[what] ??= []).push(ms);
  for (let i = 0; i < Number(rounds); i++) {
    const browser = await launch();
    try {
      for (const visit of ['new', 'again']) {
        const page = await browser.page({ width: Number(process.env.WIDTH ?? 1440), height: 900 });
        // Notes when each step ends, and every time the page stood still.
        await page.before(`window.__held = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__held.push(e.duration))).observe({ type: 'longtask', buffered: true });
          window.__steps = {}; setInterval(() => document.querySelectorAll('.sprouting-words li').forEach((li) => { const took = li.querySelector('span'); if (took) window.__steps[li.childNodes[1].textContent] = parseFloat(took.textContent) * 1000; }), 15);
          new MutationObserver(() => { if (document.documentElement.dataset.forest === 'on') window.__up ??= performance.now(); }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-forest'] });`);
        await page.go(site + path.replace(/^\.$/, ''));
        const up = await page.until(() => (window as any).__up, 40000);
        await sleep(100);
        const all = await page.evaluate(() => ({ up: (window as any).__up, held: Math.max(0, ...(window as any).__held), ...(window as any).__steps, kilobytes: performance.getEntriesByType('resource').reduce((sum, r) => sum + (r as PerformanceResourceTiming).transferSize, 0) / 1000 }));
        if (!up) console.log(path, 'never came up', page.problems.slice(0, 3));
        else for (const [what, ms] of Object.entries(all)) note(`${visit}: ${what}`, ms as number);
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
  console.log(`\n/${path === '.' ? '' : path}`);
  for (const [what, all] of Object.entries(seen)) console.log(`  ${what.padEnd(34)} ${middle(all).toFixed(0).padStart(6)}   (${all.map((n) => n.toFixed(0)).join(', ')})`);
}
