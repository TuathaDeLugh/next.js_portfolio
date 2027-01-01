// Says what each part of the picture costs the graphics chip on one page. Needs the development server, which lets a check reach into the scene.
//   node scripts/cost.ts <page>      (home is a dot)
import { launch, sleep } from './browser.ts';

type Item = { name: string; type: string; visible: boolean; children: Item[] };
type World = { inside: { scene: Item; renderer: { render(s: unknown, c: unknown): void; getPixelRatio(): number; setPixelRatio(n: number): void; getContext(): WebGL2RenderingContext; info: { render: { triangles: number } } } } };
const path = process.argv[2] === '.' ? '' : process.argv[2];
const browser = await launch();
try {
  const page = await browser.page();
  await page.go(`${process.env.SITE ?? 'http://localhost:3210'}/${path}`);
  await page.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 40000);
  await sleep(8000);
  const rows = await page.evaluate(async () => {
    const { scene, renderer } = (window as unknown as { __world: World }).__world.inside;
    const gl = renderer.getContext();
    const draw = renderer.render.bind(renderer);
    let camera: unknown;
    renderer.render = (s, c) => { if (s === scene) camera = c; draw(s, c); };
    await new Promise((r) => setTimeout(r, 400));
    renderer.render = () => {}; // the page's own loop rests
    const pixel = new Uint8Array(4);
    const time = () => {
      const all: number[] = [];
      for (let i = 0; i < 9; i++) {
        const from = performance.now();
        draw(scene, camera);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        all.push(performance.now() - from);
      }
      return all.sort((a, b) => a - b)[4];
    };
    time();
    const ratio = renderer.getPixelRatio();
    const at = (n: number) => { renderer.setPixelRatio(n); time(); return time(); };
    const tiny = at(0.04), full = at(1);
    renderer.setPixelRatio(ratio);
    time();
    const whole = time(), triangles = renderer.info.render.triangles;
    const out = [{ what: `everything at density ${ratio}; ${full.toFixed(1)} ms at 1, and ${tiny.toFixed(1)} ms without the pixels`, ms: whole, k: triangles / 1000 }];
    const parts = scene.children.flatMap((c, i) => (c.children.length > 1 && c.type !== 'Mesh' ? c.children.map((d, j) => ({ d, what: `${i}.${j} ${c.name}/${d.name || d.type} (${d.children.length})` })) : [{ d: c, what: `${i} ${c.name || c.type} (${c.children.length})` }]));
    for (const { d, what } of parts) {
      if (!d.visible) continue;
      d.visible = false;
      const ms = time();
      out.push({ what, ms: whole - ms, k: (triangles - renderer.info.render.triangles) / 1000 });
      d.visible = true;
    }
    return out.filter((r, i) => !i || r.k > 0).sort((a, b) => b.ms - a.ms).slice(0, 8);
  });
  for (const { what, ms, k } of rows) console.log(`${ms.toFixed(1).padStart(6)} ms ${k.toFixed(0).padStart(5)}k  ${what}`);
} finally {
  await browser.close();
}
