// What happens when things go wrong, or go on for long. Each part is separate.
//   node scripts/hardy.ts <folder for pictures> <part>...     lost hidden memory letter
// `letter` runs a mail server of its own on this computer, which keeps what it gets and passes nothing on. Start the site for it with
//   SMTP_HOST=127.0.0.1 SMTP_PORT=2525 SMTP_USER= CONTACT_FROM=site@example.test CONTACT_TO=me@example.test npm start
import { createServer } from 'node:net';
import { launch, sleep } from './browser.ts';

const [folder, ...parts] = process.argv.slice(2);
const site = process.env.SITE ?? 'http://localhost:3210';
type Checked = Window & { __forest: () => { place: string; flying: boolean; triangles: number; memory: { geometries: number; textures: number }; programs: number; zones: string[] }; __canvas?: Element | null; __lose?: { loseContext(): void; restoreContext(): void } };
let wrong = 0;
const say = (ok: boolean, what: string) => {
  if (!ok) wrong++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
type Page = Awaited<ReturnType<Awaited<ReturnType<typeof launch>>['page']>>;
const up = (page: Page) => page.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 40000);
const report = (page: Page) => page.evaluate(() => (window as unknown as Checked).__forest());
const whole = (page: Page) => page.until(() => (window as unknown as Checked).__forest().zones.length === 4, 20000);
const landed = (page: Page, path: string) => page.until((p: string) => location.pathname === p && !(window as unknown as Checked).__forest().flying && !document.documentElement.dataset.flight, 9000, path);
const follow = async (page: Page, path: string) => {
  await page.evaluate((p: string) => document.querySelector<HTMLElement>(`a[href="${p}"]`)?.click(), path);
  return landed(page, path);
};
/** How much the picture varies, from 0 to 255. An empty canvas has next to nothing. */
const variety = (page: Page) =>
  page.cdp('Page.captureScreenshot', { format: 'png', clip: { x: 800, y: 100, width: 500, height: 700, scale: 0.25 } }).then(({ data }) =>
    page.evaluate(async (png: string) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]));
      const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      g.drawImage(image, 0, 0);
      const d = g.getImageData(0, 0, image.width, image.height).data;
      const greens = Array.from({ length: d.length / 4 }, (_, i) => d[i * 4 + 1]);
      const mean = greens.reduce((a, b) => a + b, 0) / greens.length;
      return Math.sqrt(greens.reduce((a, b) => a + (b - mean) ** 2, 0) / greens.length);
    }, data as string),
  );

const checks: Record<string, (page: Page) => Promise<void>> = {
  /** The graphics driver starts again in the middle of a visit. */
  async lost(page) {
    await page.go(`${site}/about`);
    await up(page);
    await whole(page);
    const before = await variety(page);
    await page.shot(`${folder}/lost-before.jpg`);
    await page.evaluate(() => {
      const w = window as unknown as Checked;
      w.__canvas = document.querySelector('.stage canvas');
      w.__lose = (w.__canvas as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
      w.__lose.loseContext();
    });
    const off = await page.until(() => document.documentElement.dataset.forest === 'off', 3000);
    await sleep(500);
    await page.shot(`${folder}/lost-during.jpg`);
    const readable = await page.evaluate(() => document.querySelector('h1')!.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    say(off && readable, 'Lost graphics: the page shows its still picture, and its words');
    await page.evaluate(() => (window as unknown as Checked).__lose!.restoreContext());
    const back = await page.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 5000);
    await sleep(2500);
    await page.shot(`${folder}/lost-after.jpg`);
    const after = await variety(page);
    say(back && Math.abs(after - before) < before * 0.25, `Lost graphics: the same picture is back (${before.toFixed(0)} before, ${after.toFixed(0)} after)`);
    const there = await follow(page, '/experience');
    await sleep(600);
    await page.shot(`${folder}/lost-next.jpg`);
    say(there && (await variety(page)) > 12 && (await page.evaluate(() => (window as unknown as Checked).__canvas === document.querySelector('.stage canvas'))), 'Lost graphics: the next flight works, on the same canvas');
  },
  /** Somebody looks at another tab in the middle of a flight. */
  async hidden(page) {
    await page.go(site);
    await up(page);
    await whole(page);
    await page.evaluate(() => document.querySelector<HTMLElement>('a[href="/work"]')!.click());
    await sleep(500);
    await page.cdp('Page.setWebLifecycleState', { state: 'frozen' });
    await sleep(6000);
    await page.cdp('Page.setWebLifecycleState', { state: 'active' });
    const away = await page.evaluate(() => document.visibilityState === 'hidden' && (window as unknown as Checked).__forest().flying);
    // A browser without a window only calls a page visible again once it has the focus.
    await page.cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
    const there = await landed(page, '/work');
    const words = await page.until(() => document.querySelector('h1')!.checkVisibility({ opacityProperty: true }), 2000);
    await page.shot(`${folder}/hidden-after.jpg`);
    say(away && there && words, `Hidden tab: it stopped halfway (${away}), then the flight ends and the words are there (${there}, ${words})`);
  },
  /** Many flights, one after another. What the page holds on to has to level off. */
  async memory(page) {
    await page.go(site);
    await up(page);
    await whole(page);
    const round = async () => {
      for (const path of ['/about', '/work', '/experience', '/contact', '/']) await follow(page, path);
      await page.cdp('HeapProfiler.collectGarbage');
      const heap = (await page.cdp('Runtime.getHeapUsage')).usedSize / 1e6;
      const r = await report(page);
      return { heap, ...r.memory, programs: r.programs, nodes: await page.evaluate(() => document.querySelectorAll('*').length) };
    };
    const rounds: Awaited<ReturnType<typeof round>>[] = [];
    for (let i = 0; i < 5; i++) rounds.push(await round());
    console.log(rounds.map((r) => `     ${r.heap.toFixed(1)} MB, ${r.geometries} shapes, ${r.textures} textures, ${r.programs} programs, ${r.nodes} elements`).join('\n'));
    const [a, z] = [rounds[1], rounds[4]];
    say(z.heap - a.heap < 4 && z.geometries === a.geometries && z.textures === a.textures && z.programs === a.programs && z.nodes === a.nodes, `Memory: levels off over 25 flights (${(z.heap - a.heap).toFixed(1)} MB more in the last 15)`);
  },
  /** A message that's refused, then one that's really sent, and its star. */
  async letter(page) {
    let refuse = true;
    const got: string[] = [];
    const mail = createServer((socket) => {
      let text = '';
      let inside = false;
      const tell = (line: string) => socket.write(`${line}\r\n`);
      tell('220 check');
      socket.on('error', () => {});
      socket.on('data', (data) => {
        text += data;
        for (;;) {
          const end = text.indexOf(inside ? '\r\n.\r\n' : '\r\n');
          if (end < 0) return;
          const line = text.slice(0, end);
          text = text.slice(end + (inside ? 5 : 2));
          if (inside) {
            got.push(line);
            inside = false;
            tell('250 kept');
          } else if (/^(EHLO|HELO)/i.test(line)) tell('250 check');
          else if (/^MAIL/i.test(line) && refuse) tell('554 not today');
          else if (/^DATA/i.test(line)) {
            inside = true;
            tell('354 go on');
          } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
          else tell('250 ok');
        }
      });
    });
    await new Promise<void>((done) => mail.listen(2525, '127.0.0.1', done));
    try {
      await page.go(`${site}/contact`);
      await up(page);
      await sleep(1500);
      for (const [name, text] of [['name', 'Check'], ['email', 'check@example.test'], ['message', 'A message from a check.']]) {
        await page.evaluate((n: string) => document.querySelector<HTMLElement>(`.letter [name="${n}"]`)!.focus(), name);
        await page.cdp('Input.insertText', { text });
      }
      const state = () => page.evaluate(() => document.querySelector<HTMLElement>('.letter')!.dataset.state);
      await page.click('.letter button[type="submit"]');
      await page.until(() => !['writing', 'sending'].includes(document.querySelector<HTMLElement>('.letter')!.dataset.state!), 20000);
      const kept = await page.evaluate(() => document.querySelector<HTMLTextAreaElement>('.letter textarea')?.value);
      await page.shot(`${folder}/letter-refused.jpg`);
      say((await state()) === 'failed' && kept === 'A message from a check.' && !got.length, `Letter: a refusal is told, and the words are kept (${await state()})`);
      refuse = false;
      await page.click('.letter button[type="submit"]');
      const sent = await page.until(() => document.querySelector<HTMLElement>('.letter')!.dataset.state === 'sent', 20000);
      for (const at of [900, 2400, 5600]) {
        await sleep(at === 900 ? 900 : at === 2400 ? 1500 : 3200);
        await page.shot(`${folder}/letter-star-${at}.jpg`);
      }
      say(sent && got.length === 1 && /^Reply-To: .*check@example\.test/im.test(got[0]) && got[0].includes('A message from a check.'), `Letter: one message really arrived, and can be replied to (${got.length})`);
    } finally {
      mail.close();
    }
  },
};

// Each in a browser of its own, all at once. None of them measures speed.
await Promise.all(
  parts.map(async (part) => {
    const browser = await launch();
    try {
      const page = await browser.page();
      await checks[part](page);
      // The refusal is logged by the browser as well, and a lost context is said out loud by three.js. Both are meant to happen.
      const left = page.problems.filter((p) => !(part === 'letter' && p.includes('/api/contact')) && !(part === 'lost' && /context/i.test(p)));
      say(!left.length, `${part}: no errors ${left.slice(0, 3).join(' | ').slice(0, 600)}`);
    } catch (error) {
      say(false, `${part} stopped: ${error}`);
    } finally {
      await browser.close();
    }
  }),
);
console.log(wrong ? `${wrong} problems` : 'all good');
process.exitCode = wrong ? 1 : 0;
