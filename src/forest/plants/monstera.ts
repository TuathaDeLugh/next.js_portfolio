import { Color, Euler, Quaternion, Vector3 } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, createRandom, mix, type Random, smooth } from '../kit';
import { createBow, move, settle, stalk } from './fern';
import type { Stem } from './wood';

type Flat = [across: number, along: number];

/** The blade lying flat, in metres, its stalk joined at (0, 0) and its tip on +. Half of it: the other half is the same with its own accidents. */
const TIP = 0.6;
const WIDE = 0.3;
/** Where the lines between the lobes leave the midrib, and where they meet the edge. The first is the notch of the heart, the last is the midrib itself. */
const FROM = [0, 0.008, 0.04, 0.1, 0.172, 0.25, 0.328, 0.405];
const TO: Flat[] = [[0.022, -0.118], [0.238, -0.108], [0.3, 0.02], [0.31, 0.15], [0.284, 0.274], [0.222, 0.378], [0.132, 0.458], [0, TIP]];
/** How far the end of each lobe swells past the line between its corners. */
const SWELL = [0.062, 0.024, 0.014, 0.014, 0.014, 0.014, 0.014];
const LOBES = SWELL.length;

/** A line from the midrib to the edge. It leaves squarely and then sweeps towards the tip. */
const line = (j: number, s: number): Flat => {
  const [x, y] = TO[j];
  const bend = j === 0 ? -0.035 : j === LOBES ? 0 : -0.05;
  const bow = 2 * s * (1 - s) * bend;
  return [x * s + (j === 0 ? 0.03 * s * (1 - s) : 0), mix(FROM[j], y, s) + bow];
};

/** The stalk, then the blade. Together they're one curve that rises, turns over and hangs. */
const STALK = createBow([0, 0, 0], 0.42, (t) => 0.1 + 0.95 * Math.pow(t, 1.8));
const BLADE = createBow(STALK.at(1), TIP, (t) => 2.46 + 0.56 * t);

/** The same leaf for a good graphics card: round shoulders, slits that open slowly, oval windows beside the midrib, and a skin that stands up between the veins. */
function fineMonstera() {
  const m = createMould();
  stalk(m, STALK, {
    rings: 16,
    sides: 8,
    // A sheath wraps the climbing stem at its foot, and a knee carries the blade.
    thick: (t) => mix(0.0125, 0.0068, smooth(0, 0.75, t)) + 0.005 * smooth(0.22, 0, t) + 0.0035 * smooth(0.84, 0.95, t),
    own: (t) => [t, 0, 0.2 * t * t, 0.25 + 0.4 * t],
  });
  const rib = (y: number) => mix(0.0075, 0.0016, clamp(y / TIP));
  for (const side of [-1, 1]) {
    const random = createRandom(side > 0 ? 12 : 29);
    const cuts = FROM.map((_, j) => {
      const solid = j === 0 || j === LOBES;
      const slit = [0, 0.52, 0.42, 0.35, 0.33, 0.37, 0.48, 0][j] + random.between(-0.06, 0.07);
      return { slit, gap: solid ? 0 : random.between(0.005, 0.0095), hole: !solid && j > 1 && random() < 0.8 ? random.between(0.0075, 0.0125) : 0, from: random.between(0.085, 0.12), to: Math.max(0.2, slit - random.between(0.08, 0.12)) };
    });
    /** How far the blade keeps from a line between two lobes, at s. */
    const away = (j: number, s: number) => {
      const { slit, gap, hole, from, to } = cuts[j];
      const window = hole * Math.sqrt(Math.max(0, 1 - ((2 * s - from - to) / (to - from)) ** 2));
      return window + (s > slit ? gap * (Math.sqrt(Math.min(1, (s - slit) / 0.05)) * 0.75 + 0.9 * ((s - slit) / (1 - slit)) ** 2) : 0);
    };
    const edgeAt = (j: number, s: number, way: number): Flat => {
      const [p, q, b] = [line(j, s), line(j, Math.min(1, s + 0.02)), line(j, s - 0.02)];
      const long = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1;
      const g = away(j, s) * way;
      return [p[0] - ((q[1] - b[1]) / long) * g, p[1] + ((q[0] - b[0]) / long) * g];
    };
    for (let i = 0; i < LOBES; i++) {
      const [sag, twist, turn] = [random.between(-0.085, 0.02), random.between(-0.03, 0.03), random.between(0, 6)];
      const stops = new Set([0, 0.035, 0.075]);
      for (const j of [i, i + 1]) {
        const { slit, from, to, hole } = cuts[j];
        if (hole) for (const k of [0, 0.08, 0.3, 0.7, 0.92, 1]) stops.add(mix(from, to, k));
        if (slit) for (const k of [0, 0.012, 0.045, 0.12]) stops.add(Math.min(0.9, slit + k));
      }
      for (const s of [0.5, 0.62, 0.74, 0.85, 0.94, 1]) stops.add(s);
      const rows = [...stops].sort((a, b) => a - b).filter((s, k, all) => !k || s - all[k - 1] > 0.011);
      const columns = [-1, -0.55, 0, 0.55, 1];
      let before: number[] = [];
      for (const s of rows) {
        const [a, b] = [edgeAt(i, s, 1), edgeAt(i + 1, s, -1)];
        const half = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2;
        const out: Flat = half > 1e-5 ? [(b[1] - a[1]) / (half * 2), -(b[0] - a[0]) / (half * 2)] : [0, 0];
        const row = columns.map((c) => {
          // The end of a lobe is round, and its corner leans towards the tip.
          const round = smooth(0.74, 1, s) * (SWELL[i] * (1 - c * c) - 0.022 * Math.pow(Math.abs(c), 3) * (c < 0 && i ? 1 : 0.35));
          const narrow = 1 - 0.14 * smooth(0.9, 1, s) * (i < LOBES - 1 ? 1 : 0);
          const at = (c * narrow + 1) / 2;
          const x = mix(a[0], b[0], at) + out[0] * round;
          const y = mix(a[1], b[1], at) + out[1] * round;
          const t = y / TIP;
          const k = Math.abs(x) / WIDE;
          const N = BLADE.up(t);
          const solid = smooth(0.5, 0.3, s);
          const quilt = (1 - c * c) * 0.008 * smooth(0, 0.15, s) * smooth(1.05, 0.7, s) - Math.exp(-c * c * 30) * 0.0045 * smooth(0.02, 0.1, s);
          const high = 0.2 * x - 0.95 * x * x + (sag * s * s + quilt + c * twist * s * s * (1 - solid) + 0.006 * s * s * Math.sin(c * 2.4 + turn)) * smooth(0, 0.05, x) + (y < 0 ? 0.35 * y : 0);
          const p = move(BLADE.at(t), [[1, 0, 0], side * x * (1 - 0.06 * k * k)], [N, high]);
          const shade = clamp(0.5 + 0.4 * smooth(0, 0.5, k) + 0.14 * t - 0.2 * smooth(0.06, 0, x));
          return m.corner(p, N, new Color().setRGB(c * half, s, 0), [t, side * k, clamp(0.2 + 0.16 * k + 0.34 * Math.max(0, t)), shade]);
        });
        if (before.length) for (let c = 1; c < row.length; c++) m.face(before[c - 1], before[c], row[c], row[c - 1]);
        before = row;
      }
    }
  }
  // The midrib is a round cord under the blade.
  const first = m.corners;
  const cord = new Color().setRGB(0, 0, 0.3);
  for (let i = 0; i <= 14; i++) {
    const y = (i / 14) * TIP * 0.985;
    for (let s = 0; s < 5; s++) {
      const a = Math.PI * (s / 4);
      const n = move([0, 0, 0], [[1, 0, 0], Math.cos(a)], [BLADE.up(y / TIP), -Math.sin(a)]);
      m.corner(move(BLADE.at(y / TIP), [n, rib(y)]), n, cord, [y / TIP, 0, clamp(0.2 + (0.34 * y) / TIP), 0.5]);
      if (i && s) {
        const q = first + i * 5 + s;
        m.face(q - 6, q - 5, q, q - 1);
      }
    }
  }
  return settle(m, 0.15);
}

/** One leaf of Monstera deliciosa with its stalk, for a climber on a trunk. */
export const MONSTERA: Kind = {
  geometry(level) {
    if (!level) return fineMonstera();
    const detail = (level - 1) as 0 | 1 | 2;
    const m = createMould();
    stalk(m, STALK, {
      rings: [6, 4, 2][detail],
      sides: [5, 3, 3][detail],
      thick: (t) => mix(0.0125, 0.0068, smooth(0, 0.75, t)) + 0.002 * smooth(0.86, 1, t),
      own: (t) => [t, 0, 0.2 * t * t, 0.25 + 0.4 * t],
    });
    for (const side of [-1, 1]) {
      const random = createRandom(side > 0 ? 12 : 29);
      // Every line has its own slit and, here and there, a hole before it.
      const lines = FROM.map((_, j) => {
        const solid = j === 0 || j === LOBES;
        const slit = [0, 0.5, 0.42, 0.36, 0.34, 0.37, 0.46, 0][j] + random.between(-0.045, 0.06);
        const hole = !solid && j > 1 && random() < 0.74 ? random.between(0.0075, 0.0115) : 0;
        const start = random.between(0.1, 0.13);
        const gap = solid ? 0 : random.between(0.0035, 0.0075);
        const end = slit - 0.1;
        return detail === 0
          ? { s: [0, start, mix(start, end, 0.28), mix(start, end, 0.72), end, slit, slit + 0.055, 0.86, 1], gap: [0, 0, hole, hole * 0.9, 0, 0, gap * 0.9, gap, gap * 1.5] }
          : detail === 1
            ? { s: [0, slit, 0.84, 1], gap: [0, 0, gap * 1.2, gap * 1.6] }
            : { s: [0, 1], gap: [0, gap * 2.6] };
      });
      const sag = Array.from({ length: LOBES }, () => random.between(-0.055, 0.012));
      const edgeAt = (j: number, r: number, way: number): Flat => {
        const { s, gap } = lines[j];
        const [p, q] = [line(j, s[r]), line(j, Math.min(1, s[r] + 0.02))];
        const b = line(j, s[r] - 0.02);
        const long = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1;
        return [p[0] - ((q[1] - b[1]) / long) * gap[r] * way, p[1] + ((q[0] - b[0]) / long) * gap[r] * way];
      };
      for (let i = 0; i < LOBES; i++) {
        const rows = lines[i].s.length;
        /** One corner. c is -1 and 1 on the edges of the lobe and 0 on its vein. */
        const corner = ([x, y]: Flat, s: number, c: number, half: number) => {
          const t = y / TIP;
          const k = Math.abs(x) / WIDE;
          const N = BLADE.up(t);
          const solid = smooth(0.5, 0.3, s);
          const high =
            // The halves rise from the midrib and fall again to the edge; the lobes hang each their own way; the skin swells between the veins.
            0.2 * x - 0.95 * x * x + (sag[i] * s * s + c * c * (0.011 * solid * smooth(0, 0.12, s) - 0.01 * (1 - solid))) * smooth(0, 0.05, x) + (y < 0 ? 0.35 * y : 0);
          const p = move(BLADE.at(t), [[1, 0, 0], side * x * (1 - 0.06 * k * k)], [N, high]);
          const shade = clamp(0.55 + 0.38 * smooth(0, 0.5, k) + 0.12 * t - 0.16 * smooth(0.05, 0, x) - 0.1 * solid * (1 - c * c));
          return m.corner(p, N, new Color().setRGB(c * half, s, 0), [t, side * k, clamp(0.2 + 0.16 * k + 0.34 * Math.max(0, t)), shade]);
        };
        let before: number[] = [];
        for (let r = 0; r < rows; r++) {
          let [a, b] = [edgeAt(i, r, 1), edgeAt(i + 1, r, -1)];
          const s = (lines[i].s[r] + lines[i + 1].s[r]) / 2;
          const last = r === rows - 1;
          const mid: Flat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const half = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2;
          if (last) {
            // The end of a lobe is blunt, with round shoulders and its corner towards the tip of the leaf.
            const out: Flat = [(b[1] - a[1]) / (half * 2), -(b[0] - a[0]) / (half * 2)];
            mid[0] += out[0] * SWELL[i];
            mid[1] += out[1] * SWELL[i];
            if (detail < 2) {
              if (i > 0) a = [mix(a[0], mid[0], 0.3), mix(a[1], mid[1], 0.3)];
              if (i < LOBES - 1) b = [mix(b[0], mid[0], 0.05), mix(b[1], mid[1], 0.05)];
            }
          }
          // The vein of the last lobe is the midrib, which is already painted.
          const row = detail === 0 || (detail === 1 && r === 2) || (last && (detail === 1 || i === 0)) ? [corner(a, s, -1, half), corner(mid, s, 0, half), corner(b, s, 1, half)] : [corner(a, s, -1, half), corner(b, s, 1, half)];
          if (r) {
            if (before.length === row.length) for (let c = 1; c < row.length; c++) m.face(before[c - 1], before[c], row[c], row[c - 1]);
            else if (row.length === 3) {
              m.face(before[0], row[1], row[0]);
              m.face(before[0], before[1], row[1]);
              m.face(before[1], row[2], row[1]);
            }
          }
          before = row;
        }
      }
    }
    return settle(m, 0.25);
  },
  colours: { lit: '#3f8049', shade: '#173f39', through: '#a8c944' },
  paint: /* glsl */ `
  float stem = step(0.5, vColor.z);
  float off = abs(vA.y) * ${WIDE.toFixed(2)};
  float rib = smoothstep(1.0, 0.45, off / mix(0.0085, 0.002, clamp(vA.x, 0.0, 1.0)));
  float side = abs(vColor.x);
  vein = smoothstep(1.0, 0.3, side / mix(0.0052, 0.0016, vColor.y)) * (1.0 - step(0.999, vA.x));
  float quilt = smoothstep(0.0, 0.032, side);
  // Thin veins run beside the large ones, only just there.
  float fine = smoothstep(0.55, 0.95, abs(fract(side * 130.0 + 0.3 * noise(vLocal.xy * 30.0)) - 0.5) * 2.0) * quilt;
  base *= 0.82 + 0.3 * quilt + 0.1 * (noise(vLocal.xy * 14.0) - 0.5) - 0.05 * fine;
  through *= 0.86 + 0.2 * quilt - 0.12 * fine;
  if (!gl_FrontFacing) base = mix(base, vec3(0.42, 0.55, 0.4), 0.4);
  vec3 pale = gl_FrontFacing ? vec3(0.62, 0.74, 0.46) : vec3(0.66, 0.75, 0.5);
  float line = clamp(rib * 0.8 + vein * 0.42, 0.0, 0.85) * (1.0 - stem);
  base = mix(base, pale, line);
  through = mix(through, through * vec3(1.15, 1.12, 1.0) + 0.05, line);
  base = mix(base, mix(vec3(0.3, 0.38, 0.2), vec3(0.45, 0.6, 0.32), vA.x), stem);
  leafy *= 1.0 - stem;
  vein = max(line, fine * 0.25) * (1.0 - stem);
  // The skin shines like wax.
  wax = 1.0 - 0.6 * stem;
  #ifdef RICH
    // Old edges are dry, and a hole that's been there for long has a pale rim.
    float worn = smoothstep(0.98, 1.1, vColor.y + 0.2 * (noise(vLocal.xy * 24.0 + vVary.z * 9.0) - 0.4) + 0.14 * smoothstep(0.55, 1.0, vVary.w)) * (1.0 - stem);
    base = mix(base, vec3(0.55, 0.42, 0.24) * (0.5 + 0.5 * shade), worn * 0.8);
    through = mix(through, vec3(0.7, 0.46, 0.18), worn * 0.7);
  #endif`,
};

export interface Climb {
  /** The middle of the trunk or stem it holds on to, at a height, and how thick that is there. */
  trunk(y: number): { at: Vector3; radius: number };
  /** Where it starts, and how far up it goes, in metres. */
  from: number;
  high: number;
  /** Which way most of its leaves look, in radians round the trunk: 0 is towards +z, a quarter turn is towards +x. */
  turn: number;
  count: number;
  /** The size of its largest leaves. */
  size?: number;
  /** How far round the trunk the leaves go: 1 is all the way round, 0.5 is the half that looks along `turn`. */
  around?: number;
  /** All its roots, and not just its stem. */
  rich?: boolean;
}

/**
 * A Monstera that climbs a trunk. Its stems creep up the bark and hold on with roots that reach round the trunk, and every leaf grows from a stem.
 * They look outwards and up to the light, large in the middle and small where it's young.
 */
export function climber(random: Random, { trunk, from, high, turn, count, size = 1, around = 0.6, rich = false }: Climb): { leaves: Planting[]; stems: Stem[] } {
  const many = Math.max(1, Math.round(count / 11));
  const stems: Stem[] = [];
  const ways = Array.from({ length: many }, (_, i) => {
    const middle = turn + (many > 1 ? i / (many - 1) - 0.5 : random.between(-0.1, 0.1)) * Math.PI * around * 0.9;
    const [wind, start] = [random.between(0.35, 0.7) * (random() < 0.5 ? -1 : 1), random() * 6.28];
    return (y: number) => middle + 0.42 * Math.sin(start + y * wind) + 0.1 * Math.sin(start * 2 + y * 2.3);
  });
  /** A place on the bark, and a little off it. */
  const on = (y: number, yaw: number, off = 0) => {
    const { at, radius } = trunk(y);
    return new Vector3(at.x + Math.sin(yaw) * (radius + off), y, at.z + Math.cos(yaw) * (radius + off));
  };
  const thick = 0.017 * size;
  ways.forEach((way, i) => {
    const [low, top] = [from + random.between(-0.2, 0.25) * high * 0.5 * (i % 2), from + high * random.between(0.9, 1.04)];
    const step = rich ? 0.34 : 1;
  const line = (a: number, b: number) => {
    const n = Math.max(2, Math.round((b - a) / step));
    return Array.from({ length: n + 1 }, (_, k) => mix(a, b, k / n)).map((y) => on(y, way(y), thick * 0.55));
  };
    stems.push({ path: line(Math.max(0, low), top), from: thick, to: thick * 0.5, sort: 'vine', pieces: rich ? 2 : 1, sides: rich ? 7 : 3 });
    // Below its first leaf it runs on down as a root, thinner and thinner, so there's no end to be seen.
    if (low > 0.5) stems.push({ path: line(Math.max(0, low - 1.8), low).reverse(), from: thick, to: thick * 0.12, sort: 'vine', pieces: 1, sides: rich ? 6 : 3 });
    for (let y = low + 0.2; y < top; y += random.between(0.25, 0.6) * (rich ? 1 : 3.2)) {
      const { radius } = trunk(y);
      const hand = random() < 0.5 ? -1 : 1;
      const reach = Math.min(2.2, random.between(0.18, 0.5) / radius);
      const drop = random.between(0.02, 0.28);
      stems.push({ path: [0, 0.35, 0.7, 1].map((k) => on(Math.max(0, y - drop * k * k + 0.02 * Math.sin(k * 9 + y)), way(y) + hand * reach * k, thick * 0.3 * (1 - k))), from: thick * 0.42, to: thick * 0.1, sort: 'root', pieces: rich ? 2 : 1, sides: rich ? 5 : 3 });
      // Some let go of the bark and feel their way down to the ground.
      if (rich && random() < 0.16) {
        const long = Math.min(y, random.between(0.7, 2.6));
        const yaw = way(y) + hand * 0.25;
        stems.push({ path: [0, 0.12, 0.45, 1].map((k) => on(y - long * k, yaw, 0.01 + 0.07 * Math.sqrt(k))), from: thick * 0.4, to: thick * 0.16, sort: 'root', pieces: 3, sides: 4, flex: 0.25 });
      }
    }
  });
  const leaves = Array.from({ length: count }, (_, i): Planting => {
    const up = clamp((i + random.between(-0.1, 1.1)) / count);
    const hand = Math.floor(i / many) % 2 ? 1 : -1;
    const y = from + up * high * 0.97;
    const yaw = ways[i % many](y);
    const grown = mix(0.5, 1, smooth(0, 0.3, up)) * mix(1, 0.5, smooth(0.78, 1, up)) * random.between(0.74, 1.12);
    const foot = on(y, yaw, thick * 0.4);
    return {
      at: [foot.x, foot.y, foot.z],
      // The stalk leaves the stem sideways, and the blade turns back to the light.
      turn: new Quaternion().setFromEuler(new Euler(random.between(0, 0.5), yaw + hand * random.between(0.15, 1.15), -hand * random.between(0.05, 0.5), 'YXZ')),
      size: size * grown,
      hue: clamp(mix(-0.45, 0.25, up) + (random() - 0.5) * 0.5 + (up > 0.88 ? 0.45 : 0), -1, 1),
      value: clamp(mix(0.86, 1.08, up) + (random() - 0.5) * 0.2, 0.7, 1.3),
      age: clamp(1 - up + random.between(-0.15, 0.15)),
    };
  });
  return { leaves, stems };
}
