import { type BufferGeometry, Color, Euler, Quaternion } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, createRandom, mix, type Mould, type Random, smooth } from '../kit';

export type V3 = [number, number, number];

/** From a point, so far along each of these directions. */
export function move(from: V3, ...steps: [V3, number][]): V3 {
  const [x, y, z] = from;
  return steps.reduce<V3>((p, [d, k]) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k], [x, y, z]);
}

/**
 * A stalk that bends forward in the plane x = 0. `lean` says which way it runs at t: 0 is straight up, a quarter turn is forward (+z), half a turn is down.
 * `up` is the side of a leaf that looks at the sky. Past its ends it runs on straight.
 */
export function createBow(from: V3, long: number, lean: (t: number) => number) {
  const steps = 96;
  const points: V3[] = [from];
  for (let i = 0; i < steps; i++) {
    const l = lean((i + 0.5) / steps);
    points.push(move(points[i], [[0, Math.cos(l), Math.sin(l)], long / steps]));
  }
  const along = (t: number): V3 => {
    const l = lean(clamp(t));
    return [0, Math.cos(l), Math.sin(l)];
  };
  const up = (t: number): V3 => {
    const l = lean(clamp(t));
    return [0, Math.sin(l), -Math.cos(l)];
  };
  const at = (t: number): V3 => {
    const k = clamp(t) * steps;
    const i = Math.min(steps - 1, Math.floor(k));
    const [p, q] = [points[i], points[i + 1]];
    const on = move(p, [[q[0] - p[0], q[1] - p[1], q[2] - p[2]], k - i]);
    return t < 0 ? move(on, [along(0), t * long]) : t > 1 ? move(on, [along(1), (t - 1) * long]) : on;
  };
  return { at, along, up, long };
}
export type Bow = ReturnType<typeof createBow>;

const SIDE: V3 = [1, 0, 0];

/** The round stalk itself. `own` gives the four numbers of a plant, and the paint holds z = 1, which tells the shader it's a stalk. */
export function stalk(
  m: Mould,
  bow: Bow,
  { from = 0, to = 1, rings, sides, thick, own }: { from?: number; to?: number; rings: number; sides: number; thick: (t: number) => number; own: (t: number) => [number, number, number, number] },
) {
  const first = m.corners;
  const mark = new Color().setRGB(0, 0, 1);
  // Two sides make a flat ribbon, which is enough from far away.
  const flat = sides < 3;
  const round = flat ? 2 : sides;
  for (let i = 0; i <= rings; i++) {
    const t = mix(from, to, i / rings);
    for (let s = 0; s < round; s++) {
      const w = flat ? s * Math.PI : ((s + 0.5) / sides) * Math.PI * 2;
      const n: V3 = flat ? bow.up(t) : move([0, 0, 0], [SIDE, Math.cos(w)], [bow.up(t), Math.sin(w)]);
      m.corner(move(bow.at(t), [SIDE, Math.cos(w) * thick(t)], [bow.up(t), flat ? 0 : Math.sin(w) * thick(t)]), n, mark, own(t));
    }
    if (i)
      for (let s = 0; s < (flat ? 1 : sides); s++) {
        const [a, b] = [first + (i - 1) * round, first + i * round];
        m.face(a + s, a + ((s + 1) % round), b + ((s + 1) % round), b + s);
      }
  }
}

/**
 * Finishes a leaf. The corners were given a rough direction: this turns every triangle to that side, since the shader lights the front and the
 * back differently, and then works out the real directions. `soft` is how much of the rough one is kept.
 */
export function settle(m: Mould, soft = 0.3): BufferGeometry {
  const geometry = m.build();
  const at = geometry.getAttribute('position');
  const rough = geometry.getAttribute('normal');
  const index = geometry.index!;
  const sum = new Float32Array(at.count * 3);
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const e = [at.getX(b) - at.getX(a), at.getY(b) - at.getY(a), at.getZ(b) - at.getZ(a)];
    const f = [at.getX(c) - at.getX(a), at.getY(c) - at.getY(a), at.getZ(c) - at.getZ(a)];
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const agree = [a, b, c].reduce((k, v) => k + n[0] * rough.getX(v) + n[1] * rough.getY(v) + n[2] * rough.getZ(v), 0);
    if (agree < 0) {
      index.setX(i + 1, c);
      index.setX(i + 2, b);
      n = n.map((v) => -v);
    }
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) sum[v * 3 + k] += n[k];
  }
  for (let v = 0; v < at.count; v++) {
    const long = Math.hypot(sum[v * 3], sum[v * 3 + 1], sum[v * 3 + 2]) || 1;
    const n = [0, 1, 2].map((k) => mix(sum[v * 3 + k] / long, rough.array[v * 3 + k], soft));
    const l = Math.hypot(...n) || 1;
    rough.setXYZ(v, n[0] / l, n[1] / l, n[2] / l);
  }
  return geometry;
}

/** Where the leaflets of a fern frond start: below that it's a bare stalk. */
const BARE = 0.13;
const bowOfFern = createBow([0, 0, 0], 1, (t) => 0.06 + 1.5 * Math.pow(t, 1.45));

/** One frond, a metre along its stalk, like a tree fern's (Cyathea): every leaflet is a small feather itself. */
export const FERN: Kind = {
  geometry(detail) {
    const m = createMould();
    const random = createRandom(41);
    const pairs = [21, 21, 17][detail];
    // The wind moves a leaf by the metre, so a short one has to hold on tighter than a palm's.
    const freely = (t: number) => 0.5 * Math.pow(t, 1.3);
    stalk(m, bowOfFern, {
      rings: [9, 6, 3][detail],
      sides: [3, 2, 2][detail],
      to: 0.985,
      thick: (t) => mix(0.0085, 0.0012, Math.pow(t, 0.7)) * [1, 1.1, 1.5][detail],
      own: (t) => [t, 0, freely(t), 0.25 + 0.6 * smooth(0, 0.5, t)],
    });
    for (let i = 0; i < pairs; i++)
      for (const side of [-1, 1]) {
        // The leaflets sit closer and closer together towards the tip, and never quite opposite each other.
        const k = 1 - Math.pow(1 - (i + 0.25 + side * 0.1 + (random() - 0.5) * 0.3) / pairs, 1.32);
        const t = mix(BARE, 0.985, clamp(k));
        const long = 0.245 * (0.42 + 0.58 * smooth(-0.02, 0.3, k)) * Math.pow(1 - k, 0.72) * random.between(0.9, 1.07) + 0.008;
        const broad = mix(0.165, 0.25, k) * long + 0.004;
        const angle = mix(1.5, 0.8, Math.pow(k, 1.1)) + (random() - 0.5) * 0.12;
        const droop = random.between(0.1, 0.3);
        const lift = random.between(0.0, 0.16);
        const [T, N, root] = [bowOfFern.along(t), bowOfFern.up(t), bowOfFern.at(t)];
        const out: V3 = move([0, 0, 0], [SIDE, side * Math.sin(angle)], [T, Math.cos(angle)]);
        const on: V3 = move([0, 0, 0], [SIDE, -side * Math.cos(angle)], [T, Math.sin(angle)]);
        /** A place on the leaflet: how far out, and how far across it. */
        const spot = (s: number, w: number) => move(root, [out, s * long * (1 - 0.06 * s)], [on, w + 0.1 * s * s * long], [N, (lift * s - droop * s * s) * long - Math.abs(w) * 0.28]);
        const corner = (s: number, w: number, edge: number) =>
          m.corner(spot(s, w), N, new Color().setRGB(edge, s, 0), [t, side * s, clamp(freely(t) + 0.12 * s), clamp(0.34 + 0.34 * smooth(0, 0.6, s) + 0.22 * Math.abs(edge) + 0.14 * t)]);
        if (detail === 2) {
          m.face(corner(0, -broad * 1.15, -0.6), corner(1, 0, 0), corner(0, broad * 1.15, 0.6));
        } else if (detail === 1) {
          const [a, b] = [-1, 1].map((e) => corner(0, e * broad * 0.62, e * 0.7));
          const [c, d] = [-1, 1].map((e) => corner(0.42, e * broad * 0.74, e * 0.8));
          m.face(a, b, d, c);
          m.face(c, d, corner(1, 0, 0));
        } else {
          const teeth = Math.max(1, Math.round(long * 42));
          const steps = teeth + 1.7;
          const spine = Array.from({ length: teeth + 1 }, (_, j) => corner(j / steps, 0, 0));
          // The end runs out into one narrow point.
          m.face(corner((teeth - 0.6) / steps, -broad * 0.24, -0.5), corner(1, 0, 0), corner((teeth - 0.6) / steps, broad * 0.24, 0.5));
          for (let j = 0; j < teeth; j++)
            for (const e of [-1, 1]) {
              // Each tooth is as wide as two steps, so together they make a whole leaflet with a notched edge.
              const s = (j + 1.05) / steps;
              const w = broad * (0.72 + 0.42 * smooth(0, 0.2, s)) * Math.pow(1.04 - s, 0.72) * random.between(0.88, 1.1);
              m.face(spine[Math.max(0, j - 1)], spine[j + 1], corner(s, e * w, e));
            }
        }
      }
    return settle(m, 0.45);
  },
  colours: { lit: '#78ac50', shade: '#265c4a', through: '#c6d95e' },
  paint: /* glsl */ `
  float stem = step(0.5, vColor.z);
  float costa = smoothstep(0.16, 0.02, abs(vColor.x)) * (1.0 - vColor.y * 0.6);
  // The underside is paler and duller.
  if (!gl_FrontFacing) base = mix(base, vec3(0.47, 0.58, 0.44), 0.32);
  base = mix(base, base * vec3(1.3, 1.26, 1.05), costa * 0.5);
  base = mix(base, vec3(0.62, 0.7, 0.3), 0.28 * smoothstep(0.72, 1.0, vA.x));
  base *= 0.93 + 0.14 * noise(vLocal.yx * 26.0);
  through *= 0.82 + 0.3 * abs(vColor.x);
  vec3 bark = mix(vec3(0.42, 0.29, 0.2), vec3(0.55, 0.58, 0.3), smoothstep(0.06, 0.5, vA.x));
  base = mix(base, bark, stem);
  leafy *= 1.0 - stem;`,
};

/** A young frond that's still rolled up like a bishop's staff. It rolls towards -z, the middle of its crown, as the real ones do. */
export const CROZIER: Kind = {
  geometry(detail) {
    const m = createMould();
    const random = createRandom(7);
    const turns: number[] = [0];
    for (let i = 1; i <= 200; i++) {
      const t = i / 200;
      const bend = smooth(0.4, 0.56, t) / mix(0.056, 0.012, smooth(0.45, 1, t));
      turns.push(turns[i - 1] + (bend * 0.95) / 200);
    }
    const lean = (t: number) => 0.16 * Math.sin(t * 5) - turns[Math.round(clamp(t) * 200)];
    const bow = createBow([0, 0, 0], 0.72, lean);
    const thick = (t: number) => mix(0.0115, 0.0042, smooth(0.45, 1, t));
    const own = (t: number): [number, number, number, number] => [t, 0, 0.5 * smooth(0, 0.6, t), 0.3 + 0.6 * smooth(0, 0.5, t)];
    // Most of the rings go where it rolls.
    stalk(m, bow, { to: 0.46, rings: [5, 3, 1][detail], sides: [5, 3, 3][detail], thick, own });
    stalk(m, bow, { from: 0.46, rings: [32, 17, 8][detail], sides: [5, 3, 3][detail], thick, own });
    // Each side of the roll carries the leaflets, tucked in as small green knuckles.
    const knuckles = [15, 8, 0][detail];
    for (let i = 0; i < knuckles; i++)
      for (const side of [-1, 1]) {
        const t = mix(0.5, 0.95, (i + random() * 0.3) / knuckles);
        const [at, T, N, r] = [bow.at(t), bow.along(t), bow.up(t), thick(t)];
        const size = mix(0.021, 0.01, (t - 0.5) / 0.45) * random.between(0.85, 1.15);
        const mark = new Color().setRGB(0.6, 0.5, 0);
        const numbers: [number, number, number, number] = [t, side, 0.5, 0.85];
        const mid = move(at, [SIDE, side * r * 0.9]);
        const a = m.corner(move(mid, [T, -size * 0.7]), [side, 0, 0], mark, numbers);
        const b = m.corner(move(mid, [N, size * 0.9], [SIDE, side * size * 0.1]), N, mark, numbers);
        const c = m.corner(move(mid, [T, size * 0.7]), [side, 0, 0], mark, numbers);
        const top = m.corner(move(mid, [SIDE, side * size * 0.75], [N, size * 0.35]), [side, 0, 0], mark, [t, side, 0.5, 1]);
        m.face(a, b, top);
        m.face(b, c, top);
        m.face(c, a, top);
      }
    return settle(m, 0.5);
  },
  colours: { lit: '#8fb04e', shade: '#3d5a35', through: '#c9d869' },
  leafy: 0.15,
  paint: /* glsl */ `
  // Rusty scales, thick at the foot and thin on the roll.
  float scales = smoothstep(0.3, 0.9, noise(vec2(vA.x * 120.0, vLocal.x * 420.0 + vLocal.z * 300.0)) * 0.6 + 0.75 * (1.0 - smoothstep(0.05, 0.85, vA.x)));
  base = mix(base, vec3(0.58, 0.37, 0.22), scales * vColor.z * 0.8);
  base = mix(base, vec3(0.62, 0.72, 0.33), (1.0 - vColor.z) * 0.6);`,
};

export interface Crown {
  at: readonly [number, number, number];
  count: number;
  size: number;
  /** 0 is a crown whose old fronds hang down along the trunk, 1 is a narrow vase of upright ones. */
  rise: number;
}

/** A crown of fronds, for ferns and palms: the young ones stand in the middle, the old ones hang outside. Each one is where a growing tip would really put it. */
export function rosette(random: Random, { at, count, size, rise }: Crown): Planting[] {
  const start = random() * Math.PI * 2;
  // The whole crown leans a little towards some gap in the trees.
  const [gap, tilt] = [random() * Math.PI * 2, random.between(0.03, 0.14)];
  return Array.from({ length: count }, (_, i) => {
    /** 0 is the youngest, 1 the oldest. */
    const age = clamp((i + random.between(0.1, 0.9)) / count);
    // A plant puts each leaf 137.5 degrees on from the last. Wind, weight and neighbours push them about.
    const yaw = start + i * 2.39996 + (random() - 0.5) * 0.55;
    const lean = mix(0.02, mix(1.5, 0.62, rise), Math.pow(age, mix(0.75, 1.1, rise))) + (random() - 0.5) * 0.18 + tilt * Math.cos(yaw - gap);
    const roll = (random() - 0.5) * 0.3;
    const grown = mix(0.68, 1, smooth(0, 0.3, age)) * random.between(0.86, 1.08);
    const foot = size * 0.022 * Math.sqrt(age);
    return {
      at: [at[0] + Math.sin(yaw) * foot, at[1] - size * 0.03 * age, at[2] + Math.cos(yaw) * foot] as const,
      turn: new Quaternion().setFromEuler(new Euler(lean, yaw, roll, 'YXZ')),
      size: size * grown,
      hue: clamp(mix(0.55, -0.35, smooth(0, 0.7, age)) + (random() - 0.5) * 0.3 + (age > 0.92 ? 0.5 : 0), -1, 1),
      value: clamp(mix(1.12, 0.88, age) + (random() - 0.5) * 0.14, 0.7, 1.3),
    };
  });
}
