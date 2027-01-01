import { Color, Euler, Quaternion, Vector3 } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, createRandom, mix, type Random, smooth } from '../kit';
import { sheet, stem } from './fig';

/** The whole leaf is two metres along its curve, and this much of that is stalk. */
const LONG = 2;
const STALK = 0.36;

/** The curve of the stalk and the midrib, walked in small steps: upright at first, then over towards +z. */
const CURVE = (() => {
  const steps = 80;
  const points = [new Vector3()];
  for (let i = 0; i < steps; i++) {
    const lean = leanAt((i + 0.5) / steps);
    points.push(points[i].clone().add(new Vector3(0, Math.cos(lean), Math.sin(lean)).multiplyScalar(LONG / steps)));
  }
  return points;
})();
function leanAt(t: number) {
  return 0.05 + 1.85 * Math.pow(t, 2.3);
}
function ribAt(t: number) {
  const k = clamp(t) * (CURVE.length - 1);
  const i = Math.min(CURVE.length - 2, Math.floor(k));
  return CURVE[i].clone().lerp(CURVE[i + 1], k - i);
}

/** Half the width of the blade, in metres: full soon after the stalk, nearly parallel, then a short point. */
const halfWidth = (t: number) => 0.172 * Math.sqrt(1 - Math.pow(1 - clamp(t / 0.2), 2)) * Math.pow(1 - Math.pow(clamp(t), 3.6), 0.85);

/** Where the blade is torn, on each side: where the tear starts on the midrib, how wide it gapes and how near the midrib it comes. */
const TEARS = [
  [
    { at: 0.33, gape: 0.012, to: 0.45 },
    { at: 0.585, gape: 0.03, to: 0.12 },
    { at: 0.79, gape: 0.01, to: 0.5 },
  ],
  [
    { at: 0.24, gape: 0.01, to: 0.55 },
    { at: 0.45, gape: 0.024, to: 0.2 },
    { at: 0.69, gape: 0.014, to: 0.35 },
  ],
];

/** Wind tears a leaf more and more. These are for the finest leaf, where a narrow tear can be seen. */
const MANY_TEARS = [
  [0.15, 0.33, 0.42, 0.585, 0.68, 0.79, 0.9],
  [0.24, 0.36, 0.45, 0.55, 0.69, 0.84],
].map((all, side) => all.map((at, i) => TEARS[side].find((tear) => tear.at === at) ?? { at, gape: 0.006 + 0.006 * Math.abs(Math.sin(i * 3.1 + side)), to: 0.5 + 0.4 * Math.abs(Math.sin(i * 1.7 + side * 2)) }));

/**
 * One heliconia leaf, from the foot of its stalk. Side veins leave the midrib and run to the margin, and a tear follows a vein,
 * so the blade is laid out along the veins: u is where a vein starts.
 */
export const HELICONIA: Kind = {
  geometry(level) {
    const detail = Math.max(0, level - 1) as 0 | 1 | 2;
    const m = createMould();
    const sides = level ? [5, 3, 0][detail] : 9;
    const held = (t: number): [number, number, number, number] => [0, 0, 0.5 * Math.pow(t * STALK, 1.2), 0.38 + 0.35 * t];
    const thick = (t: number) => mix(0.017, 0.008, t);
    if (sides) stem(m, (t) => ribAt(t * STALK), thick, level ? [5, 3, 0][detail] : 10, sides, held);
    else sheet(m, [0, 1], [-1, 1], (t, s) => ribAt(t * STALK).add(new Vector3(-s * thick(t), 0, 0)), held);

    if (!level) {
      // The midrib is a keel under the blade.
      const keel = (t: number) => {
        const k = mix(STALK, 0.99, t);
        const lean = leanAt(k);
        return ribAt(k).add(new Vector3(0, -Math.sin(lean), Math.cos(lean)).multiplyScalar(mix(0.004, 0.001, t)));
      };
      stem(m, keel, (t) => mix(0.0085, 0.0016, t), 18, 6, (t) => [0, 0, clamp(0.5 * Math.pow(STALK + (1 - STALK) * t, 1.2) + 0.45 * Math.pow(t, 1.5)), 0.6]);
    }
    const across = level ? [[0, 0.28, 0.6, 0.84, 1], [0, 0.55, 1], [0, 1]][detail] : [0, 0.07, 0.2, 0.36, 0.52, 0.68, 0.82, 0.93, 1];
    const rows = level ? [26, 14, 6][detail] : 84;
    for (const side of [0, 1]) {
      const way = side ? 1 : -1;
      const tears = !level ? MANY_TEARS[side] : detail === 2 ? TEARS[side].filter((tear) => tear.to < 0.3) : TEARS[side];
      const cuts = [0, ...tears.map((tear) => tear.at), 1];
      for (let i = 0; i < cuts.length - 1; i++) {
        const [from, to] = [cuts[i], cuts[i + 1]];
        const n = Math.max(1, Math.round((to - from) * rows));
        // Each strip between two tears hangs in its own way.
        const hang = 0.1 + 0.5 * Math.abs(Math.sin(i * 2.7 + side * 1.9 + 0.6));
        const lift = 0.22 * Math.sin(i * 4.1 + side * 2.3);
        const at = (u: number, k: number) => {
          const s = Math.abs(k);
          const open = (tear?: { gape: number; to: number }) => (tear ? tear.gape * Math.pow(clamp((s - tear.to) / (1 - tear.to)), 1.4) : 0);
          const loose = (tear?: { to: number }) => (tear ? clamp((s - tear.to) / (1 - tear.to)) : 0);
          const where = (u - from) / (to - from);
          const v = u + open(tears[i - 1]) * (1 - where) - open(tears[i]) * where;
          // Veins lean towards the tip, and close up on it.
          const t = v + 0.3 * Math.pow(s, 1.25) * smooth(0, 0.3, v) * (1 - v);
          const w = halfWidth(t);
          const lean = leanAt(STALK + (1 - STALK) * t);
          const free = Math.max(loose(tears[i - 1]) * (1 - where), loose(tears[i]) * where);
          const up = w * (0.5 * s - 0.6 * s * s - hang * s * s * free + lift * s * (where - 0.5) * free) + 0.006 * s * s * Math.sin(u * 31 + side * 2) + (level ? 0 : (0.0036 * Math.sin(u * 132 + 2 * Math.sin(u * 17 + side)) * smooth(0.02, 0.2, s) + 0.006 * s * s * s * Math.sin(u * 57 + side * 4)) * smooth(0, 0.06, u));
          return ribAt(STALK + (1 - STALK) * t).add(new Vector3(-k * w, Math.sin(lean) * up, -Math.cos(lean) * up));
        };
        // More rows where the blade begins and ends, since the outline turns fastest there.
        const along = Array.from({ length: n + 1 }, (_, j) => mix(from, to, i === 0 ? Math.pow(j / n, 1.7) : i === cuts.length - 2 ? 1 - Math.pow(1 - j / n, 1.35) : j / n));
        sheet(
          m,
          along,
          way > 0 ? across : across.map((s) => (s ? -s : 0)).reverse(),
          at,
          (u, k) => {
            const t = STALK + (1 - STALK) * u;
            return [u, k, clamp(0.5 * Math.pow(t, 1.2) + 0.45 * Math.pow(u, 1.5) + 0.12 * Math.abs(k) * u), clamp(0.5 + 0.2 * Math.abs(k) + 0.34 * u)];
          },
        );
      }
    }
    return m.build();
  },
  colours: { lit: '#74a64f', shade: '#2f6350', through: '#b4d350' },
  paint: /* glsl */ `
  float y = abs(vA.y), blade = step(0.0001, vA.x);
  float rib = mix(1.0, smoothstep(0.1, 0.045, y), blade);
  float k = vA.x * 58.0;
  float soft = clamp(fwidth(k) * 1.4, 0.0, 1.0);
  float line = abs(fract(k + 0.25 * noise(vec2(vA.x * 30.0, y * 2.0))) - 0.5) * 2.0;
  vein = mix(smoothstep(0.62, 1.0, line), 0.25, soft) * (1.0 - 0.5 * y);
  // Broad soft ribs of light and shade between the stronger veins.
  float pleat = noise(vec2(vA.x * 26.0, vA.y * 1.4 + 7.0));
  base *= 0.84 + 0.3 * pleat;
  base = mix(base, base * vec3(1.26, 1.2, 1.0), vein * 0.7);
  through *= (0.82 + 0.3 * pleat) * (1.0 - 0.22 * vein);
  // The margin dries first.
  float dry = smoothstep(0.97, 1.06, y + 0.16 * (noise(vec2(vA.x * 17.0, vA.y * 2.0 + 3.0)) - 0.35)) * blade;
  base = mix(base, vec3(0.62, 0.47, 0.27) * (0.5 + 0.5 * shade), dry * 0.7);
  through = mix(through, vec3(0.7, 0.5, 0.22), dry * 0.6);
  vec3 pale = vec3(0.8, 0.85, 0.56) * (0.45 + 0.55 * shade);
  if (!gl_FrontFacing) base = mix(base, vec3(0.56, 0.68, 0.49) * (0.45 + 0.55 * shade), 0.4);
  base = mix(base, pale, rib * 0.78);
  through = mix(through, vec3(0.62, 0.72, 0.34), rib * 0.8);
  leafy *= 1.0 - 0.55 * rib;
  vein = max(vein * 0.55, rib) * blade;
  wax = 0.6 * blade;
  gone = eaten(vec2(vA.x * 1.3, vA.y * 0.17), y, step(0.6, fract(vVary.z * 9.0))) * blade;`,
  bitten: true,
};

/** The stem of the flower head, up from a sheath, over, and then straight down. */
const HANG = (() => {
  const steps = 60;
  const long = 1.02;
  const points = [new Vector3()];
  for (let i = 0; i < steps; i++) {
    const l = ((i + 0.5) / steps) * long;
    const lean = 0.12 + 2.96 * smooth(0.06, 0.44, l);
    points.push(points[i].clone().add(new Vector3(0, Math.cos(lean), Math.sin(lean)).multiplyScalar(long / steps)));
  }
  return points;
})();
const hangAt = (t: number) => {
  const k = clamp(t) * (HANG.length - 1);
  const i = Math.min(HANG.length - 2, Math.floor(k));
  return HANG[i].clone().lerp(HANG[i + 1], k - i);
};

const RED = new Color('#d23a22');
const DEEP = new Color('#a92a24');
const YELLOW = new Color('#ecc545');
const GREEN = new Color('#9fb04a');

/**
 * The flower head of Heliconia rostrata: it rises, bends over and hangs, with a zigzag of folded bracts like lobster claws, big at the top and small
 * at the end. The bracts stand left and right, so it's best seen from +z.
 */
export const HELICONIA_FLOWER: Kind = {
  geometry(level) {
    const detail = Math.max(0, level - 1) as 0 | 1 | 2;
    const m = createMould();
    const count = level ? [11, 10, 8][detail] : 13;
    const random = createRandom(31);
    const START = 0.45;
    const node = (i: number) => mix(START, 0.985, Math.pow(i / (count - 1), 0.94));
    // The stem steps aside at every bract.
    const zig = (t: number) => {
      const k = ((t - START) / (1 - START)) * (count - 1);
      const tri = Math.abs((((k % 2) + 2) % 2) - 1) * 2 - 1;
      return tri * 0.012 * smooth(START, START + 0.08, t) * (1 - 0.6 * smooth(0.6, 1, t));
    };
    const path = (t: number) => hangAt(t).add(new Vector3(zig(t), 0, 0));
    const sides = level ? [5, 3, 0][detail] : 8;
    const colour = (t: number) => GREEN.clone().lerp(RED, smooth(0.24, 0.45, t));
    const held = (t: number): [number, number, number, number] => [0, 0, 0.55 * t, 0.55 + 0.25 * t];
    const radius = (t: number) => mix(0.0095, 0.004, t);
    if (sides) {
      // First the bend, and then from bract to bract.
      stem(m, (t) => path(t * START), (t) => radius(t * START), level ? [9, 4, 0][detail] : 16, sides, (t) => held(t * START), (t) => colour(t * START));
      const at = (t: number) => node(t * (count - 1));
      stem(m, (t) => path(at(t)), (t) => radius(at(t)), [count - 1, 5, 0][detail], sides, (t) => held(at(t)), (t) => colour(at(t)));
    }
    else sheet(m, [0, 0.22, 0.45, 1], [-1, 1], (t, s) => path(t).add(new Vector3(s * 0.008, 0, 0)), held, colour);

    for (let i = 0; i < count; i++) {
      const t = node(i);
      const k = i / (count - 1);
      const from = path(t);
      const down = hangAt(Math.min(1, t + 0.03)).sub(hangAt(t - 0.03)).normalize();
      const way = i % 2 ? 1 : -1;
      // The two ranks wind round the stem just a little.
      const twist = 0.5 * (k - 0.35) + (i % 2 ? 0.1 : -0.08);
      const ahead = new Vector3().crossVectors(new Vector3(1, 0, 0), down).normalize();
      const out = new Vector3(way * Math.cos(twist), 0, 0).addScaledVector(ahead, Math.sin(twist) * -way).normalize();
      const flat = new Vector3().crossVectors(out, down).normalize();
      const long = mix(0.165, 0.05, Math.pow(k, 0.85)) * (i === 0 ? 1.06 : 1);
      const deep = mix(0.05, 0.022, k);
      const plump = mix(0.0165, 0.008, k);
      const at = (u: number, s: number) => {
        // The keel rises away from the stem's end, and the lips bulge towards it.
        const keel = -0.05 * u - 0.3 * u * u;
        const depth = deep * (1 - u) * (0.55 + 0.45 * smooth(0, 0.14, u) + 1.7 * u);
        const r = Math.abs(s);
        return from
          .clone()
          .addScaledVector(out, long * (u - 0.08 * u * u) * (1 - 0.06 * r))
          .addScaledVector(down, long * keel + depth * (r * 1.05 - 0.2))
          .addScaledVector(flat, Math.sign(s) * plump * Math.sin(Math.PI * Math.min(1, r * 0.82)) * (1 - u) * (1 + 1.2 * u));
      };
      const rows = level ? [[0, 0.13, 0.36, 0.66, 1], [0, 0.16, 0.5, 1], [0, 0.3, 1]][detail] : [0, 0.06, 0.14, 0.26, 0.4, 0.55, 0.7, 0.85, 1];
      // The little green and yellow flowers that the claw holds.
      if (!level && i < count - 2)
        for (const f of [0.18, 0.3, 0.42]) {
          const foot = at(f, 0).addScaledVector(down, deep * 0.55);
          const go = out.clone().multiplyScalar(0.55).addScaledVector(down, 1).normalize();
          const size = deep * random.between(0.9, 1.3);
          stem(m, (t) => foot.clone().addScaledVector(go, size * t), (t) => 0.0034 * Math.sin(Math.PI * (0.3 + 0.7 * t)), 3, 5, () => [0, 0, 0.55 * t, 0.8], (t) => YELLOW.clone().lerp(GREEN, 1 - t));
        }
      const across = !level ? [-1, -0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8, 1] : detail === 0 ? [-1, -0.45, 0, 0.45, 1] : detail === 1 ? [-1, 0, 1] : [-1, 1];
      const young = smooth(0.55, 1, k);
      const paint = (u: number, s: number) => {
        const c = DEEP.clone().lerp(RED, smooth(0, 0.3, u) * 0.7 + 0.3 * Math.abs(s));
        c.lerp(YELLOW, smooth(mix(0.55, 0.25, young), 1, u) * 0.95);
        return c.lerp(GREEN, 0.35 * young * u);
      };
      const own = (u: number, s: number): [number, number, number, number] => [0.02 + 0.98 * u, s, 0.55 * t + 0.12 * u, clamp(0.45 + 0.35 * u + 0.25 * Math.abs(s))];
      if (detail === 2) {
        // From far off, one flat claw: keel above, lips below.
        const flatAt = (u: number, s: number) => at(u, s > 0 ? 1 : 0.0001);
        sheet(m, rows, across, flatAt, (u, s) => own(u, s > 0 ? 0.86 : 0), paint);
      } else sheet(m, rows, across, at, own, paint);
    }
    return m.build();
  },
  colours: { lit: '#ffffff', shade: '#a98a9c', through: '#fff0d8' },
  coloured: true,
  leafy: 0.4,
  paint: /* glsl */ `
  float y = abs(vA.y), claw = step(0.01, vA.x);
  float worn = noise(vLocal.xy * vec2(90.0, 130.0));
  base *= 0.9 + 0.2 * worn;
  // The lips are yellow, and green at the very edge.
  float lip = smoothstep(0.66, 0.84, y + 0.05 * worn) * claw;
  float edge = smoothstep(0.86, 0.95, y + 0.03 * worn) * claw;
  base = mix(base, vec3(0.93, 0.76, 0.26) * (0.6 + 0.4 * shade), lip * 0.8);
  base = mix(base, vec3(0.53, 0.64, 0.24) * (0.6 + 0.4 * shade), edge * 0.85);
  through = mix(through, base * 1.3, lip);
  // A waxy bloom along the keel.
  base = mix(base, vec3(0.96, 0.62, 0.5), smoothstep(0.3, 0.0, y) * claw * 0.16 * smoothstep(0.0, 0.8, n.y));`,
};

/**
 * One clump of heliconia, from its foot: leaves that fan out from the middle, and flower heads that come out of the sheaths beside them.
 * `size` 1 is two metres of leaf. Give the first list to HELICONIA and the second to HELICONIA_FLOWER.
 */
export function heliconia(
  random: Random,
  { at, size = 1, leaves = 7, flowers = 1, hue = 0, value = 1, facing }: { at: readonly [number, number, number]; size?: number; leaves?: number; flowers?: number; hue?: number; value?: number; facing?: number },
): { leaves: Planting[]; flowers: Planting[] } {
  const first = random() * Math.PI * 2;
  const all = Array.from({ length: leaves }, (_, i): Planting & { yaw: number } => {
    const k = (i + 0.5) / leaves;
    const yaw = first + i * 2.4 + random.between(-0.3, 0.3);
    const lean = mix(-0.06, 0.34, k) + random.between(-0.05, 0.05);
    const off = (0.03 + 0.13 * k) * size;
    return {
      yaw,
      at: [at[0] + Math.sin(yaw) * off, at[1], at[2] + Math.cos(yaw) * off],
      turn: new Quaternion().setFromEuler(new Euler(lean, yaw, random.between(-0.12, 0.12), 'YXZ')),
      size: size * mix(1.06, 0.76, k) * random.between(0.92, 1.08),
      hue: clamp(hue + random.between(-0.3, 0.3), -1, 1),
      value: clamp(value * random.between(0.88, 1.1), 0.7, 1.3),
      age: clamp(0.1 + 0.9 * k),
    };
  });
  return {
    leaves: all.map(({ yaw: _, ...planting }) => planting),
    flowers: Array.from({ length: flowers }, (_, i): Planting => {
      // It grows out of a leaf's own stalk, a little above the middle of it, on the side that's asked for.
      const best = facing === undefined ? i % all.length : all.map((leaf, j) => ({ j, off: Math.cos(leaf.yaw - facing) })).sort((a, b) => b.off - a.off)[i % all.length].j;
      const leaf = all[best];
      const from = ribAt(0.36).multiplyScalar(leaf.size).applyQuaternion(leaf.turn);
      const yaw = facing === undefined ? leaf.yaw + random.between(-0.4, 0.4) : facing + random.between(-0.5, 0.5);
      return {
        at: [leaf.at[0] + from.x, leaf.at[1] + from.y, leaf.at[2] + from.z],
        turn: new Quaternion().setFromEuler(new Euler(random.between(0.15, 0.4), yaw, random.between(-0.1, 0.1), 'YXZ')),
        size: size * random.between(0.9, 1.1),
        hue: random.between(-0.1, 0.15),
        value: clamp(random.between(0.95, 1.12), 0.7, 1.3),
      };
    }),
  };
}
