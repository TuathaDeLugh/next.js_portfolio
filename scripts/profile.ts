// Says where the processor's time goes while a page is at rest.
//   node scripts/profile.ts <page>
import { launch, sleep } from './browser.ts';

const browser = await launch();
try {
  const page = await browser.page({ width: 1440, height: 900 });
  await page.go(`${process.env.SITE ?? 'http://localhost:3210'}/${process.argv[2] === '.' ? '' : process.argv[2]}`);
  await page.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 25000);
  await sleep(7000);
  await page.cdp('Profiler.enable');
  await page.cdp('Profiler.start');
  await sleep(2500);
  const { profile } = await page.cdp('Profiler.stop');
  const self = new Map<string, number>();
  const gap = (profile.endTime - profile.startTime) / profile.samples.length;
  const names = new Map<number, string>(profile.nodes.map((n: any) => [n.id, `${n.callFrame.functionName || '(anonymous)'} ${n.callFrame.url.split('/').pop()?.slice(0, 40)}:${n.callFrame.lineNumber}`]));
  for (const id of profile.samples) self.set(names.get(id)!, (self.get(names.get(id)!) ?? 0) + gap);
  for (const [name, us] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 16)) console.log(`${((us / (profile.endTime - profile.startTime)) * 100).toFixed(1).padStart(5)}%  ${name}`);
} finally {
  await browser.close();
}
