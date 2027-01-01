import { type Color, Vector3 } from 'three';
import type { Mould } from './kit';

export type Point = readonly [number, number, number];
type Four = readonly [number, number, number, number];

/**
 * Lays a smooth sheet of `rows` by `columns` squares, where `at` says where each corner goes. It works out which way every corner
 * faces from its neighbours. Seen from outside, `k` runs to the left while `j` runs up, or the other way round with `flip`.
 * `round` joins the last column to the first.
 */
export function patch(
  mould: Mould,
  rows: number,
  columns: number,
  at: (j: number, k: number) => Point,
  own: (j: number, k: number) => Four,
  { round = false, flip = false, paint }: { round?: boolean; flip?: boolean; paint?: string | Color | ((j: number, k: number) => string | Color) } = {},
) {
  const wide = columns + 1;
  const first = mould.corners;
  const points: Point[] = [];
  for (let j = 0; j <= rows; j++) for (let k = 0; k <= columns; k++) points.push(at(j, k));
  const get = (j: number, k: number) => points[j * wide + k];
  const way = flip ? -1 : 1;
  for (let j = 0; j <= rows; j++)
    for (let k = 0; k <= columns; k++) {
      const left = k ? get(j, k - 1) : round ? get(j, columns - 1) : get(j, 0);
      const right = k < columns ? get(j, k + 1) : round ? get(j, 1) : get(j, columns);
      const under = get(Math.max(0, j - 1), k);
      const over = get(Math.min(rows, j + 1), k);
      const [ax, ay, az] = [right[0] - left[0], right[1] - left[1], right[2] - left[2]];
      const [bx, by, bz] = [over[0] - under[0], over[1] - under[1], over[2] - under[2]];
      let [x, y, z] = [(ay * bz - az * by) * way, (az * bx - ax * bz) * way, (ax * by - ay * bx) * way];
      const long = Math.hypot(x, y, z);
      if (long > 1e-12) [x, y, z] = [x / long, y / long, z / long];
      else {
        // Where a sheet runs together in a point, it faces the way it was going.
        const on = Math.hypot(bx, by, bz) || 1;
        const sign = j ? 1 : -1;
        [x, y, z] = [(bx / on) * sign, (by / on) * sign, (bz / on) * sign];
      }
      mould.corner(get(j, k), [x, y, z], typeof paint === 'function' ? paint(j, k) : paint, own(j, k));
      if (!j || !k) continue;
      const q = first + j * wide + k;
      if (flip) mould.face(q - wide - 1, q - 1, q, q - wide);
      else mould.face(q - wide - 1, q - wide, q, q - 1);
    }
}

/** A round pipe along a line. `thick` is how wide it is at each step, for a knot or a taper. */
export function pipe(mould: Mould, line: readonly Vector3[], sides: number, thick: (j: number, angle: number) => number, own: (j: number, k: number) => Four, paint?: string | Color | ((j: number, k: number) => string | Color)) {
  const [along, side, over] = [new Vector3(), new Vector3(1, 0.13, 0.07), new Vector3()];
  const frames = line.map((_, j) => {
    along.copy(line[Math.min(line.length - 1, j + 1)]).sub(line[Math.max(0, j - 1)]).normalize();
    // The last frame, turned as little as possible, so the pipe never twists.
    over.crossVectors(along, side).normalize();
    side.crossVectors(over, along).normalize();
    return { side: side.clone(), over: over.clone() };
  });
  patch(
    mould,
    line.length - 1,
    sides,
    (j, k) => {
      const angle = (k / sides) * Math.PI * 2;
      const r = thick(j, angle);
      const [c, s] = [Math.cos(angle) * r, Math.sin(angle) * r];
      const { side: u, over: v } = frames[j];
      return [line[j].x + u.x * c + v.x * s, line[j].y + u.y * c + v.y * s, line[j].z + u.z * c + v.z * s];
    },
    own,
    { round: true, paint },
  );
}

const fract = (v: number) => v - Math.floor(v);
const chance = (x: number, y: number, z: number) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
/** Soft random hills, 0 to 1, for shaping things before they're drawn. */
export function hills(x: number, y: number, z = 0) {
  const [i, j, l] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [a, b, c] = [x - i, y - j, z - l].map((f) => f * f * (3 - 2 * f));
  const on = (e: number) => {
    const low = chance(i, j, e) * (1 - a) + chance(i + 1, j, e) * a;
    const high = chance(i, j + 1, e) * (1 - a) + chance(i + 1, j + 1, e) * a;
    return low * (1 - b) + high * b;
  };
  return c ? on(l) * (1 - c) + on(l + 1) * c : on(l);
}
