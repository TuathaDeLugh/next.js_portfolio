import { Color, Vector3 } from 'three';
import { clamp, createRandom, mix, type Mould, smooth } from './kit';

// The small feathers of the guide, each one a little sheet of its own. They lie on his skin in rows like tiles, the front ones on top.

/** His skin, as the feathers need it: how far along him, then his back, his belly, half his width, and how high his widest line runs. */
export type Row = readonly [number, number, number, number, number];

const TURN = Math.PI * 2;
const STEPS = 480;

/** The same skin in even steps of z, so a place on it is looked up and not worked out. */
function evenly(skin: (u: number, t: number, into: Vector3) => Vector3, rows: number) {
  const [from, to] = [skin(rows, 0, new Vector3()).z, skin(0, 0, new Vector3()).z];
  const table = new Float32Array((STEPS + 1) * 4);
  const p = new Vector3();
  let u = rows;
  for (let i = 0; i <= STEPS; i++) {
    const z = mix(from, to, i / STEPS);
    while (u > 0 && skin(u, 0, p).z < z) u -= 0.01;
    const wide = skin(u, 0, p).x;
    const middle = p.y;
    table.set([skin(u, TURN / 4, p).y - middle, middle - skin(u, -TURN / 4, p).y, wide, middle], i * 4);
  }
  return { from, to, table };
}

/** Where a kind of feather grows, how long and wide it is and how far its tip stands off the skin, in metres. */
interface Patch {
  long: number;
  wide: number;
  lift: number;
  /** How far one row lies behind the next, as a share of a feather. */
  step: number;
  /** How much it's arched from side to side. Those of the throat are stiff little scales, and the rest are soft. */
  arch: number;
}
const PATCHES = {
  face: { long: 0.0052, wide: 0.0036, lift: 0.0005, step: 0.42, arch: 0.2 },
  hood: { long: 0.0088, wide: 0.0056, lift: 0.0009, step: 0.4, arch: 0.22 },
  gorget: { long: 0.0094, wide: 0.0078, lift: 0.0013, step: 0.5, arch: 0.36 },
  body: { long: 0.0155, wide: 0.0088, lift: 0.0015, step: 0.33, arch: 0.15 },
  rump: { long: 0.02, wide: 0.0078, lift: 0.0017, step: 0.27, arch: 0.15 },
  cover: { long: 0.03, wide: 0.0078, lift: 0.0015, step: 0.2, arch: 0.18 },
} as const satisfies Record<string, Patch>;
type Name = keyof typeof PATCHES;

/** How far inside the shining throat a place is, in metres. `round` is measured from his belly line. The shader has the same formula. */
export const throatAt = (round: number, z: number) => {
  const chin = mix(1.5, 0.85, smooth(0.092, 0.148, z));
  return Math.min((chin - round) * 0.021, z - 0.058 - 0.0085 * round * round, 0.151 - z);
};
/** Where the black hood ends, at each height. */
export const rimAt = (y: number) => mix(0.047, 0.07, smooth(-0.03, 0.022, y));

function patchAt(z: number, y: number, round: number): Name {
  if (throatAt(round, z) > 0) return 'gorget';
  if (z > 0.134) return 'face';
  if (z > rimAt(y) + 0.001) return 'hood';
  if (z < -0.088) return 'cover';
  return z < -0.05 ? 'rump' : 'body';
}

/**
 * Lays all of them. `note` hears the place on the skin where each corner's feather is rooted.
 * `own` is (kind, how far along the feather, a number of its own, how far across it).
 */
export function layFeathers(m: Mould, kind: number, skin: (u: number, t: number, into: Vector3) => Vector3, rows: number, eye: { x: number; y: number; z: number; r: number }, note: (corner: number, root: readonly [number, number, number]) => void) {
  const { from, to, table } = evenly(skin, rows);
  const random = createRandom(41);
  const white = new Color('#ffffff');
  /** Back, belly, width and middle at z, and how fast each changes. */
  const here = [0, 0, 0, 0];
  const slope = [0, 0, 0, 0];
  const read = (z: number) => {
    // Behind the end of his skin the last feathers run straight on.
    const k = clamp((Math.max(z, -0.108) - from) / (to - from)) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(k));
    for (let c = 0; c < 4; c++) {
      const [a, b] = [table[i * 4 + c], table[i * 4 + 4 + c]];
      here[c] = a + (b - a) * (k - i);
      slope[c] = ((b - a) * STEPS) / (to - from);
    }
  };
  const along = [0, 0.3, 0.6, 0.82, 0.95, 1];
  const half = [0.55, 0.86, 1, 0.86, 0.5, 0.16];
  for (const name of Object.keys(PATCHES) as Name[]) {
    const { long, wide, lift, step, arch } = PATCHES[name];
    let row = 0;
    for (let z = to - 0.001; z > from + 0.012; z -= long * step, row++) {
      read(z);
      const around = Math.PI * (here[2] + (here[0] + here[1]) / 2);
      const many = Math.max(5, Math.round(around / (wide * 0.74)));
      for (let i = 0; i < many; i++) {
        const t = ((i + 0.5 * (row % 2) + random.between(-0.12, 0.12)) / many) * TURN;
        const z0 = z + random.between(-0.16, 0.16) * long * step;
        read(z0);
        const sin0 = Math.sin(t);
        const y0 = here[3] + sin0 * (sin0 > 0 ? here[0] : here[1]);
        const x0 = Math.cos(t) * here[2];
        const round = Math.abs(Math.atan2(x0, -y0));
        if (patchAt(z0, y0, round) !== name) continue;
        // None over the eye.
        if (Math.hypot((Math.abs(x0) - eye.x) * 0.5, y0 - eye.y, z0 - long * 0.4 - eye.z) < eye.r + long * 0.42) continue;
        const luck = random();
        const size = random.between(0.9, 1.12);
        const [l, w] = [long * size, (wide * size) / 2];
        const [raise, tilt] = [lift * random.between(0.6, 1.35), random.between(-0.1, 0.1)];
        // Near the bill and on the brow they swing out a little round the eye.
        const root = [x0, y0, z0] as const;
        const first = m.corners;
        for (let r = 0; r < along.length; r++) {
          const k = along[r];
          read(z0 - l * k);
          for (let s = -1; s <= 1; s++) {
            const a = t + (s * half[r] * w + tilt * k * l) / Math.max(0.0095, (here[2] + (sin0 > 0 ? here[0] : here[1])) / 2);
            const [c, d] = [Math.cos(a), Math.sin(a)];
            const high = d > 0 ? here[0] : here[1];
            const [nx0, ny0] = [c / Math.max(here[2], 1e-4), d / Math.max(high, 1e-4)];
            const flat = Math.hypot(nx0, ny0);
            const [nx, ny] = [nx0 / flat, ny0 / flat];
            const grows = c * nx * slope[2] + d * ny * (d > 0 ? slope[0] : slope[1]) + ny * slope[3];
            const fade = 1 / Math.hypot(1, grows);
            const off = mix(-0.0009, raise, Math.pow(k, 1.25)) - s * s * half[r] * w * 0.16;
            // Each feather is a shallow trough upside down, and its tip stands up.
            const [tx, ty] = [-ny, nx];
            const bow = s * arch * half[r];
            const n = [nx * fade + tx * bow, ny * fade + ty * bow, -grows * fade + 0.16 * k];
            const size_ = Math.hypot(n[0], n[1], n[2]);
            note(
              m.corner(
                [c * here[2] + nx * fade * off, here[3] + d * high + ny * fade * off, z0 - l * k - grows * fade * off],
                [n[0] / size_, n[1] / size_, n[2] / size_],
                white,
                [kind, k, luck, s],
              ),
              root,
            );
            if (r && s > -1) {
              const q = first + r * 3 + s + 1;
              m.face(q - 4, q - 1, q, q - 3);
            }
          }
        }
      }
    }
  }
}

/** A tuft of white down round each leg. */
export function layDown(m: Mould, kind: number, hip: (side: number) => Vector3, note: (corner: number, root: readonly [number, number, number]) => void) {
  const random = createRandom(8);
  const white = new Color('#ffffff');
  for (const side of [1, -1]) {
    const root = hip(side);
    for (let i = 0; i < 90; i++) {
      const [a, far] = [random() * TURN, Math.sqrt(random()) * 0.0062];
      const p = new Vector3(root.x + Math.cos(a) * far, root.y + 0.003, root.z + Math.sin(a) * far * 1.3);
      const way = new Vector3(Math.cos(a) * far * 42 + random.between(-0.25, 0.25), -1, Math.sin(a) * far * 42 - 0.35 + random.between(-0.25, 0.25)).normalize();
      const long = random.between(0.007, 0.0125);
      const over = new Vector3().crossVectors(way, new Vector3(random() - 0.5, 0.2, random() - 0.5)).normalize();
      const wide = random.between(0.0004, 0.0008);
      const n = new Vector3(Math.cos(a) * 0.7, -0.4, Math.sin(a) * 0.7).normalize();
      const luck = random();
      const first = m.corners;
      [0, 0.45, 0.8, 1].forEach((k, r) => {
        const q = p.clone().addScaledVector(way, long * k);
        q.y += long * 0.35 * k * k;
        for (const s of [-1, 1]) {
          const w = wide * [0.8, 1, 0.7, 0.1][r] * s;
          note(m.corner([q.x + over.x * w, q.y + over.y * w, q.z + over.z * w], [n.x, n.y, n.z], white, [kind, k, luck, s]), [root.x, root.y, root.z]);
        }
        if (r) m.face(first + r * 2 - 2, first + r * 2 - 1, first + r * 2 + 1, first + r * 2);
      });
    }
  }
}
