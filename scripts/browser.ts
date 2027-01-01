// Drives the Chrome or Edge already on this computer, through its own debugging port. No packages needed.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

type Json = Record<string, any>;
/** What each command gives back is up to the browser, so it's only as typed as the browser's own documentation. */
type Send = (method: string, params?: Json, sessionId?: string) => Promise<any>;
/** Something to run in the page: its source, or a function that uses nothing from outside itself. */
type InPage<T, A extends unknown[]> = string | ((...args: A) => T | Promise<T>);

interface PageOptions {
  width?: number;
  height?: number;
  /** A phone: fingers instead of a mouse. */
  touch?: boolean;
  scale?: number;
  /** The system asks for less motion. */
  still?: boolean;
  /** Whether scripts run at all. */
  script?: boolean;
}

const PLACES = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** GPU=low draws with the built-in graphics of a computer that has two chips, which is what the site has to be fast on. */
const CHIP = process.env.GPU === 'low' ? ['--force_low_power_gpu'] : [];

export async function launch({ flags = [] }: { flags?: string[] } = {}) {
  const exe = PLACES.find((p) => p && existsSync(p));
  if (!exe) throw new Error('No Chrome or Edge found. Set BROWSER to its path.');
  const profile = mkdtempSync(join(tmpdir(), 'forest-'));
  const child = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=user-gesture-required', ...CHIP, ...flags, 'about:blank'], { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; !existsSync(portFile) || !readFileSync(portFile, 'utf8').includes('\n'); i++) {
    if (i > 150) throw new Error('The browser did not start.');
    await sleep(100);
  }
  const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  let id = 0;
  const waiting = new Map<number, { done(result: any): void; fail(error: Error): void; method: string }>();
  const listeners = new Map<string, (method: string, params: any) => void>();
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) w?.fail(new Error(`${w.method}: ${m.error.message}`));
      else w?.done(m.result);
    } else listeners.get(m.sessionId)?.(m.method, m.params);
  };
  const send: Send = (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      waiting.set(++id, { done, fail, method });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });

  async function page({ width = 1440, height = 900, touch = false, scale = 1, still = false, script = true }: PageOptions = {}) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, width, height });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (method: string, params?: Json) => send(method, params, sessionId);
    const problems: string[] = [];
    const frames: { data: string; at: number }[] = [];
    const loads: string[] = [];
    let loaded = () => {};
    listeners.set(sessionId, (method, p) => {
      if (method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning')) problems.push(`${p.type}: ${p.args.map((a: Json) => a.value ?? a.description ?? '').join(' ').slice(0, 1200)}`);
      if (method === 'Runtime.exceptionThrown') problems.push(`exception: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`.slice(0, 1200));
      if (method === 'Log.entryAdded' && p.entry.level === 'error') problems.push(`log: ${p.entry.text} ${p.entry.url ?? ''}`);
      if (method === 'Page.loadEventFired') loaded();
      if (method === 'Page.frameNavigated' && !p.frame.parentId) loads.push(p.frame.url);
      if (method === 'Page.screencastFrame') {
        frames.push({ data: p.data, at: p.metadata.timestamp });
        void cdp('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
      }
    });
    await Promise.all([cdp('Page.enable'), cdp('Runtime.enable'), cdp('Log.enable')]);
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch });
    if (touch) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    if (still) await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    if (!script) await cdp('Emulation.setScriptExecutionDisabled', { value: true });

    const evaluate = async <T, A extends unknown[]>(what: InPage<T, A>, ...args: A): Promise<T> => {
      const expression = typeof what === 'function' ? `(${what})(...${JSON.stringify(args)})` : what;
      const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: false });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    const self = {
      cdp,
      problems,
      frames,
      loads,
      evaluate,
      async go(url: string) {
        const done = new Promise<void>((ok) => (loaded = ok));
        await cdp('Page.navigate', { url });
        await Promise.race([done, sleep(20000)]);
      },
      async reload() {
        const done = new Promise<void>((ok) => (loaded = ok));
        await cdp('Page.reload');
        await Promise.race([done, sleep(20000)]);
      },
      before: (source: string) => cdp('Page.addScriptToEvaluateOnNewDocument', { source }),
      async until<A extends unknown[]>(what: InPage<unknown, A>, ms = 15000, ...args: A) {
        const end = Date.now() + ms;
        for (;;) {
          if (await evaluate(what, ...args).catch(() => false)) return true;
          if (Date.now() > end) return false;
          await sleep(60);
        }
      },
      async shot(file: string, { quality = 88, clip }: { quality?: number; clip?: Json } = {}) {
        const { data } = await cdp('Page.captureScreenshot', { format: file.endsWith('.png') ? 'png' : 'jpeg', quality: file.endsWith('.png') ? undefined : quality, clip });
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
      wheel: (deltaY: number, x = width / 2, y = height / 2) => cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY }),
      move: (x: number, y: number) => cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }),
      async press(x: number, y: number) {
        await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
        await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      },
      /** Clicks the middle of the first thing that matches, the way a person would. */
      async click(selector: string) {
        const at = await evaluate((s: string) => {
          const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length);
          if (!el) return null;
          const first = el.getClientRects()[0];
          return { x: first.left + first.width / 2, y: first.top + first.height / 2 };
        }, selector);
        if (!at) throw new Error(`Nothing to click: ${selector}`);
        await self.press(at.x, at.y);
      },
      async key(key: string, modifiers = 0) {
        const codes: Record<string, number> = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, PageDown: 34, PageUp: 33, ArrowDown: 40, ArrowUp: 38, End: 35, Home: 36 };
        const text = key === 'Enter' ? '\r' : key.length === 1 ? key : undefined;
        await cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: codes[key] ?? key.toUpperCase().charCodeAt(0), text, modifiers });
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: codes[key] ?? key.toUpperCase().charCodeAt(0), modifiers });
      },
      async close() {
        listeners.delete(sessionId);
        await send('Target.closeTarget', { targetId }).catch(() => {});
        await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      },
    };
    return self;
  }

  return {
    page,
    async close() {
      await Promise.race([send('Browser.close').catch(() => {}), sleep(1500)]);
      socket.close();
      child.kill();
      await sleep(300);
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
      } catch {
        // The browser may still be letting go of a file. It's in the temporary folder anyway.
      }
    },
  };
}
