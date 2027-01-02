import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import type { Air } from '../kit';
import type { PaintOrder } from '../painter';
import { type Layer, LAYERS, TILES } from './painting';

export { BARK_TILE, type LeafSort, TILES } from './painting';

/** A texture whose picture comes later. */
function frame() {
  const texture = new DataTexture(null, 1, 1, RGBAFormat);
  texture.generateMipmaps = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  return texture;
}
function hang(texture: DataTexture, layers: Layer[]) {
  texture.image = layers[0];
  texture.mipmaps = layers;
  texture.needsUpdate = true;
}

const all = new WeakMap<Air, ReturnType<typeof start>>();
function start(air: Air) {
  const rich = air.quality === 'rich';
  const textures = { leaves: frame(), bark: frame() };
  textures.bark.wrapS = textures.bark.wrapT = RepeatWrapping;
  textures.bark.anisotropy = rich ? 8 : 2;
  const left: (() => void)[] = [];
  const paintHere = (which: keyof typeof LAYERS) => {
    const { layers, jobs } = LAYERS[which](rich);
    left.push(...jobs, () => hang(textures[which], layers));
  };
  const finish = () => {
    while (left.length) left.shift()!();
  };
  const send = (order: PaintOrder) =>
    new Promise<Layer[]>((done, fail) => {
      const worker = new Worker(new URL('../painter.ts', import.meta.url), { type: 'module' });
      const over = (then: () => void) => {
        worker.terminate();
        then();
      };
      worker.onmessage = ({ data }: MessageEvent<Layer[]>) => over(() => done(data));
      worker.onerror = () => over(() => fail(new Error('The pictures could not be painted in the background.')));
      worker.postMessage(order);
    });
  const paint = async () => {
    // The leaves are twice the work, so two of them paint those: the sprays in the upper half, and the heaps in the lower.
    const half = (TILES * TILES) / 2;
    const bark = send({ which: 'bark', rich });
    const [upper, lower] = await Promise.all([send({ which: 'leaves', rich, jobs: [0, half] }), send({ which: 'leaves', rich, jobs: [half, half * 2] })]);
    upper.forEach(({ data }, l) => data.set(lower[l].data.subarray(data.length / 2), data.length / 2));
    hang(textures.leaves, upper);
    hang(textures.bark, await bark);
  };
  const here = () => {
    paintHere('leaves');
    paintHere('bark');
  };
  const painted = typeof Worker === 'undefined' ? here() : paint().catch(here);
  return {
    uniforms: { uLeaves: { value: textures.leaves }, uBark: { value: textures.bark } },
    left,
    /** When both can be seen. */
    async painted() {
      await painted;
      finish();
    },
  };
}
const startedFor = (air: Air) => {
  let found = all.get(air);
  if (!found) all.set(air, (found = start(air)));
  return found;
};

/** What the page has to paint by itself, cut into short jobs. */
export const paintJobs = (air: Air): (() => void)[] => startedFor(air).left.map(() => () => startedFor(air).left.shift()?.());
/** Starts the painting, and says when it's done. Nothing with leaves or bark may be drawn before. */
export const painted = (air: Air) => startedFor(air).painted();

/** The two pictures, which may still be on their way. */
export const picturesOf = (air: Air) => startedFor(air).uniforms;
