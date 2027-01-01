import { Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Sphere, Vector3 } from 'three';
import { type Air, clamp, createMould, createPaint, createRandom, mix, type Random, smooth } from './kit';
import { hills, patch, pipe } from './patch';

/**
 * What lives on the fallen giant, for computers that can draw it: ferns, moss, brackets, small mushrooms, seedlings, drops of resin
 * and a beetle. `skin` says how thin a thing is: 1 for a fern, 0.3 for moss, 0.1 for something that shines, and 0 for the rest.
 */
type Mould = ReturnType<typeof createMould>;
type V3 = [number, number, number];
export interface Host {
  mould: Mould;
  /** Everything added since the last call is this thin. */
  skin(k: number): void;
}

const UP = new Vector3(0, 1, 0);
const add = (p: readonly number[], d: Vector3, k: number): V3 => [p[0] + d.x * k, p[1] + d.y * k, p[2] + d.z * k];
const tones = (...list: string[]) => list.map((c) => new Color(c));
const blend = (a: Color, b: Color, k: number, into: Color) => into.copy(a).lerp(b, clamp(k));

const GREENS = [tones('#a2bb52', '#4b7335', '#c2cf7a'), tones('#8aa84f', '#3f6c3c', '#b3c671'), tones('#b0bb58', '#5d7a31', '#cfd389')];

/** A fern whose fronds unroll, arch over and hang. Every leaflet is curved, and folded along its rib. */
export function growFern(host: Host, at: V3, size: number, fronds: number, random: Random, lean: number, open = 2 * Math.PI) {
  const { mould } = host;
  const pairs = 21;
  const [along, side, up, arm, over, face] = [0, 1, 2, 3, 4, 5].map(() => new Vector3());
  const paint = new Color();
  for (let i = 0; i < fronds; i++) {
    const way = lean + ((i + 0.5) / fronds - 0.5) * open + random.between(-0.25, 0.25);
    const long = size * random.between(0.78, 1.12);
    const out = new Vector3(Math.cos(way), 0, Math.sin(way));
    side.set(-Math.sin(way), 0, Math.cos(way));
    const rise = random.between(1.1, 1.75);
    const sway = random.between(-0.14, 0.14);
    const [lit, dim, pale] = random.pick(GREENS);
    const spine = (t: number, into = new Vector3()) =>
      into.set(at[0], at[1] + long * (rise * t - 0.8 * rise * t * t * t), at[2]).addScaledVector(out, long * (t * 0.42 + t * t * 0.42)).addScaledVector(side, long * sway * t * t);
    const line = Array.from({ length: 17 }, (_, j) => spine(j / 16));
    pipe(mould, line, 4, (j) => long * 0.0125 * (1.15 - j / 16), (j) => [j / 16, 1, (j / 16) * 0.8, 0.8], new Color('#6a5430'));
    for (let p = 0; p < pairs; p++)
      for (const s of [-1, 1]) {
        const t = 0.13 + ((p + (s > 0 ? 0.25 : 0)) / pairs) * 0.865;
        const here = spine(t);
        spine(Math.min(1.03, t + 0.03), along).sub(here).normalize();
        up.crossVectors(side, along).normalize();
        if (up.y < 0) up.negate();
        const reach = long * (0.255 * Math.pow(Math.sin(Math.PI * Math.pow(0.1 + 0.9 * t, 1.2)), 0.85) + 0.012);
        const half = ((long * 0.86) / pairs) * 0.44;
        arm.copy(side).multiplyScalar(s).addScaledVector(along, 0.34).addScaledVector(up, 0.06).normalize();
        over.crossVectors(arm, up).normalize().multiplyScalar(s);
        face.crossVectors(over, arm).normalize().multiplyScalar(s);
        const droop = random.between(0.16, 0.34);
        patch(
          mould,
          7,
          2,
          (j, k) => {
            const q = j / 7;
            const v = k - 1;
            // A few round teeth, and a tip that turns towards the end of the frond.
            const w = half * (1 - q ** 2.6) * (0.72 + 0.28 * Math.abs(Math.sin(q * 15))) * (q ? 1 : 0.35);
            const a = add(here.toArray(), arm, reach * q);
            const b = add(add(a, over, v * w * s + reach * 0.16 * q * q * s), face, Math.abs(v) * w * 0.34 - reach * droop * q * q);
            return b;
          },
          (j, k) => [j / 7, k - 1, t * 0.8, 0.5 + 0.5 * t],
          { paint: (j, k) => (k === 1 ? blend(dim, pale, 0.35 + 0.3 * (j / 7), paint) : blend(dim, lit, 0.25 + 0.75 * (j / 7) + (s > 0 ? 0.12 : -0.12), paint)), flip: s < 0 },
        );
      }
  }
  host.skin(1);
}

/** A shelf of a bracket fungus, grown in waves: each year's edge is a ridge, and the newest is pale and soft. Pores below. */
export function growShelf(host: Host, at: V3, out: Vector3, size: number, bands: readonly Color[], random: Random) {
  const forward = out.clone().normalize();
  const side = new Vector3(forward.z, 0, -forward.x).normalize();
  const up = new Vector3().crossVectors(forward, side).normalize();
  if (up.y < 0) up.negate();
  const seed = random.between(0, 30);
  const [steps, rows] = [44, 30];
  const edge = new Color('#f6e2ba');
  const under = [new Color('#dcc092'), new Color('#9a7a57')] as const;
  const paint = new Color();
  const TOP = 21;
  patch(
    host.mould,
    rows,
    steps,
    (j, k) => {
      const t = (k / steps) * Math.PI;
      const above = j <= TOP;
      const r = above ? (j / TOP) ** 0.9 : 1 - ((j - TOP) / (rows - TOP)) * 0.94;
      const wave = 1 + (0.06 * Math.sin(t * 3 + seed) + 0.09 * (hills(t * 2.6, seed) - 0.5) + 0.03 * (hills(t * 11, seed, 3) - 0.5)) * r;
      const p = add(add(at, side, Math.cos(t) * r * size * wave), forward, Math.sin(t) * r * size * 0.84 * wave - 0.03);
      const ridge = 0.018 * Math.sin(r * 23 + 1.2 * hills(t * 3, r * 4, seed)) * smooth(0.1, 0.4, r);
      const h = above ? 0.42 * (1 - r ** 2.3) + ridge + 0.012 * (1 - r) : -0.02 - 0.32 * (1 - r) ** 0.8 - 0.035 * Math.sin(Math.PI * clamp((1 - r) * 8));
      return add(p, up, (h + 0.035 * Math.sin(t * 4 + seed) * r + 0.02 * (hills(t * 6, r * 5, seed) - 0.5)) * size);
    },
    (j, k) => [0, 0, 0, j > TOP + 1 ? 0.42 : mix(0.55, 1, Math.sin((k / steps) * Math.PI)) * (0.8 + 0.2 * hills(k * 0.5, j * 0.8, seed))],
    {
      paint: (j, k) => {
        const r = j / TOP;
        if (j > TOP) return blend(j < TOP + 2 ? edge : under[0], under[1], (j - TOP) / (rows - TOP), paint);
        const wander = Math.max(0, r + 0.05 * (hills(k * 0.25, r * 3, seed) - 0.5));
        const band = Math.floor(wander * 7.5);
        blend(bands[band % 3], bands[(band + 1) % 3], smooth(0.7, 1, (wander * 7.5) % 1), paint);
        paint.multiplyScalar(0.9 + 0.22 * hills(k * 0.9, j * 1.3, seed));
        return paint.lerp(bands[3], smooth(0.74, 0.9, wander)).lerp(edge, smooth(0.86, 1, r));
      },
      flip: true,
    },
  );
  host.skin(0);
}

const MOSS = tones('#7f9440', '#6b8a3c', '#93a04a', '#a9b45a');
/** A cushion of moss, lumpy and soft, with fine shoots that stand up from it and a few stalks with spores. */
export function growCushion(host: Host, at: V3, out: Vector3, size: number, random: Random) {
  const n = out.clone().normalize();
  const u = new Vector3(0, 0, 1).cross(n).normalize();
  const v = new Vector3().crossVectors(n, u);
  const seed = random.between(0, 30);
  const tone = random.pick(MOSS);
  const [rows, steps] = [9, 24];
  const on = (r: number, t: number): V3 => {
    const lump = 1 + 0.5 * (hills(Math.cos(t) * 1.6 + 5, Math.sin(t) * 1.6 + 5, seed) - 0.5);
    const h = Math.sqrt(Math.max(0, 1 - r * r)) * (0.72 + 0.5 * (hills(Math.cos(t) * r * 3 + 9, Math.sin(t) * r * 3 + 9, seed + 4) - 0.5)) - (r > 0.97 ? 0.25 : 0);
    return add(add(add(at, u, Math.cos(t) * r * lump * size), v, Math.sin(t) * r * lump * size * 1.25), n, h * size * 0.62);
  };
  patch(host.mould, rows, steps, (j, k) => on(1 - (j / rows) ** 1.2, (k / steps) * 2 * Math.PI), (j) => [0, 0, 0, mix(0.4, 1, j / rows)], { round: true, paint: tone });
  host.skin(0.3);
  // The shoots: thin blades, most of them upright.
  const tip = tone.clone().lerp(new Color('#d6dc8c'), 0.55);
  const many = Math.round(150 * Math.min(1.6, size / 0.15));
  const blade = new Vector3();
  for (let i = 0; i < many; i++) {
    const r = Math.sqrt(random()) * 0.98;
    const t = random() * 2 * Math.PI;
    const foot = on(r, t);
    blade.copy(n).addScaledVector(u, Math.cos(t) * r * 0.8 + random.between(-0.45, 0.45)).addScaledVector(v, Math.sin(t) * r * 0.8 + random.between(-0.45, 0.45)).normalize();
    spike(host.mould, foot, blade, random.between(0.02, 0.045) * (0.6 + size * 2.4), 0.0042, tone, tip, random);
  }
  host.skin(1);
  for (let i = 0; i < 9; i++) stalk(host.mould, on(random() * 0.8, random() * 6.28), size * random.between(0.35, 0.6) + 0.03, random);
  host.skin(0);
}
/** One thin blade, two triangles, bent a little. */
function spike(mould: Mould, foot: V3, way: Vector3, long: number, wide: number, low: Color, high: Color, random: Random) {
  const turn = random() * 3.1;
  const cross = new Vector3(Math.cos(turn), 0, Math.sin(turn)).cross(way).normalize();
  const n = new Vector3().crossVectors(cross, way).normalize().lerp(way, 0.55).normalize().toArray() as V3;
  const a = mould.corner(add(foot, cross, -wide), n, low, [0, 1, 0, 0.55]);
  const b = mould.corner(add(foot, cross, wide), n, low, [0, 1, 0, 0.55]);
  const c = mould.corner(add(add(foot, way, long * 0.62), cross, wide * 0.9), n, high, [0.6, 1, 0.1, 0.9]);
  const d = mould.corner(add(foot, way, long), n, high, [1, 1, 0.2, 1]);
  mould.face(a, b, c, d);
}
/** A stalk of a moss, with its spores in a small urn. */
function stalk(mould: Mould, foot: V3, long: number, random: Random) {
  const lean = new Vector3(random.between(-0.4, 0.4), 1, random.between(-0.2, 0.5)).normalize();
  const line = Array.from({ length: 6 }, (_, j) => new Vector3(...foot).addScaledVector(lean, (long * j) / 5).add(new Vector3(0, -long * 0.12 * (j / 5) ** 3, long * 0.14 * (j / 5) ** 3)));
  pipe(mould, line, 3, (j) => [0.0016, 0.0014, 0.0014, 0.0014, 0.0052, 0.0008][j], (j) => [j / 5, 1, 0.3 * (j / 5), 1], new Color('#a8602f'));
}

/** Loose moss that hangs from an edge: strands with short side shoots. */
export function hangMoss(host: Host, at: V3, long: number, random: Random) {
  const tone = random.pick(MOSS);
  const tip = tone.clone().lerp(new Color('#d6dc8c'), 0.4);
  const drift = new Vector3(random.between(-0.25, 0.25), -1, random.between(0.02, 0.3)).normalize();
  const steps = Math.max(4, Math.round(long / 0.016));
  for (let i = 0; i < steps; i++) {
    const q = i / steps;
    const p = add(at, drift, long * q);
    p[0] += 0.02 * Math.sin(q * 5 + at[0] * 30);
    const way = new Vector3((i % 2 ? 1 : -1) * 0.8, -0.75, random.between(-0.2, 0.7)).normalize();
    spike(host.mould, p, way, mix(0.034, 0.014, q), 0.0045, tone, tip, random);
    spike(host.mould, p, drift, (long / steps) * 2.1, 0.0026, tone, tone, random);
  }
  host.skin(1);
}

const CAPS = [tones('#d9b98a', '#8f6238', '#f1e0bf'), tones('#e5cfa6', '#a9814f', '#f6ebd2')];
/** A small mushroom: a thin stalk, a bell with fine pleats, and gills below. */
export function growMushroom(host: Host, at: V3, lean: Vector3, size: number, random: Random) {
  const { mould } = host;
  const [cap, crown, stem] = random.pick(CAPS);
  const way = lean.clone().normalize();
  // It starts out sideways and then grows straight up.
  const line = Array.from({ length: 8 }, (_, j) => {
    const q = j / 7;
    return new Vector3(...at).addScaledVector(way, size * 0.34 * Math.sin(q * 1.5)).addScaledVector(UP, size * (0.9 * q * q + 0.25 * q));
  });
  pipe(mould, line, 7, (j) => size * (0.045 - 0.014 * (j / 7)), (j) => [0, 0, 0, 0.6 + 0.4 * (j / 7)], stem);
  const head = line[7];
  const wide = size * random.between(0.24, 0.34);
  const tall = wide * random.between(0.75, 1.15);
  const tip = new Vector3(random.between(-0.2, 0.2), 1, random.between(0, 0.25)).normalize();
  const [u, v] = [new Vector3(1, 0, 0), new Vector3()];
  v.crossVectors(tip, u).normalize();
  u.crossVectors(v, tip).normalize();
  const paint = new Color();
  const steps = 26;
  patch(
    mould,
    11,
    steps,
    (j, k) => {
      const t = (k / steps) * 2 * Math.PI;
      const inside = j < 3;
      const q = inside ? 1 - (3 - j) * 0.3 : 1 - (j - 3) / 8;
      const pleat = 1 + 0.028 * (k % 2 ? 1 : -1) * q ** 4;
      const r = wide * (inside ? q : Math.sin(Math.min(1, q) * Math.PI * 0.5) ** 0.85 * (1 + 0.1 * q ** 8)) * pleat;
      const h = inside ? -tall * 0.05 + (1 - q) * tall * 0.5 : tall * (1 - q ** 2.1) ** 0.9;
      return add(add(add(head.toArray(), u, Math.cos(t) * r), v, -Math.sin(t) * r), tip, h);
    },
    (j, k) => [0, 0, 0, j < 3 ? 0.5 + 0.15 * (k % 2) : 1],
    { round: true, paint: (j, k) => (j < 3 ? blend(stem, crown, 0.15 + 0.35 * (k % 2), paint) : blend(cap, crown, smooth(6, 11, j) + 0.16 * (k % 2), paint)) },
  );
  host.skin(0);
}

/** A tree that has just come up: a thin stem, a few pairs of leaves, and the newest still red. */
export function growSeedling(host: Host, at: V3, size: number, turn: number, random: Random) {
  const { mould } = host;
  const line = Array.from({ length: 9 }, (_, j) => new Vector3(at[0] + 0.02 * size * Math.sin(j * 0.9 + turn), at[1] + (size * j) / 8, at[2] + 0.03 * size * Math.sin(j * 0.5)));
  pipe(mould, line, 6, (j) => size * 0.014 * (1.2 - 0.08 * j), (j) => [0, 1, 0.5 * (j / 8), 0.9], new Color('#85713f'));
  const [lit, dim, red, rib] = tones('#a3ba52', '#557a38', '#b98a4c', '#d3da92');
  const paint = new Color();
  [0.42, 0.68, 0.98].forEach((h, tier) => {
    for (let i = 0; i < 2 + (tier > 1 ? 1 : 0); i++) {
      const way = turn + tier * 1.45 + (i / (2 + (tier > 1 ? 1 : 0))) * Math.PI * 2 + random.between(-0.2, 0.2);
      const out = new Vector3(Math.cos(way), 0.28, Math.sin(way) * 0.9).normalize();
      const side = new Vector3(-Math.sin(way), 0, Math.cos(way));
      const top = new Vector3().crossVectors(side, out).normalize();
      if (top.y < 0) top.negate();
      const long = size * [0.5, 0.62, 0.42][tier];
      patch(
        mould,
        12,
        6,
        (j, k) => {
          const q = j / 12;
          const s = k / 3 - 1;
          const half = long * 0.2 * Math.sin(Math.PI * Math.pow(q, 0.75)) * (q > 0.9 ? 1 - (q - 0.9) * 6 : 1) + 0.0012;
          const p = add(add([at[0], at[1] + h * size, at[2]], out, long * q), side, s * half);
          // A groove along the rib, a little swelling between the veins, and the whole leaf hangs.
          return add([p[0], p[1] - long * 0.5 * q * q, p[2]], top, Math.abs(s) * half * 0.36 + 0.035 * half * Math.sin(q * 34 - Math.abs(s) * 5) * Math.abs(s));
        },
        (j, k) => [j / 12, k / 3 - 1, 0.5 + 0.4 * (j / 12), 0.95],
        { paint: (j, k) => (k === 3 ? paint.copy(rib) : blend(dim, tier > 1 ? red : lit, 0.35 + 0.5 * (j / 12) + 0.14 * Math.sin(j * 2.9 - Math.abs(k - 3) * 1.2), paint)) },
      );
    }
  });
  host.skin(1);
}

/** Resin that came out of the wood: a bead, and sometimes a run below it. */
export function weepResin(host: Host, at: V3, size: number, run: number) {
  const amber = new Color('#9c5416');
  const steps = 12;
  patch(
    host.mould,
    8,
    steps,
    (j, k) => {
      const t = (k / steps) * 2 * Math.PI;
      const r = Math.sin(((1 - j / 8) * Math.PI) / 2);
      const down = Math.sin(t) < 0 ? 1 + run * (1 - 0.3 * r) : 1;
      // Narrow where it has run, and round again at its end.
      const neck = Math.sin(t) < 0 && run ? 0.72 : 1;
      return [at[0] + Math.cos(t) * r * size * neck, at[1] + Math.sin(t) * r * size * down, at[2] + size * 0.62 * Math.cos(((1 - j / 8) * Math.PI) / 2) - 0.002];
    },
    (j) => [j / 8, 0, 0, 1],
    { round: true, paint: amber },
  );
  host.skin(0.1);
}

/** Splinters that were left standing where the wood broke before the cut met it. */
export function leaveSplinters(host: Host, along: (k: number) => V3, many: number, random: Random) {
  const [pale, dark] = tones('#a87f50', '#6b4428');
  const paint = new Color();
  for (let i = 0; i < many; i++) {
    const foot = along((i + random()) / many);
    const long = random.between(0.025, 0.11) * (i % 5 ? 1 : 1.5);
    const way = new Vector3(random.between(-0.2, 0.2), random.between(-0.1, 0.35), 1).normalize();
    const wide = random.between(0.006, 0.016);
    const line = [-0.02, 0.3, 0.62, 1].map((q) => new Vector3(...foot).addScaledVector(way, long * q).add(new Vector3(0, -0.14 * long * q * q, 0)));
    const edge = random() * 3;
    pipe(host.mould, line, 4, (j, a) => wide * [1, 0.9, 0.55, 0.06][j] * (0.55 + 0.45 * Math.abs(Math.cos(a + edge))), (j) => [0, 0, 0, 0.55 + 0.15 * j], (j, k) => blend(dark, pale, 0.3 * j + (k % 2 ? 0.25 : 0), paint));
  }
  host.skin(0);
}

/** A rounded body part: a ball that has been stretched, turned and painted. */
function egg(mould: Mould, at: Vector3, r: V3, turn: Quaternion, paint: Color | ((up: number, round: number) => Color), sides = 16, rings = 10) {
  const p = new Vector3();
  patch(
    mould,
    rings,
    sides,
    (j, k) => {
      const [up, round] = [(1 - j / rings) * Math.PI, (k / sides) * Math.PI * 2];
      p.set(Math.sin(up) * Math.cos(round) * r[0], Math.cos(up) * r[1], Math.sin(up) * Math.sin(round) * -r[2]).applyQuaternion(turn).add(at);
      return [p.x, p.y, p.z];
    },
    () => [0, 0, 0, 1],
    { round: true, paint: typeof paint === 'function' ? (j, k) => paint(1 - (2 * j) / rings, (k / sides) * 2 * Math.PI) : paint },
  );
}

/** A giant metallic wood borer, Euchroma gigantea, which lays its eggs in fallen trees. It sits on the cut, head up. */
export function seatBeetle(host: Host, at: V3, size: number, turn: number) {
  const { mould } = host;
  const lean = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), turn);
  const put = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(size).applyQuaternion(lean).add(new Vector3(...at));
  const [green, copper, violet, black] = tones('#4f8a5a', '#b0703a', '#6a4a72', '#2a2622');
  const paint = new Color();
  // The wing cases, with fine lines and a seam down the middle.
  egg(mould, put(0, -0.12, 0.17), [0.25 * size, 0.56 * size, 0.17 * size], lean, (y, round) => {
    const seam = Math.abs(Math.cos(round)) < 0.16 && Math.sin(round) < 0 ? 0.5 : 1;
    return blend(blend(green, copper, 0.5 + 0.5 * Math.sin(round * 9 + y * 3), paint).clone(), violet, Math.max(0, -y - 0.1) * 0.9, paint).multiplyScalar(seam);
  }, 26, 16);
  egg(mould, put(0, 0.4, 0.15), [0.24 * size, 0.17 * size, 0.14 * size], lean, (_, round) => blend(green, violet, Math.abs(Math.cos(round)) < 0.5 ? 0.15 : 0.85, paint));
  egg(mould, put(0, 0.56, 0.13), [0.14 * size, 0.1 * size, 0.1 * size], lean, green);
  for (const s of [-1, 1]) {
    egg(mould, put(0.105 * s, 0.59, 0.15), [0.04 * size, 0.055 * size, 0.05 * size], lean, black, 8, 6);
    pipe(mould, [put(0.05 * s, 0.63, 0.12), put(0.12 * s, 0.76, 0.16), put(0.24 * s, 0.86, 0.12), put(0.33 * s, 0.88, 0.05)], 4, (j) => size * (0.017 - 0.003 * j), () => [0, 0, 0, 1], black);
    for (const [from, out, up] of [[0.34, 0.52, 0.62], [0.06, 0.6, 0.0], [-0.14, 0.52, -0.56]])
      pipe(mould, [put(0.16 * s, from, 0.08), put(mix(0.16, out, 0.55) * s, mix(from, up, 0.45), 0.17), put(out * s, up, 0.02), put((out + 0.07) * s, up + Math.sign(up || 1) * 0.1, 0.01)], 5, (j) => size * [0.042, 0.034, 0.02, 0.01][j], () => [0, 0, 0, 0.9], black);
  }
  host.skin(0.1);
}

/**
 * Leafcutter ants, Atta cephalotes, on their way along a path over the wood: some go out with nothing, and others bring home a piece
 * of leaf that they hold up like a sail.
 */
export function createAnts(air: Air, path: readonly V3[], count: number): { mesh: InstancedMesh; dispose(): void } {
  const mould = createMould();
  const random = createRandom(17);
  const none = new Quaternion();
  const body = tones('#7a3d22', '#9a5330');
  // An ant a metre long, head towards +y, standing on z = 0.
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
  egg(mould, at(0, -0.3, 0.2), [0.12, 0.19, 0.12], none, body[1], 10, 7);
  egg(mould, at(0, -0.08, 0.2), [0.04, 0.05, 0.05], none, body[0], 6, 4);
  egg(mould, at(0, 0.09, 0.21), [0.07, 0.17, 0.08], none, body[0], 8, 6);
  egg(mould, at(0, 0.36, 0.23), [0.14, 0.13, 0.1], none, body[1], 10, 7);
  for (const s of [-1, 1]) pipe(mould, [at(0.05 * s, 0.45, 0.25), at(0.16 * s, 0.6, 0.34), at(0.24 * s, 0.76, 0.22)], 3, (j) => 0.014 - 0.003 * j, () => [0, 0, 0, 1], body[0]);
  // Six legs in two sets of three, which take turns. `a` says which set, and how far down the leg.
  [-1, 1].forEach((s, side) =>
    [0.2, 0.08, -0.03].forEach((y, i) => {
      const reach = [0.34, 0.06, -0.4][i];
      pipe(mould, [at(0.05 * s, y, 0.2), at(0.26 * s, y + reach * 0.4, 0.36), at(0.44 * s, y + reach * 0.9, 0.02)], 3, (j) => 0.02 - 0.005 * j, (j) => [(i + side) % 2 ? 1 : -1, j / 2, 0, 1], body[0]);
    }),
  );
  // The piece of leaf, cut in a round line.
  const [green, pale] = tones('#8db04a', '#c2d27c');
  patch(
    mould,
    5,
    10,
    (j, k) => {
      const [r, t] = [j / 5, (k / 10) * 2 * Math.PI];
      const x = Math.cos(t) * r * 0.42 * (1 + 0.16 * Math.sin(t * 2 + 1));
      const y = Math.sin(t) * r * 0.5;
      return [0.05 * Math.sin(y * 5) + 0.03, 0.34 + x, 0.84 + y * 0.9 + 0.08 * x];
    },
    () => [0, 0, 1, 1],
    { round: true, paint: (j, k) => ((k * 3) % 5 === 0 && j > 1 ? pale : green) },
  );
  const geometry = mould.build();
  const walk = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  // Where on the path, how fast and which way, whether it carries something, and its size.
  for (let i = 0; i < count; i++) {
    const home = i % 5 < 2;
    walk.setXYZW(i, (i + random.between(-0.35, 0.35)) / count, (home ? -1 : 1) * random.between(0.85, 1.15), home ? 1 : random() < 0.1 ? 1 : 0, random.between(0.8, 1.25));
  }
  geometry.setAttribute('walk', walk);
  const reach = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1], p[2] - path[i][2]), 0);
  const material = createPaint(air, {
    uniforms: { uPath: { value: path.map((p) => new Vector3(...p)) } },
    declare: `#define STEPS ${path.length - 1}\n`,
    attributes: /* glsl */ `
attribute vec4 a, walk;
uniform vec3 uPath[STEPS + 1];
vec3 onPath(float s) {
  float at = clamp(s, 0.0, 0.9999) * float(STEPS);
  int i = int(at);
  return mix(uPath[i], uPath[i + 1], fract(at));
}`,
    bend: /* glsl */ `
      float s = fract(walk.x + uTime * walk.y * ${(0.052 / reach).toFixed(5)}), way = sign(walk.y), size = walk.w * 0.052 * smoothstep(0.0, 0.03, s) * smoothstep(1.0, 0.97, s);
      if (a.z > 0.5) size *= walk.z;
      vec3 here = onPath(s), ahead = normalize(onPath(s + 0.012) - onPath(s - 0.012)) * way;
      // They never walk quite straight, and they keep to the right.
      vec3 over = normalize(cross(ahead, vec3(0.0, 0.0, 1.0)));
      float drift = sin(s * 70.0 + walk.x * 50.0) * 0.012 + 0.03;
      float stride = sin(uTime * 15.0 + walk.x * 90.0);
      p.y += a.x * a.y * stride * 0.13;
      p.z += a.y * max(0.0, a.x * cos(uTime * 15.0 + walk.x * 90.0)) * 0.05;
      vec3 up = cross(over, ahead);
      n = over * n.x + ahead * n.y + up * n.z;
      p = here + over * drift + (over * p.x + ahead * p.y + up * p.z) * size;`,
    paint: 'through = vColor * 1.4; base *= 1.25;',
    leafy: 0.3,
  });
  const mesh = new InstancedMesh(geometry, material, count);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new Matrix4());
  mesh.boundingSphere = new Sphere().setFromPoints(path.map((p) => new Vector3(...p)));
  return {
    mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
