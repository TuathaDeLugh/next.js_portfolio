import { DataTexture, FloatType, IcosahedronGeometry, OctahedronGeometry, NearestFilter, RGBAFormat, Vector3 } from 'three';
import { clamp, createRandom, mix, type Random, smooth } from '../kit';
import type { LeafSort } from './pictures';

// The shapes of whole crowns. A crown is measured in its own radius, with the end of the trunk at 0 and y up, so one shape does for trees of any size.
// Every shape of one stock has the same number of parts. They're kept in a picture of numbers, and the graphics card looks up the sort that each tree needs,
// so one draw call can hold a mixed forest.

/** A heap of leaves at the end of a branch, made of small uneven clumps. */
export interface Lobe {
  at: Vector3;
  wide: number;
  /** Its height as a part of its width. */
  flat: number;
  clumps: { at: Vector3; size: number; flat: number }[];
}

interface Sort {
  name: string;
  leaf: LeafSort;
  limbs: number;
  /** Where the first and the last limb leave the stem. */
  forks: readonly [number, number];
  /** 0 to 1: how far a limb runs upward before it runs outward. */
  rise: number;
  /** How thickly its leaves lie, 1 for an ordinary tree. */
  thick?: number;
  lobes(random: Random): { at: Vector3; wide: number; flat: number }[];
}

const around = (turn: number, out: number, y: number) => new Vector3(Math.cos(turn) * out, y, Math.sin(turn) * out);
const GOLD = 2.39996;

/** Lobes all over a dome. `cap` is how far down its sides they come, as a height on a ball from 1 (the top) to -1. */
const dome = (random: Random, count: number, { cap, base, high, wide, flat, gap = 0 }: { cap: number; base: number; high: number; wide: readonly [number, number]; flat: readonly [number, number]; gap?: number }) => {
  const open = random() * 6.28;
  return Array.from({ length: count }, (_, i) => {
    const y = mix(1, cap, (i + 0.35) / count);
    const turn = i * GOLD + random.between(-0.22, 0.22);
    const w = random.between(...wide) * mix(1.08, 0.86, i / count);
    // A bite out of one side, where a limb came down long ago.
    const bite = 1 - gap * smooth(0.5, 0.98, Math.cos(turn - open)) * smooth(0, 0.3, i / count);
    const out = (1 - w * 0.92) * Math.sqrt(1 - y * y) * random.between(0.88, 1.04) * bite;
    return { at: around(turn, out, base + high * y * random.between(0.9, 1.07) * mix(1, 0.8, 1 - bite)), wide: w, flat: random.between(...flat) };
  });
};

const OLD: readonly Sort[] = [
  {
    // Kapok: a broad umbrella in flat storeys that stand apart, on great limbs.
    name: 'kapok',
    leaf: 2,
    limbs: 6,
    forks: [0.11, 0.25],
    rise: 0.5,
    thick: 0.66,
    lobes: (random) => {
      const ring = (count: number, out: number, y: number, wide: number, flat: number, shift: number) =>
        Array.from({ length: count }, (_, i) => ({ at: around(((i + shift) / count) * Math.PI * 2 + random.between(-0.16, 0.16), out * random.between(0.86, 1.07), y + random.between(-0.055, 0.055)), wide: wide * random.between(0.78, 1.2), flat: flat * random.between(0.85, 1.2) }));
      return [...ring(2, 0.14, 0.76, 0.2, 0.3, 0), ...ring(6, 0.42, 0.62, 0.19, 0.28, 0.3), ...ring(11, 0.79, 0.44, 0.155, 0.27, 0), ...ring(5, 0.58, 0.24, 0.115, 0.3, 0.45)];
    },
  },
  { name: 'dipteryx', leaf: 1, limbs: 6, forks: [0.11, 0.34], rise: 0.72, thick: 0.8, lobes: (random) => dome(random, 25, { cap: -0.1, base: 0.3, high: 0.62, wide: [0.15, 0.24], flat: [0.62, 0.85], gap: 0.12 }) },
  { name: 'broccoli', leaf: 0, limbs: 5, forks: [0.1, 0.25], rise: 0.62, lobes: (random) => dome(random, 21, { cap: -0.18, base: 0.26, high: 0.46, wide: [0.21, 0.31], flat: [0.62, 0.85] }) },
  { name: 'broken', leaf: 3, limbs: 4, forks: [0.1, 0.38], rise: 0.56, lobes: (random) => dome(random, 16, { cap: -0.16, base: 0.24, high: 0.58, wide: [0.19, 0.34], flat: [0.5, 0.8], gap: 0.5 }) },
  {
    // Storeys, each a ring of flat plates.
    name: 'storeys',
    leaf: 0,
    limbs: 5,
    forks: [0.1, 0.44],
    rise: 0.3,
    lobes: (random) =>
      ([[1, 0, 0.74, 0.24], [5, 0.38, 0.6, 0.23], [8, 0.68, 0.36, 0.22], [6, 0.5, 0.14, 0.18]] as const).flatMap(([count, out, y, wide], r) =>
        Array.from({ length: count }, (_, i) => ({ at: around(((i + r * 0.37) / count) * Math.PI * 2 + random.between(-0.2, 0.2), out * random.between(0.85, 1.1), y + random.between(-0.05, 0.05)), wide: wide * random.between(0.85, 1.2), flat: random.between(0.34, 0.5) })),
      ),
  },
  { name: 'feathered', leaf: 1, limbs: 5, forks: [0.1, 0.34], rise: 0.66, lobes: (random) => dome(random, 18, { cap: -0.3, base: 0.3, high: 0.5, wide: [0.2, 0.3], flat: [0.7, 1], gap: 0.28 }) },
];
/** Young trees that stand in the shade: a few thin tufts round a stem that hasn't forked yet. */
const YOUNG: readonly Sort[] = [0, 3].map((leaf, which) => ({
  name: `young ${which}`,
  leaf: leaf as LeafSort,
  limbs: 4,
  forks: [0.04, 0.62] as const,
  rise: 0.35,
  lobes: (random) => [{ at: new Vector3(0.05, 1.05, 0.02), wide: 0.3, flat: 0.8 }, ...Array.from({ length: 7 }, (_, i) => ({ at: around(i * GOLD, mix(0.68, 0.4, i / 6) * random.between(0.85, 1.1), mix(0.16, 0.86, i / 6) + random.between(-0.06, 0.06)), wide: random.between(0.22, 0.32), flat: random.between(0.5, 0.75) }))],
}));
export const STOCKS = { old: OLD, young: YOUNG } as const;
export type Stock = keyof typeof STOCKS;

/** What's drawn of a crown at each distance: painted cards, sprays of modelled leaves, and the sides and lengths of the stem, limbs, branches and twigs. */
export interface Share {
  cards: number;
  sprays: number;
  /** How round the dark inside of each heap is: 2 has twenty sides, 1 has eight, and far off there's none. */
  solid: 0 | 1 | 2;
  /** Clumps in each lobe that the cards are laid over. */
  clumps: number;
  wood: { stem: readonly [number, number]; limb: readonly [number, number]; branch: readonly [number, number]; twig: readonly [number, number] };
}
const NONE = [0, 0] as const;
export const SHARES: Record<'plain' | 'rich', Record<Stock, readonly [Share, Share, Share]>> = {
  plain: {
    old: [
      { cards: 520, sprays: 0, solid: 2, clumps: 6, wood: { stem: [8, 7], limb: [6, 6], branch: [4, 2], twig: NONE } },
      { cards: 190, sprays: 0, solid: 1, clumps: 3, wood: { stem: [5, 4], limb: [4, 4], branch: [3, 2], twig: NONE } },
      { cards: 66, sprays: 0, solid: 0, clumps: 1, wood: { stem: [4, 2], limb: [3, 2], branch: NONE, twig: NONE } },
    ],
    young: [
      { cards: 96, sprays: 0, solid: 0, clumps: 4, wood: { stem: [5, 5], limb: [3, 3], branch: NONE, twig: NONE } },
      { cards: 46, sprays: 0, solid: 0, clumps: 2, wood: { stem: [4, 4], limb: [3, 2], branch: NONE, twig: NONE } },
      { cards: 22, sprays: 0, solid: 0, clumps: 1, wood: { stem: [3, 3], limb: NONE, branch: NONE, twig: NONE } },
    ],
  },
  rich: {
    old: [
      { cards: 1100, sprays: 700, solid: 2, clumps: 7, wood: { stem: [22, 22], limb: [14, 20], branch: [7, 9], twig: [4, 3] } },
      { cards: 640, sprays: 190, solid: 1, clumps: 6, wood: { stem: [12, 10], limb: [8, 10], branch: [5, 4], twig: NONE } },
      { cards: 260, sprays: 0, solid: 0, clumps: 4, wood: { stem: [6, 4], limb: [5, 5], branch: [3, 2], twig: NONE } },
    ],
    young: [
      { cards: 150, sprays: 260, solid: 0, clumps: 6, wood: { stem: [12, 14], limb: [7, 8], branch: NONE, twig: [4, 2] } },
      { cards: 110, sprays: 120, solid: 0, clumps: 4, wood: { stem: [7, 7], limb: [5, 4], branch: NONE, twig: [3, 1] } },
      { cards: 60, sprays: 0, solid: 0, clumps: 2, wood: { stem: [5, 4], limb: [3, 3], branch: NONE, twig: NONE } },
    ],
  },
};

/** The heaps of one sort of crown, always the same ones. */
export function lobesOf(stock: Stock, which: number): Lobe[] {
  const random = createRandom(which * 31 + (stock === 'old' ? 17 : 400));
  return STOCKS[stock][which].lobes(random).map((given) => {
    const lobe: Lobe = { ...given, clumps: [] };
    const { at, wide, flat } = lobe;
    const first = random() * 6;
    for (let c = 0; c < 7; c++) {
      const size = wide * (c ? random.between(0.4, 0.6) : 0.62);
      const out = c ? (wide - size) * random.between(0.95, 1.2) : 0;
      const a = first + c * GOLD;
      const middle = new Vector3(at.x + Math.cos(a) * out, at.y + wide * flat * (c ? random.between(-0.42, 0.3) : 0.32), at.z + Math.sin(a) * out);
      // Inside the crown's own radius, with room for the leaves.
      const far = Math.hypot(middle.x, middle.z) || 1;
      const k = Math.min(1, (0.93 - size) / far);
      lobe.clumps.push({ at: middle.set(middle.x * k, middle.y, middle.z * k), size, flat: mix(flat, 1, 0.3) * random.between(0.85, 1.1) });
    }
    return lobe;
  });
}

/** One limb, branch or twig: its path, and how thick it is as a part of the stem. */
export interface Arm {
  path(t: number): Vector3;
  thick(t: number): number;
  kind: 'stem' | 'limb' | 'branch' | 'twig';
  /** How thick the wood is that it grows out of, 0 for the stem itself. */
  from: number;
  /** The wood it meets, and melts into with a soft hollow instead of a seam. */
  meets: Arm[];
}

/** The wood of a crown. Every limb grows out of another one and ends inside a heap of leaves. */
export function armsOf(stock: Stock, which: number, lobes: readonly Lobe[]): Arm[] {
  const sort = STOCKS[stock][which];
  const random = createRandom(which * 57 + (stock === 'old' ? 5 : 200));
  const arms: Arm[] = [];
  /** A curve with a few small kinks, as wood has. It starts out along `rise`. */
  const grow = (a: Vector3, b: Vector3, rise: number, wiggle: number) => {
    const bend = new Vector3(mix(a.x, b.x, 1 - rise), mix(a.y, b.y, mix(0.25, 0.92, rise)), mix(a.z, b.z, 1 - rise));
    const [p, q, r] = [random() * 6, random() * 6, random.between(5, 9)];
    return (t: number) => {
      const held = Math.sin(Math.PI * clamp(t)) * wiggle;
      const at = new Vector3().addScaledVector(a, (1 - t) * (1 - t)).addScaledVector(bend, 2 * t * (1 - t)).addScaledVector(b, t * t);
      at.x += held * (Math.sin(t * r + p) + 0.5 * Math.sin(t * 17 + q));
      at.y += held * 0.6 * Math.sin(t * r * 1.3 + q);
      at.z += held * (Math.cos(t * r + q) + 0.5 * Math.sin(t * 15 + p));
      return at;
    };
  };
  const inside = (l: Lobe) => l.at.clone().add(new Vector3(0, l.wide * l.flat * 0.1, 0));
  // The stem goes on to the topmost heap and gets thinner at every fork.
  const top = lobes.reduce((a, b) => (b.at.y - Math.hypot(b.at.x, b.at.z) * 0.6 > a.at.y - Math.hypot(a.at.x, a.at.z) * 0.6 ? b : a));
  const end = inside(top);
  const leader = grow(new Vector3(0, -0.02, 0), end, 0.9, 0.02);
  const [low, high] = sort.forks;
  const loss = stock === 'old' ? 0.6 : 0.3;
  const stemAt = (y: number) => (1 - loss * smooth(0.03, high * 1.25 + 0.04, y)) * mix(1, 0.22, smooth(high, end.y, y));
  arms.push({ path: leader, thick: (t) => stemAt(leader(t).y), kind: 'stem', from: 0, meets: [] });
  const held = new Set([top]);
  // Limbs go to the heaps that stand furthest out, spread evenly round the stem.
  const spin = random() * 6.28;
  for (let i = 0; i < sort.limbs; i++) {
    const want = spin + ((i * 2) % sort.limbs) * ((Math.PI * 2) / sort.limbs) + (i * 2 >= sort.limbs && sort.limbs % 2 === 0 ? (Math.PI * 2) / sort.limbs : 0);
    const mark = (l: Lobe) => (held.has(l) ? -9 : Math.cos(Math.atan2(l.at.z, l.at.x) - want) + Math.hypot(l.at.x, l.at.z) * 0.8);
    const lobe = lobes.reduce((a, b) => (mark(b) > mark(a) ? b : a));
    held.add(lobe);
    const y = mix(low, high, (i + 0.5) / sort.limbs);
    let t = 0;
    while (t < 1 && leader(t).y < y) t += 0.02;
    // It starts inside the stem, a little lower than where it comes out.
    const first = leader(t).setY(y - 0.02);
    const root = stemAt(y);
    const thick = mix(0.66, 0.42, i / sort.limbs) * root * 1.12;
    const goal = inside(lobe);
    const path = grow(first, goal, sort.rise, 0.022);
    arms.push({ path, thick: (k) => mix(thick, 0.07, Math.pow(k, 0.72)), kind: 'limb', from: root, meets: [] });
  }
  // The stem and its limbs all melt into one another.
  const limbs = [...arms];
  for (const arm of limbs) arm.meets = limbs.filter((other) => other !== arm);
  // The other heaps hang on branches of the nearest limb.
  for (const lobe of lobes) {
    if (held.has(lobe)) continue;
    const to = inside(lobe);
    let best = { cost: 9, limb: limbs[0], t: 0 };
    for (const limb of limbs)
      for (let t = 0.3; t < 0.93; t += 0.07) {
        const p = limb.path(t);
        const cost = p.distanceTo(to) + Math.max(0, p.y - to.y + 0.06) * 1.5;
        if (cost < best.cost) best = { cost, limb, t };
      }
    const root = best.limb.thick(best.t);
    const thick = Math.min(0.24, root * 0.72);
    arms.push({ path: grow(best.limb.path(best.t), to, 0.55, 0.018), thick: (k) => mix(thick, 0.045, Math.pow(k, 0.7)), kind: 'branch', from: root, meets: [best.limb] });
  }
  // And every clump on a twig.
  const carriers = arms.slice(1);
  lobes.forEach((lobe) => {
    const arm = lobe === top ? arms[0] : carriers.reduce((a, b) => (a.path(1).distanceTo(lobe.at) < b.path(1).distanceTo(lobe.at) ? a : b));
    lobe.clumps.slice(1).forEach((clump) => {
      const t = random.between(0.66, 0.9);
      const root = arm.thick(t);
      const thick = Math.min(0.075, root * 0.7);
      arms.push({ path: grow(arm.path(t), clump.at, 0.5, 0.01), thick: (k) => mix(thick, 0.014, k), kind: 'twig', from: root, meets: [] });
    });
  });
  return arms;
}

/** How much of the sky the other heaps leave open above a place. */
function skyOver(lobes: readonly Lobe[], p: Vector3, own?: Lobe) {
  let open = 1;
  for (const l of lobes) {
    if (l === own) continue;
    const near = Math.hypot(p.x - l.at.x, p.z - l.at.z) / (l.wide * 1.15);
    if (near < 1) open *= 1 - 0.66 * (1 - near * near) * smooth(0.02, 0.2, l.at.y - p.y);
  }
  return open;
}

interface Spot {
  at: Vector3;
  /** Away from the heap. */
  out: Vector3;
  /** 0 in a hollow, 1 in the open. */
  open: number;
  /** 1 on the outside of the crown, where light comes through. */
  thin: number;
  size: number;
}

/** Places on the skin of the heaps, the outermost first, so they hide what lies behind them. */
function spotsOn(lobes: readonly Lobe[], random: Random, { count, clumps, cover, depth }: { count: number; clumps: number; cover: number; depth: readonly [number, number] }): Spot[] {
  const all = lobes.flatMap((lobe) => (clumps === 1 ? [{ at: lobe.at, size: lobe.wide * 0.9, flat: lobe.flat }] : lobe.clumps.slice(0, clumps)).map((c) => ({ ...c, lobe })));
  const areas = all.map((c) => c.size * c.size * 4 * Math.PI * mix(0.5, 1, c.flat));
  const whole = areas.reduce((a, b) => a + b, 0);
  const size = Math.sqrt((whole * cover) / count);
  const spots: Spot[] = [];
  let sum = 0;
  let next = 0;
  for (let i = 0; i < count; i++) {
    while (next < all.length - 1 && sum + areas[next] < ((i + 0.5) / count) * whole) sum += areas[next++];
    const c = all[next];
    const at = new Vector3();
    const out = new Vector3();
    for (let tries = 0; tries < 10; tries++) {
      // Hardly any on the underside, which is bare and dark.
      const y = mix(-0.62, 1, Math.pow(random(), 0.85));
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(1 - y * y);
      out.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const k = c.size * random.between(...depth);
      at.set(c.at.x + out.x * k, c.at.y + out.y * k * c.flat, c.at.z + out.z * k);
      if (!all.some((o) => o !== c && Math.hypot(o.at.x - at.x, (o.at.y - at.y) / o.flat, o.at.z - at.z) < o.size * 0.72)) break;
    }
    const { lobe } = c;
    const side = new Vector3((at.x - lobe.at.x) / lobe.wide, (at.y - lobe.at.y) / (lobe.wide * mix(lobe.flat, 1, 0.5)), (at.z - lobe.at.z) / lobe.wide);
    const rel = (at.y - lobe.at.y) / (lobe.wide * lobe.flat);
    const open = (0.08 + 0.92 * smooth(-0.95, 0.8, rel) * (0.55 + 0.45 * smooth(-0.5, 0.6, out.y))) * skyOver(lobes, at, lobe);
    const s = size * random.between(0.8, 1.22);
    // The crown has a round outline, and no leaf reaches past it.
    const far = Math.hypot(at.x, at.z);
    const k = Math.min(1, (1 - s * 0.42) / Math.max(far, 1e-3));
    at.x *= k;
    at.z *= k;
    spots.push({ at, out: out.multiplyScalar(0.62).add(side.multiplyScalar(0.62)).add(new Vector3(at.x, (at.y - 0.3) * 0.8, at.z).multiplyScalar(0.3)).normalize(), open, thin: smooth(0.35, 0.95, side.length()) * smooth(0.25, 0.8, Math.hypot(at.x, (at.y - 0.25) * 1.25, at.z)), size: s });
  }
  const far = (s: Spot) => Math.hypot(s.at.x, (s.at.y - 0.1) * 1.3, s.at.z);
  return spots.sort((p, q) => far(q) - far(p));
}

const up = new Vector3(0, 1, 0);

/** About how thick a stem is for the width of its crown. It's only used to work out where limbs touch. */
const SLIM = 0.085;
const lines = new WeakMap<Arm, { at: Vector3; r: number }[]>();
const lineOf = (arm: Arm) => {
  let line = lines.get(arm);
  if (!line) lines.set(arm, (line = Array.from({ length: 19 }, (_, i) => ({ at: arm.path(i / 18), r: arm.thick(i / 18) * SLIM }))));
  return line;
};
const [spot, step, foot, face] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
/**
 * Moves a corner of one arm outward where it comes close to another, by as much as a smooth union of the two would, and turns its normal halfway to the other's.
 * Both sides of a seam do this, so they meet at the same slant and there's nothing left to see. Returns how deep in the hollow it is, 0 to 1.
 */
function melt(arm: Arm, at: Vector3, off: Vector3, n: Vector3, thick: number) {
  let deepest = 0;
  for (const other of arm.meets) {
    spot.copy(at).addScaledVector(off, SLIM);
    const line = lineOf(other);
    let near = 9;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      step.copy(b.at).sub(a.at);
      const k = clamp(foot.copy(spot).sub(a.at).dot(step) / step.lengthSq());
      foot.copy(a.at).addScaledVector(step, k);
      const d = foot.distanceTo(spot) - mix(a.r, b.r, k);
      if (d < near) {
        near = d;
        face.copy(spot).sub(foot);
      }
    }
    const soft = SLIM * 0.85 * Math.min(1, thick * 1.5);
    if (near >= soft || near < -soft * 1.5) continue;
    // At the end of the trunk it has to be as round as the trunk.
    const k = (1 - Math.abs(near) / soft) * smooth(0.005, 0.07, spot.y);
    if (k <= 0) continue;
    off.addScaledVector(n, ((k * k * soft) / 4 / SLIM) * 1.15);
    n.addScaledVector(face.normalize(), k * k * (2 - k)).normalize();
    deepest = Math.max(deepest, k);
  }
  return deepest;
}

/** The corners of an arm, ring by ring. Where it leaves the wood it grows from, it's drawn out into a collar. */
function tube(out: number[], arm: Arm, [sides, lengths]: readonly [number, number], open: (p: Vector3) => number) {
  const u = new Vector3();
  const v = new Vector3();
  const d = new Vector3();
  let along = 0;
  let last: Vector3 | undefined;
  for (let r = 0; r <= lengths; r++) {
    // More rings near the start, where it changes most.
    const t = Math.pow(r / lengths, arm.from ? 1.5 : 1.15);
    const at = arm.path(t);
    d.copy(arm.path(t + 0.02)).sub(arm.path(Math.max(0, t - 0.02))).normalize();
    if (!r) u.crossVectors(Math.abs(d.y) < 0.92 ? up : new Vector3(1, 0, 0), d);
    u.addScaledVector(d, -u.dot(d)).normalize();
    v.crossVectors(d, u).normalize();
    along += last ? at.distanceTo(last) : 0;
    last = at;
    const thick = arm.thick(t);
    const collar = arm.from ? Math.exp(-t * (arm.kind === 'limb' ? 11 : 7)) : 0;
    // At its foot it's as light as the trunk that it goes on from.
    const light = arm.from ? open(at) : mix(1, open(at), smooth(0, 0.14, at.y));
    for (let c = 0; c <= sides; c++) {
      const a = (c / sides) * Math.PI * 2;
      const [x, y] = [Math.cos(a), Math.sin(a)];
      // The collar is taller than wide, and thicker underneath, where it carries the limb.
      const wide = thick * (1 + collar * 0.5);
      const high = thick * (1 + collar * (y < 0 ? 1.15 : 0.55));
      const off = new Vector3().addScaledVector(u, x * wide).addScaledVector(v, y * high);
      const n = new Vector3().addScaledVector(u, x / wide).addScaledVector(v, y / high).normalize();
      const crotch = melt(arm, at, off, n, thick);
      // place on the axis and how open; which way and how far it is to the bark, in parts of the stem; the way the bark faces, and where on the bark this is.
      out.push(at.x, at.y, at.z, light * (1 - 0.35 * crotch), off.x, off.y, off.z, thick, n.x, n.y, n.z, Math.floor(along * 200) + (c / sides) * 0.9);
    }
  }
}

/** Numbers for each corner of the wood, and for each card and spray. */
export const WOOD_TEXELS = 3;
export const CARD_TEXELS = 2;
export const SPRAY_TEXELS = 3;
export const CORE_TEXELS = 2;

export interface Moulds {
  /** One row of numbers for each sort, end to end. */
  wood: { texels: DataTexture; corners: number; index: Uint32Array };
  cards: { texels: DataTexture; count: number };
  /** The dark inside of every heap. It's solid, so all the leaves behind it cost nothing. */
  cores: { texels: DataTexture; corners: number; index: Uint32Array };
  sprays: { texels: DataTexture; count: number };
}

/** Square enough for every graphics card. */
export const TEXELS_WIDE = 1024;
export function texelsOf(list: readonly number[]) {
  const high = Math.max(1, Math.ceil(list.length / 4 / TEXELS_WIDE));
  const data = new Float32Array(TEXELS_WIDE * high * 4);
  data.set(list);
  const texture = new DataTexture(data, TEXELS_WIDE, high, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

/** All the crowns of a stock, as they're drawn at one distance. */
export function bake(stock: Stock, share: Share): Moulds {
  const wood: number[] = [];
  const cards: number[] = [];
  const sprays: number[] = [];
  const cores: number[] = [];
  const index: number[] = [];
  const grown = STOCKS[stock].map((_, which) => {
    const lobes = lobesOf(stock, which);
    return { lobes, arms: armsOf(stock, which, lobes) };
  });
  // Every sort has room for as many limbs as the one with the most, because they share one list of triangles. What it doesn't need is folded into a point.
  const kinds = (['stem', 'limb', 'branch', 'twig'] as const)
    .filter((kind) => share.wood[kind][0])
    .map((kind) => ({ kind, size: share.wood[kind], most: Math.max(...grown.map(({ arms }) => arms.filter((a) => a.kind === kind).length)) }));
  let corners = 0;
  for (const { size, most } of kinds)
    for (let i = 0; i < most; i++) {
      for (let r = 1; r <= size[1]; r++)
        for (let c = 1; c <= size[0]; c++) {
          const q = corners + r * (size[0] + 1) + c;
          index.push(q - size[0] - 2, q - 1, q - size[0] - 1, q - size[0] - 1, q - 1, q);
        }
      corners += (size[0] + 1) * (size[1] + 1);
    }
  const ball = (share.solid === 2 ? new IcosahedronGeometry(1, 0) : new OctahedronGeometry(1, 0)).getAttribute('position');
  const most = share.solid ? Math.max(...grown.map(({ lobes }) => lobes.length)) : 0;
  grown.forEach(({ lobes, arms }, which) => {
    for (let l = 0; l < most; l++)
      for (let c = 0; c < ball.count; c++) {
        const lobe = lobes[l];
        if (!lobe) {
          cores.push(0, 0, 0, 0, 0, 1, 0, 0);
          continue;
        }
        const out = new Vector3().fromBufferAttribute(ball, c);
        const size = lobe.wide * (share.solid === 2 ? 0.42 : 0.46);
        // Hardly any of it below the middle, where there are few leaves to hide it.
        const high = size * mix(lobe.flat, 1, 0.12) * (out.y < 0 ? 0.1 : 0.9);
        cores.push(lobe.at.x + out.x * size, lobe.at.y + out.y * high, lobe.at.z + out.z * size, 0.1 + 0.32 * smooth(-0.6, 1, out.y) * skyOver(lobes, lobe.at, lobe), out.x, out.y, out.z, 0);
      }
    const random = createRandom(which * 77 + 9);
    const cover = (share.sprays ? 1.6 : 1) * (STOCKS[stock][which].thick ?? 1);
    for (const { at, out, open, thin, size } of spotsOn(lobes, random, { count: share.cards, clumps: share.clumps, cover, depth: [0.5, 0.86] }))
      cards.push(at.x, at.y, at.z, size, out.x, out.y, out.z, Math.floor(clamp(open) * 255) + clamp(thin) * 0.99);
    if (share.sprays)
      for (const { at, out, open, thin } of spotsOn(lobes, random, { count: share.sprays, clumps: share.clumps, cover: 1, depth: [0.82, 1.06] })) {
        // A spray runs along the skin of the heap and a little outward.
        const axis = new Vector3(random.between(-1, 1), random.between(-0.5, 0.35), random.between(-1, 1)).normalize().addScaledVector(out, 0.75).normalize();
        sprays.push(at.x, at.y, at.z, random.between(0.8, 1.2), axis.x, axis.y, axis.z, Math.floor(clamp(open) * 255) + clamp(thin) * 0.99, out.x, out.y, out.z, random());
      }
    for (const { kind, size, most } of kinds) {
      const some = arms.filter((a) => a.kind === kind);
      for (let i = 0; i < most; i++) {
        if (some[i]) tube(wood, some[i], size, (p) => 0.3 + 0.7 * skyOver(lobes, p));
        else for (let c = (size[0] + 1) * (size[1] + 1) * WOOD_TEXELS * 4; c > 0; c--) wood.push(0);
      }
    }
  });
  return { wood: { texels: texelsOf(wood), corners, index: new Uint32Array(index) }, cards: { texels: texelsOf(cards), count: share.cards }, cores: { texels: texelsOf(cores), corners: most * ball.count, index: Uint32Array.from({ length: most * ball.count }, (_, i) => i) }, sprays: { texels: texelsOf(sprays), count: share.sprays } };
}
