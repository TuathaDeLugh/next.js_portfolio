import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, createRandom, mix, type Mould, type Random, smooth } from '../kit';
import { oval, plane, swell, veined } from './leafwork';

type Own = [number, number, number, number];

/**
 * A thin sheet through `at(t, s)`, where t runs along it and s across it. The directions come from the shape itself, so any bend is lit properly.
 * Its face is on the side where s runs to the right while t runs up. A row that has closed to a point becomes one corner.
 */
export function sheet(
  m: Mould,
  along: readonly number[],
  across: readonly number[],
  at: (t: number, s: number) => Vector3,
  own: (t: number, s: number) => Own,
  paint?: (t: number, s: number) => string | Color,
) {
  const [from, to] = [along[0], along[along.length - 1]];
  const e = (to - from) * 0.004;
  let before: number[] = [];
  for (const t of along) {
    const ends = [at(t, across[0]), at(t, across[across.length - 1])];
    const closed = ends[0].distanceToSquared(ends[1]) < 1e-9;
    const row = (closed ? [0] : across).map((s) => {
      const p = at(t, s);
      // At a point there's no across to measure, so look a little further in.
      const u = clamp(t, from + e * 8, to - e * 8);
      const up = at(u + e, s).sub(at(u - e, s));
      const n = at(u, s + 0.02).sub(at(u, s - 0.02)).cross(up).normalize();
      return m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], paint?.(t, s), own(t, s));
    });
    for (let i = 0; i < across.length - 1 && before.length; i++) {
      const [a, b] = before.length > 1 ? [before[i], before[i + 1]] : [before[0], before[0]];
      const [c, d] = row.length > 1 ? [row[i + 1], row[i]] : [row[0], row[0]];
      if (a !== b) m.face(a, b, c);
      if (c !== d) m.face(a, c, d);
    }
    before = row;
  }
}

/** One leaf, or anything like it. */
export interface Blade {
  from: Vector3;
  /** Which way it heads, and which way its upper side looks. */
  along: Vector3;
  face: Vector3;
  long: number;
  /** Half its width. */
  wide: number;
  /** Half the width at t, where 1 is `wide`. */
  outline: (t: number) => number;
  rows: readonly number[];
  across: readonly number[];
  /** How far the halves are lifted from the midrib, how far the tip hangs, and how much the margin waves. */
  fold?: number;
  droop?: number;
  wave?: number;
  own: (t: number, s: number) => Own;
  paint?: (t: number, s: number) => string | Color;
}

export function blade(m: Mould, { from, along, face, long, wide, outline, rows, across, fold = 0.3, droop = 0.2, wave = 0, own, paint }: Blade) {
  const y = along.clone().normalize();
  const x = new Vector3().crossVectors(y, face).normalize();
  const z = new Vector3().crossVectors(x, y);
  const at = (t: number, s: number) => {
    const w = outline(t) * wide;
    const lift = Math.abs(s) * w * fold - droop * long * t * t + wave * wide * s * s * Math.sin(t * 17 + s * 2);
    // A leaf that hangs doesn't get longer.
    return from.clone().addScaledVector(y, long * (t - droop * droop * 0.7 * t * t * t)).addScaledVector(x, s * w).addScaledVector(z, lift);
  };
  sheet(m, rows, across, at, own, paint);
  return at;
}

/** Oval, and then drawn out into the narrow tip that rain runs off. `tip` is how much of the leaf that is. */
export const ovalWithDrip = (tip = 0.14, fullest = 0.9, round = 0.76) => (t: number) => {
  if (t <= 0 || t >= 1) return 0;
  const body = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(Math.min(1, t / (1 - tip * 0.45)), fullest))), round);
  return Math.max(body, t > 1 - tip ? (0.2 * (1 - t)) / tip : 0);
};

/** Turns a plant so that it grows along `along` with its face as near to `face` as that allows. */
export function aim(along: Vector3, face: Vector3) {
  const y = along.clone().normalize();
  const x = new Vector3().crossVectors(y, face);
  if (x.lengthSq() < 1e-5) x.crossVectors(y, new Vector3(0.3, 0.1, 1));
  x.normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)));
}

/** A round stem along a path, for stalks and twigs. `rows` is how many pieces it has, or where they meet. */
export function stem(m: Mould, path: (t: number) => Vector3, radius: (t: number) => number, rows: number | readonly number[], sides: number, own: (t: number, round: number) => Own, paint?: (t: number) => string | Color) {
  const first = m.corners;
  const u = new Vector3(1, 0, 0);
  const joints = typeof rows === 'number' ? Array.from({ length: rows + 1 }, (_, i) => i / rows) : rows;
  joints.forEach((t, i) => {
    const middle = path(t);
    const along = path(Math.min(1, t + 0.01)).sub(path(Math.max(0, t - 0.01))).normalize();
    // Carry the same side along, so that it never twists.
    u.addScaledVector(along, -u.dot(along)).normalize();
    const v = new Vector3().crossVectors(along, u);
    for (let s = 0; s < sides; s++) {
      const turn = (s / sides) * Math.PI * 2;
      const n = new Vector3().addScaledVector(u, Math.cos(turn)).addScaledVector(v, Math.sin(turn));
      const p = middle.clone().addScaledVector(n, radius(t));
      m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], paint?.(t), own(t, turn));
      if (i) {
        const [a, b] = [first + (i - 1) * sides + s, first + (i - 1) * sides + ((s + 1) % sides)];
        m.face(a, b, b + sides, a + sides);
      }
    }
  });
}

const LEAF_ROWS = [
  [0, 0.08, 0.23, 0.44, 0.65, 0.81, 0.91, 1],
  [0, 0.3, 0.72, 1],
  [0, 0.45, 1],
] as const;

/** Where the twig is, t of the way along. It wanders a little at every leaf, and hangs towards its end. */
const along = (t: number) => new Vector3(0.018 * Math.sin(t * 9) * (1 - t * 0.4), 0.58 * t, 0.05 * Math.sin(t * 2.6) - 0.1 * t * t);

/** The same twig for a good graphics card: every leaf is round at its edge, and stands up between its veins, and there are figs where the leaves begin. */
function fineFig() {
  const m = createMould();
  const random = createRandom(41);
  const bark = new Color(0, 0, 0);
  const side = (from: number, way: number, long: number) => (t: number) =>
    along(from).add(new Vector3(way * long * 0.72 * t, long * (0.66 * t + 0.1 * t * t), 0.03 * Math.sin(t * 2.5) - 0.07 * t * t));
  const twigs = [
    { path: along, leaves: [0.27, 0.43, 0.57, 0.7, 0.81, 0.91, 1], size: 0.2 },
    { path: side(0.2, -1, 0.27), leaves: [0.4, 0.62, 0.82, 1], size: 0.165 },
    { path: side(0.38, 1, 0.22), leaves: [0.5, 0.78, 1], size: 0.16 },
  ];
  twigs.forEach(({ path, leaves, size }, which) => {
    stem(m, path, (t) => (which ? mix(0.0042, 0.0019, t) : mix(0.0074, 0.0026, t)) * (1 + 0.16 * Math.sin(t * 44)), which ? 6 : 12, 5, (t) => [0, 0, which ? 0.3 + 0.2 * t : 0.45 * t, 0.35 + 0.3 * t], () => bark);
    leaves.forEach((t, i) => {
      const last = i === leaves.length - 1;
      const heading = path(Math.min(1, t)).sub(path(t - 0.08)).normalize();
      const across = new Vector3().crossVectors(heading, new Vector3(0, 0, 1)).normalize();
      const way = (i + which) % 2 ? 1 : -1;
      const spread = last ? random.between(-0.2, 0.2) : way * random.between(0.8, 1.2);
      const to = heading.clone().multiplyScalar(Math.cos(spread)).addScaledVector(across, Math.sin(spread));
      to.z += last ? random.between(-0.15, 0.2) : random.between(-0.75, 0.05);
      const face = new Vector3(random.between(-0.3, 0.3) + way * 0.12, random.between(-0.15, 0.35), 1);
      const young = smooth(0.7, 1, t) * (last ? 1 : 0.55);
      const long = size * random.between(0.86, 1.14) * (last ? 0.78 : 1) * (t < 0.35 ? 0.9 : 1);
      const from = path(t);
      const foot = from.clone().addScaledVector(to, long * 0.17).add(new Vector3(0, 0, -0.01 * long));
      const start = 0.3 + 0.3 * t;
      const tone = random();
      stem(m, (k) => from.clone().lerp(foot, k), (k) => mix(0.0019, 0.0014, k), 1, 4, () => [0, 0, start, 0.5], () => new Color(0, 0.25 + 0.3 * young, tone));
      const shape = oval({ long, wide: long * (last ? 0.2 : 0.235) * random.between(0.92, 1.08), full: 0.45, tip: 0.2 });
      const wave = random.between(0, 6);
      veined(m, {
        ...shape,
        veins: 6,
        rows: 2,
        across: [0, 0.3, 0.72, 1],
        sweep: 0.16,
        place: plane(foot, to, face, { long, droop: random.between(0.12, 0.4), curl: random.between(0, 0.08) }),
        lift: (u, s, e, x) => x * 0.3 - (x * x * 0.8) / long + 0.02 * long * (swell(u * 6) - 0.4) * smooth(0, 0.2, s) * smooth(1, 0.7, s) + 0.012 * long * s * Math.sin(u * 11 + e + wave),
        own: (u, s, e, _, y) => [clamp(y / long), s * e, start + (0.95 - start) * u, clamp(0.44 + 0.3 * u + 0.22 * s + 0.14 * t - (which ? 0.05 : 0))],
        // The leaf's own number, with its age in whole steps in front of it.
        tone: 1 + Math.round(young * 4) + tone * 0.98,
      });
    });
  });
  // Small round figs sit in pairs, ripe ones red.
  for (const [t, way, ripe] of [[0.35, 1, 1], [0.35, -1, 0.6], [0.5, 1, 0.1], [0.64, -1, 0.3]] as const) {
    const at = along(t).add(new Vector3(way * 0.0115, 0.004, 0.008));
    stem(m, (k) => at.clone().add(new Vector3(0, mix(-0.0105, 0.0115, k), 0)), (k) => 0.0112 * Math.sqrt(Math.max(0.02, 1 - (2 * k - 1) ** 2)), [0, 0.12, 0.35, 0.65, 0.88, 1], 7, () => [0, 0, 0.45 * t, 0.7], () => new Color(0.25, ripe, 0));
  }
  const from = along(1);
  stem(m, (t) => from.clone().add(new Vector3(0.006 * t, 0.05 * t, 0.004)), (t) => 0.0046 * Math.sin(Math.PI * (0.25 + 0.75 * t)), 4, 5, () => [0, 0, 0.5, 0.9], () => new Color(0, 1, 0));
  return m.build();
}

/**
 * A twig of a wild fig, as long as a forearm. It grows along +y and its leaves turn their upper sides to +z, so +z belongs upwards.
 * color.r is 1 for a leaf and 0 for the twig, and color.g is how young it is.
 */
export const FIG: Kind = {
  geometry(level) {
    if (!level) return fineFig();
    const detail = (level - 1) as 0 | 1 | 2;
    const m = createMould();
    const random = createRandom(41);
    const bark = new Color(0, 0, 0);
    const sides = [4, 3, 0][detail];
    const held = (t: number): Own => [0, 0, 0.45 * t, 0.35 + 0.3 * t];
    if (sides) stem(m, along, (t) => mix(0.0072, 0.0026, t), [[0, 0.2, 0.38, 0.62, 0.84, 1], [0, 0.2, 0.38, 1], []][detail], sides, held, () => bark);
    else sheet(m, [0, 1], [-1, 1], (t, s) => along(t).add(new Vector3(s * mix(0.009, 0.003, t), 0, 0)), held, () => bark);

    // Two side twigs, and then the leaves: first and last place on each, in two ranks.
    const side = (from: number, way: number, long: number) => (t: number) =>
      along(from).add(new Vector3(way * long * 0.72 * t, long * (0.66 * t + 0.1 * t * t), 0.03 * Math.sin(t * 2.5) - 0.07 * t * t));
    const twigs = [
      { path: along, leaves: [0.3, 0.47, 0.62, 0.76, 0.89, 1], size: 0.2 },
      { path: side(0.2, -1, 0.27), leaves: [0.55, 0.8, 1], size: 0.165 },
      { path: side(0.38, 1, 0.22), leaves: [0.62, 1], size: 0.16 },
    ];
    twigs.forEach(({ path, leaves, size }, which) => {
      if (which && detail < 2) stem(m, path, (t) => mix(0.0042, 0.002, t), [2, 1][detail], 3, (t) => [0, 0, 0.3 + 0.2 * t, 0.4 + 0.2 * t], () => bark);
      else if (which) {
        const corners = [path(0), path(0).add(new Vector3(0, 0.008, 0)), path(1)].map((p, i) => m.corner([p.x, p.y, p.z], [0, 0, 1], bark, [0, 0, i > 1 ? 0.5 : 0.3, 0.6]));
        m.face(...corners);
      }
      leaves.forEach((t, i) => {
        const last = i === leaves.length - 1;
        const heading = path(Math.min(1, t)).sub(path(t - 0.08)).normalize();
        const across = new Vector3().crossVectors(heading, new Vector3(0, 0, 1)).normalize();
        const way = (i + which) % 2 ? 1 : -1;
        const spread = last ? random.between(-0.2, 0.2) : way * random.between(0.85, 1.15);
        const to = heading.clone().multiplyScalar(Math.cos(spread)).addScaledVector(across, Math.sin(spread));
        // No two leaves hang at the same angle, but all of them look for the light.
        to.z += last ? random.between(-0.15, 0.2) : random.between(-0.75, 0.05);
        const face = new Vector3(random.between(-0.3, 0.3) + way * 0.12, random.between(-0.15, 0.35), 1);
        const young = smooth(0.7, 1, t) * (last ? 1 : 0.55);
        const long = size * random.between(0.88, 1.12) * (last ? 0.78 : 1) * (t < 0.35 ? 0.9 : 1);
        const from = path(t);
        const stalk = long * 0.17;
        const foot = from.clone().addScaledVector(to, stalk);
        const paint = new Color(1, young, random());
        const start = 0.3 + 0.3 * t;
        if (!detail) {
          const w = new Vector3().crossVectors(to, face).normalize().multiplyScalar(0.0022);
          const c = [from.clone().sub(w), from.clone().add(w), foot.clone().add(w), foot.clone().sub(w)].map((p) => m.corner([p.x, p.y, p.z], [0, 0, 1], paint, [0, 0, start, 0.55]));
          m.face(...c);
        }
        blade(m, {
          from: detail ? from : foot,
          along: to,
          face,
          long: detail ? long + stalk : long,
          wide: long * [0.245, 0.24, 0.25][detail] * (last ? 0.85 : 1),
          outline: detail === 2 ? (u) => (u > 0 && u < 1 ? 1 : 0) : ovalWithDrip(0.21, 0.88, 0.84),
          rows: LEAF_ROWS[detail],
          across: detail === 2 ? [-1, 1] : [-1, 0, 1],
          fold: 0.26,
          droop: random.between(0.1, 0.3),
          own: (u, s) => [u, s, start + (0.95 - start) * u, clamp(0.5 + 0.28 * u + 0.2 * Math.abs(s) + 0.14 * t - (which ? 0.05 : 0))],
          paint: () => paint,
        });
      });
    });

    // The sheath that wraps the next leaf: every fig has one at the end of its twig.
    if (!detail) {
      const from = along(1);
      stem(m, (t) => from.clone().add(new Vector3(0.006 * t, 0.045 * t, 0.004)), (t) => 0.0045 * Math.sin(Math.PI * (0.25 + 0.75 * t)), 2, 3, () => [0, 0, 0.5, 0.9], () => new Color(0, 1, 0));
    }
    return m.build();
  },
  colours: { lit: '#5f9350', shade: '#2c5c4c', through: '#a9cc4c' },
  leafy: 0.85,
  paint: /* glsl */ `
  // The finest leaf counts its veins in vColor.r, and keeps its age and its number in vColor.b, which is then 1 or more.
  float y = abs(vA.y), veined_ = step(0.999, vColor.b), leaf = max(step(0.5, vColor.r), veined_), fruit = step(0.2, vColor.r) * (1.0 - leaf);
  float young = mix(vColor.g, (floor(vColor.b) - 1.0) * 0.25, veined_), number = fract(vColor.b);
  float rib = smoothstep(0.085, 0.03, y) * smoothstep(1.0, 0.7, vA.x);
  float k = mix((vA.x - y * (0.2 + 0.05 * y)) * 11.0, vColor.r + 0.5, veined_);
  float fine = clamp(fwidth(k) * 1.5, 0.05, 1.0);
  vein = smoothstep(0.1 + fine, 0.06, abs(fract(k) - 0.5)) * smoothstep(0.95, 0.72, y) * (1.0 - fine);
  float patchy = noise(vLocal.xy * 38.0 + number * 40.0);
  vec3 leafy3 = base * (0.9 + 0.2 * patchy) * (0.86 + 0.28 * number);
  // New leaves are paler and a little bronze.
  leafy3 = mix(leafy3, vec3(0.66, 0.7, 0.36) * (0.55 + 0.45 * shade), young * 0.5);
  leafy3 = mix(leafy3, vec3(0.74, 0.79, 0.5) * (0.5 + 0.5 * shade), rib * 0.75 + vein * 0.26);
  if (!gl_FrontFacing) leafy3 = mix(leafy3, vec3(0.5, 0.62, 0.45) * (0.5 + 0.5 * shade), 0.45);
  through = mix(through, vec3(0.5, 0.66, 0.2), rib * 0.6 + vein * 0.4) * (0.92 + 0.16 * patchy);
  // Here and there one goes yellow before the rest, with brown spots.
  float ill = step(0.9, fract(number * 7.0 + vVary.z * 3.0)) * veined_;
  leafy3 = mix(leafy3, vec3(0.72, 0.62, 0.28) * (0.5 + 0.5 * shade), ill * smoothstep(0.35, 0.7, patchy + 0.3 * y) * 0.8);
  // Leathery leaves shine: they give back a little of the sky.
  wax = 0.8 * leaf;
  vein = max(vein, rib) * leaf;
  vec3 twig = mix(mix(vec3(0.58, 0.49, 0.4), vec3(0.76, 0.68, 0.54), noise(vLocal.xy * vec2(260.0, 60.0))), vec3(0.86, 0.46, 0.34), vColor.g);
  twig = mix(twig, mix(vec3(0.62, 0.7, 0.34), vec3(0.72, 0.24, 0.2), vColor.g) * (0.9 + 0.3 * step(0.72, noise(vLocal.xz * 420.0))), fruit);
  base = mix(twig * (0.6 + 0.4 * shade), leafy3, leaf);
  leafy *= leaf;`,
};

/** One spray of fig at the end of a branch: `along` is the way the branch heads. Its leaves look upwards, as far as they can. */
export function fig(random: Random, { at, along: to, size = 1, twigs = 1, hue = 0, value = 1 }: { at: readonly [number, number, number]; along: Vector3; size?: number; twigs?: number; hue?: number; value?: number }): Planting[] {
  const level = to.clone().normalize();
  const out = new Vector3().crossVectors(level, new Vector3(0, 1, 0));
  if (out.lengthSq() < 1e-4) out.set(1, 0, 0);
  out.normalize();
  return Array.from({ length: twigs }, (_, i) => {
    const fan = twigs > 1 ? mix(-0.75, 0.75, i / (twigs - 1)) + random.between(-0.15, 0.15) : 0;
    const way = level.clone().multiplyScalar(Math.cos(fan)).addScaledVector(out, Math.sin(fan));
    way.y += random.between(-0.18, 0.14);
    const face = new Vector3(random.between(-0.35, 0.35), 1, random.between(-0.35, 0.35));
    return {
      at,
      turn: aim(way, face),
      size: size * random.between(0.85, 1.12) * (1 - 0.15 * Math.abs(fan)),
      hue: clamp(hue + random.between(-0.25, 0.25), -1, 1),
      value: clamp(value * random.between(0.9, 1.1), 0.7, 1.3),
      age: random.between(0.2, 0.92),
    };
  });
}
