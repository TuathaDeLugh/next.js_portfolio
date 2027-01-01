import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { type Air, clamp, createRandom, mix, type Random, smooth } from '../kit';

// Two pictures, painted in code before the first tree stands: sprays of leaves, and bark. Each is painted in short jobs, so the page keeps answering.

/** Leaves of four sorts, two sprays of each to be seen close by, and two whole heaps of each to be seen from far off. */
export const TILES = 4;
/** What a leaf looks like: 0 is oval with a drip tip, 1 feathered, 2 a hand of six, 3 broad. */
export type LeafSort = 0 | 1 | 2 | 3;

interface Dab {
  x: number;
  y: number;
  /** Which way it points: 0 is up, and it grows clockwise. */
  way: number;
  long: number;
  /** Half its width, as a part of its length. */
  half: number;
  /** Where it's widest, 0 to 1. */
  belly: number;
  bend: number;
  tone: number;
  /** 0 behind, 1 in front. */
  front: number;
}

/** One tile while it's being painted, a number for each pixel. */
interface Tile {
  size: number;
  tone: Float32Array;
  front: Float32Array;
  hue: Float32Array;
  cover: Float32Array;
}

/** Lays one leaf over what's there. */
function dab(tile: Tile, d: Dab, hue: number) {
  const { size } = tile;
  const [dx, dy] = [Math.sin(d.way), Math.cos(d.way)];
  const reach = d.long * (1 + Math.abs(d.bend) * 0.4);
  const half = d.long * d.half;
  const corners = [0, 1].flatMap((t) => [-1, 1].map((s) => [d.x + dx * reach * t + dy * (half + Math.abs(d.bend) * d.long * 0.3) * s, d.y + dy * reach * t - dx * (half + Math.abs(d.bend) * d.long * 0.3) * s]));
  const [left, right] = [Math.min(...corners.map((c) => c[0])), Math.max(...corners.map((c) => c[0]))].map((v) => clamp(Math.round((v + 0.5) * size), 1, size - 2));
  const [low, high] = [Math.min(...corners.map((c) => c[1])), Math.max(...corners.map((c) => c[1]))].map((v) => clamp(Math.round(v * size), 1, size - 2));
  for (let py = low; py <= high; py++)
    for (let px = left; px <= right; px++) {
      const [x, y] = [(px + 0.5) / size - 0.5 - d.x, (py + 0.5) / size - d.y];
      const t = (x * dx + y * dy) / d.long;
      if (t <= 0 || t >= 1) continue;
      const across = x * dy - y * dx - d.bend * d.long * t * t * 0.3;
      // Full in the middle and drawn out to a drip tip.
      const k = t < d.belly ? t / d.belly : (1 - t) / (1 - d.belly);
      const wide = half * (t < d.belly ? Math.sqrt(k * (2 - k)) : k * (1.45 - 0.45 * k));
      const edge = clamp((wide - Math.abs(across)) * size + 0.5);
      if (edge <= 0) continue;
      const q = py * size + px;
      // One half of it catches the light, and the rib is a pale line.
      const side = across > 0 ? 0.07 : -0.07;
      const rib = half * size > 2.6 ? 0.13 * (1 - smooth(0.02, 0.14, Math.abs(across) / half)) : 0;
      const vein = half * size > 7 ? 0.035 * Math.sin((t * 1.0 - (Math.abs(across) / d.long) * 0.8) * 62) : 0;
      const tone = clamp(d.tone + side + rib + vein - 0.12 * (1 - smooth(0, 0.3, t)));
      tile.tone[q] = mix(tile.tone[q], tone, edge);
      tile.front[q] = mix(tile.front[q], d.front, edge);
      tile.hue[q] = mix(tile.hue[q], hue, edge);
      tile.cover[q] = Math.max(tile.cover[q], edge);
    }
}

/** A thin dark twig. */
function line(tile: Tile, x0: number, y0: number, x1: number, y1: number, wide: number, front: number) {
  const { size } = tile;
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * size * 1.5);
  const half = Math.max(0.55, wide * size);
  for (let i = 0; i <= steps; i++) {
    const [x, y] = [(mix(x0, x1, i / steps) + 0.5) * size, mix(y0, y1, i / steps) * size];
    for (let py = Math.floor(y - half); py <= y + half; py++)
      for (let px = Math.floor(x - half); px <= x + half; px++) {
        if (px < 1 || py < 1 || px > size - 2 || py > size - 2) continue;
        const edge = clamp(half - Math.hypot(px + 0.5 - x, py + 0.5 - y) + 0.5);
        if (edge <= 0) continue;
        const q = py * size + px;
        tile.tone[q] = mix(tile.tone[q], 0.16, edge);
        tile.front[q] = mix(tile.front[q], front, edge);
        tile.cover[q] = Math.max(tile.cover[q], edge);
      }
  }
}

/** A branchlet with its leaves, growing from the middle of the lower edge of the tile. */
function paintSpray(tile: Tile, sort: LeafSort, random: Random) {
  const leaf = (x: number, y: number, way: number, long: number, half: number, belly: number, front: number) =>
    dab(tile, { x, y, way, long, half, belly, bend: random.between(-0.7, 0.7), tone: mix(0.22, 0.78, random()) * mix(0.8, 1.1, front), front }, random());
  const twigs = [11, 11, 10, 9][sort];
  // The ones at the back first.
  const order = Array.from({ length: twigs }, (_, i) => i).sort((a, b) => ((a * 7) % twigs) - ((b * 7) % twigs));
  order.forEach((i, turn) => {
    const front = (turn + 0.5) / twigs;
    const way = mix(-1.45, 1.45, (i + 0.5) / twigs) + random.between(-0.12, 0.12);
    const low = 0.06 + 0.36 * random();
    const long = (mix(0.66, 0.46, Math.abs(way) / 1.5) - low * mix(0.75, 0.2, Math.abs(way) / 1.5)) * random.between(0.85, 1.06) * mix(1.05, 0.8, front);
    const bend = way * 0.28 + random.between(-0.25, 0.25);
    const from = { x: way * 0.06, y: low };
    const at = (t: number) => ({ x: from.x + Math.sin(way + bend * t) * long * t, y: from.y + Math.cos(way + bend * t) * long * t * 0.94 });
    for (let s = 0; s < 5; s++) line(tile, at(s / 5).x, at(s / 5).y, at((s + 1) / 5).x, at((s + 1) / 5).y, 0.006 * (1 - s * 0.13), front);
    if (sort === 1) {
      // Feathers: many small leaflets in pairs.
      for (let k = 2; k <= 13; k++) {
        const t = k / 13;
        const p = at(t);
        for (const s of [-1, 1]) leaf(p.x, p.y, way + bend * t + s * mix(1.25, 0.55, t), 0.088 * Math.sin(Math.PI * mix(0.2, 0.86, t)) + 0.02, 0.19, 0.45, front);
      }
    } else if (sort === 2) {
      // Hands of six, each on its own stalk.
      for (const t of [0.42, 0.62, 0.82, 1.02]) {
        const p = at(t);
        const s = random() < 0.5 ? -1 : 1;
        const out = way + bend * t + (t > 1 ? 0 : s * 0.9);
        const q = { x: p.x + Math.sin(out) * 0.05, y: p.y + Math.cos(out) * 0.05 };
        line(tile, p.x, p.y, q.x, q.y, 0.003, front);
        for (let f = 0; f < 6; f++) leaf(q.x, q.y, out + (f - 2.5) * 0.62, random.between(0.085, 0.125) * (1 - Math.abs(f - 2.5) * 0.09), 0.17, 0.6, clamp(front + random.between(-0.1, 0.1)));
      }
    } else {
      const many = sort === 0 ? 9 : 6;
      for (let k = 1; k <= many; k++) {
        const t = k / many;
        const p = at(t);
        const s = k % 2 ? 1 : -1;
        leaf(p.x, p.y, way + bend * t + (k === many ? 0 : s * random.between(0.55, 1.1)), sort === 0 ? random.between(0.1, 0.14) : random.between(0.15, 0.2), sort === 0 ? 0.2 : 0.3, sort === 0 ? 0.42 : 0.48, clamp(front + random.between(-0.1, 0.1)));
      }
    }
  });
}

/** A whole heap of leaves as it looks from far off: round, lit on top, with single sprays sticking out of it. */
function paintHeap(tile: Tile, sort: LeafSort, random: Random) {
  const size = [0.085, 0.06, 0.075, 0.115][sort];
  const many = Math.round(1.9 / (size * size * 0.9));
  // The heap is made of a few smaller ones.
  const lumps = Array.from({ length: 7 }, (_, i) => {
    const a = i * 2.39996 + random();
    const out = i ? random.between(0.16, 0.25) : 0;
    return { x: Math.sin(a) * out, y: 0.5 + Math.cos(a) * out * 0.92, r: random.between(0.15, 0.2) };
  }).sort((a, b) => b.y - a.y);
  const dabs: { d: Dab; order: number }[] = [];
  lumps.forEach((lump, l) => {
    for (let i = 0; i < many / 7; i++) {
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * (random() < 0.14 ? 1.3 : 1.05);
      const [u, v] = [Math.sin(a) * r, Math.cos(a) * r];
      const way = a + random.between(-0.7, 0.7);
      const long = size * random.between(0.75, 1.25);
      // The tops of the heaps are in the light, and what lies between them isn't.
      const open = smooth(-1.05, 0.85, v) * mix(0.75, 1, l / 6);
      dabs.push({ d: { x: lump.x + u * lump.r - Math.sin(way) * long * 0.4, y: lump.y + v * lump.r - Math.cos(way) * long * 0.4, way, long, half: [0.24, 0.2, 0.26, 0.34][sort], belly: 0.45, bend: random.between(-0.6, 0.6), tone: clamp(0.14 + 0.56 * open + random.between(-0.18, 0.2)), front: open }, order: l * 3 + (1.3 - r) * 2 + random() });
    }
  });
  dabs.sort((a, b) => a.order - b.order);
  for (const { d } of dabs) dab(tile, d, random());
}

/** The same tile at half the size, again and again. Leaves would vanish when they shrink, so each size is thickened until it covers as much as the first. */
function shrink(tile: Tile, levels: number): Tile[] {
  const all = [tile];
  const covered = (t: Tile, gain: number) => t.cover.reduce((sum, c) => sum + clamp((c * gain - 0.5) * 4 + 0.5), 0) / t.cover.length;
  const want = covered(tile, 1);
  for (let l = 1; l < levels; l++) {
    const from = all[l - 1];
    const size = from.size >> 1;
    const to: Tile = { size, tone: new Float32Array(size * size), front: new Float32Array(size * size), hue: new Float32Array(size * size), cover: new Float32Array(size * size) };
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const q = y * size + x;
        let sum = 0;
        for (const p of [0, 1, from.size, from.size + 1].map((o) => y * 2 * from.size + x * 2 + o)) {
          const c = from.cover[p] + 1e-4;
          sum += c;
          to.tone[q] += from.tone[p] * c;
          to.front[q] += from.front[p] * c;
          to.hue[q] += from.hue[p] * c;
        }
        to.tone[q] /= sum;
        to.front[q] /= sum;
        to.hue[q] /= sum;
        to.cover[q] = sum / 4;
      }
    let [less, more] = [0.5, 4];
    for (let i = 0; i < 9; i++) {
      const k = (less + more) / 2;
      if (covered(to, k) < want) less = k;
      else more = k;
    }
    to.cover = to.cover.map((c) => clamp(c * less));
    all.push(to);
  }
  return all;
}

/** Empty pixels take on the colour of the nearest leaf, so no pale rim shows round the edges. */
function bleed(tile: Tile) {
  const { size, cover } = tile;
  const set = Uint8Array.from(cover, (c) => (c > 0.02 ? 1 : 0));
  for (let pass = 0; pass < 4; pass++) {
    const was = set.slice();
    for (let y = 1; y < size - 1; y++)
      for (let x = 1; x < size - 1; x++) {
        const q = y * size + x;
        if (was[q]) continue;
        for (const o of [-1, 1, -size, size])
          if (was[q + o]) {
            tile.tone[q] = tile.tone[q + o];
            tile.front[q] = tile.front[q + o];
            tile.hue[q] = tile.hue[q + o];
            set[q] = 1;
            break;
          }
      }
  }
}

function picture(size: number, levels: number) {
  const layers = Array.from({ length: levels }, (_, l) => ({ data: new Uint8Array((size >> l) * (size >> l) * 4), width: size >> l, height: size >> l }));
  const texture = new DataTexture(layers[0].data, size, size, RGBAFormat);
  texture.mipmaps = layers;
  texture.generateMipmaps = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  return { layers, texture };
}

function leafPicture(rich: boolean) {
  const one = rich ? 384 : 192;
  const levels = 6;
  const { layers, texture } = picture(one * TILES, levels);
  const jobs = Array.from({ length: TILES * TILES }, (_, i) => () => {
    const random = createRandom(700 + i * 13);
    const sort = (i % 4) as LeafSort;
    const n = one * one;
    const tile: Tile = { size: one, tone: new Float32Array(n).fill(0.3), front: new Float32Array(n).fill(0.3), hue: new Float32Array(n).fill(0.5), cover: new Float32Array(n) };
    if (i < 8) paintSpray(tile, sort, random);
    else paintHeap(tile, sort, random);
    bleed(tile);
    const [left, top] = [(i % TILES) * one, Math.floor(i / TILES) * one];
    shrink(tile, levels).forEach((t, l) => {
      const { data, width } = layers[l];
      for (let y = 0; y < t.size; y++)
        for (let x = 0; x < t.size; x++) {
          const q = y * t.size + x;
          const to = (((top >> l) + y) * width + (left >> l) + x) * 4;
          data[to] = t.tone[q] * 255;
          data[to + 1] = t.front[q] * 255;
          data[to + 2] = t.hue[q] * 255;
          data[to + 3] = t.cover[q] * 255;
        }
    });
  });
  return { texture, jobs };
}

// Bark ---------------------------------------------------------------------------------------------------------------

/** What one tile of bark measures, in metres round the trunk and up it. */
export const BARK_TILE = [1.3, 2.6] as const;

/** Noise that meets itself at the edges, looked up at u and v from 0 to 1. */
function tiled(random: Random, nx: number, ny: number) {
  const grid = Float32Array.from({ length: nx * ny }, () => random());
  return (u: number, v: number) => {
    const [x, y] = [(u - Math.floor(u)) * nx, (v - Math.floor(v)) * ny];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    let [a, b] = [x - i, y - j];
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    const [i0, i1, j0, j1] = [i % nx, (i + 1) % nx, (j % ny) * nx, ((j + 1) % ny) * nx];
    const low = grid[j0 + i0] + (grid[j0 + i1] - grid[j0 + i0]) * a;
    return low + (grid[j1 + i0] + (grid[j1 + i1] - grid[j1 + i0]) * a - low) * b;
  };
}

/** Red is the relief of furrowed bark, green the relief of smooth bark, blue the lichen and alpha the moss. */
function barkPicture(rich: boolean) {
  const size = rich ? 512 : 256;
  const { layers, texture } = picture(size, 8);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = rich ? 8 : 2;
  const random = createRandom(41);
  const [warp, warp2, fibre, grain, cloud, speck, wrinkle] = [[5, 4], [11, 7], [70, 9], [46, 92], [6, 9], [38, 70], [26, 14]].map(([x, y]) => tiled(random, x, y));
  const [COLUMNS, ROWS] = [15, 4];
  const seeds = Float32Array.from({ length: COLUMNS * ROWS * 2 }, () => random());
  /** How far it is to the nearest furrow: the furrows lie halfway between ridges that stand in long staggered cells. */
  const ridge = (u: number, v: number) => {
    const x = (u + (warp(u, v) - 0.5) * 0.16 + (warp2(u, v) - 0.5) * 0.07) * COLUMNS;
    const y = (v + (warp2(v + 0.37, u) - 0.5) * 0.22) * ROWS;
    const [i, j] = [Math.floor(x), Math.floor(y)];
    let [one, two] = [9, 9];
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++) {
        const q = ((((j + b) % ROWS) + ROWS) % ROWS) * COLUMNS + ((((i + a) % COLUMNS) + COLUMNS) % COLUMNS);
        const far = Math.hypot(i + a + 0.1 + 0.8 * seeds[q * 2] - x, j + b + seeds[q * 2 + 1] - y);
        if (far < one) [one, two] = [far, one];
        else if (far < two) two = far;
      }
    return two - one;
  };
  const spots = (count: number, wide: readonly [number, number], high: readonly [number, number]) => Array.from({ length: count }, () => ({ u: random(), v: random(), w: random.between(...wide), h: random.between(...high), k: random() }));
  const pores = spots(190, [0.005, 0.014], [0.0016, 0.003]);
  const crusts = spots(34, [0.02, 0.085], [0.011, 0.043]);
  const scars = Array.from({ length: 6 }, (_, i) => (i + random.between(0.1, 0.9)) / 6);
  const data = layers[0].data;
  const SLICES = rich ? 8 : 3;
  const jobs = Array.from({ length: SLICES }, (_, s) => () => {
    for (let y = Math.floor((s * size) / SLICES); y < ((s + 1) * size) / SLICES; y++)
      for (let x = 0; x < size; x++) {
        const [u, v] = [(x + 0.5) / size, (y + 0.5) / size];
        const q = (y * size + x) * 4;
        const fine = fibre(u, v);
        const rub = grain(u, v);
        const gap = ridge(u, v);
        // Broad ridges with a rounded back, fibres along them, and a crack across here and there.
        const crack = smooth(0.0, 0.05, Math.abs(warp2(u * 2, v * 3) - 0.5) + 0.04 * rub);
        data[q] = 255 * clamp(Math.pow(smooth(-0.02, 0.5, gap), 0.7) * (0.86 + 0.14 * crack) * (0.86 + 0.2 * fine) + (rub - 0.5) * 0.1);
        let scar = 0;
        for (const at of scars) scar = Math.max(scar, 1 - smooth(0, 0.004, Math.abs(v - at + (warp(u, at) - 0.5) * 0.03)));
        data[q + 1] = 255 * clamp(0.66 + (wrinkle(u, v) - 0.5) * 0.3 + (rub - 0.5) * 0.12 - scar * 0.16 * smooth(0.46, 0.7, warp2(u, v)));
        data[q + 2] = 0;
        data[q + 3] = 255 * clamp(cloud(u, v) * 0.5 + speck(u, v) * 0.28 + warp2(v, u) * 0.22);
      }
  });
  jobs.push(() => {
    const stamp = (all: typeof pores, use: (q: number, far: number, k: number) => void, rough: number) => {
      for (const { u, v, w, h, k } of all)
        for (let y = Math.floor((v - h * 1.5) * size); y <= (v + h * 1.5) * size; y++)
          for (let x = Math.floor((u - w * 1.5) * size); x <= (u + w * 1.5) * size; x++) {
            const [a, b] = [(x + 0.5) / size, (y + 0.5) / size];
            const far = Math.hypot((a - u) / w, (b - v) / h) + (speck(a, b) - 0.5) * rough;
            if (far < 1) use((((y + size) % size) * size + ((x + size) % size)) * 4, far, k);
          }
    };
    // Pores on smooth bark: a slit with a raised lip.
    stamp(pores, (q, far) => (data[q + 1] = clamp(data[q + 1] + (far < 0.6 ? -48 : 10), 0, 255)), 0.3);
    // Lichen grows outward in rough discs, thickest at the rim.
    stamp(crusts, (q, far, k) => (data[q + 2] = Math.max(data[q + 2], 255 * smooth(1, 0.86, far) * mix(0.55, 1, smooth(0.3, 0.9, far)) * (0.6 + 0.4 * k))), 0.9);
    for (let l = 1; l < layers.length; l++) {
      const [from, to] = [layers[l - 1], layers[l]];
      for (let y = 0; y < to.height; y++)
        for (let x = 0; x < to.width; x++)
          for (let c = 0; c < 4; c++) {
            const p = (y * 2 * from.width + x * 2) * 4 + c;
            to.data[(y * to.width + x) * 4 + c] = (from.data[p] + from.data[p + 4] + from.data[p + from.width * 4] + from.data[p + from.width * 4 + 4]) / 4;
          }
    }
  });
  return { texture, jobs };
}

const all = new WeakMap<Air, ReturnType<typeof start>>();
function start(air: Air) {
  const rich = air.quality === 'rich';
  const [leaves, bark] = [leafPicture(rich), barkPicture(rich)];
  const left = [...leaves.jobs, ...bark.jobs];
  return {
    uniforms: { uLeaves: { value: leaves.texture }, uBark: { value: bark.texture } },
    /** Paints the next bit, and says whether there's more. */
    next() {
      left.shift()?.();
      if (!left.length) leaves.texture.needsUpdate = bark.texture.needsUpdate = true;
      return left.length > 0;
    },
    left: () => left.length,
  };
}
const startedFor = (air: Air) => {
  let found = all.get(air);
  if (!found) all.set(air, (found = start(air)));
  return found;
};

/** The painting, cut into short jobs. Whoever doesn't do them first has to wait for all of them at the first tree. */
export const paintJobs = (air: Air): (() => void)[] => Array.from({ length: startedFor(air).left() }, () => () => void startedFor(air).next());

/** The two pictures, ready to use. */
export function picturesOf(air: Air) {
  const found = startedFor(air);
  while (found.left()) found.next();
  return found.uniforms;
}
