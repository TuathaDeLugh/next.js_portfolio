import { Color, Euler, Quaternion } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, createRandom, mix, type Random, smooth } from '../kit';
import { createBow, move, settle, stalk, type V3 } from './fern';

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

/** One leaf of Monstera deliciosa with its stalk, for a climber on a trunk. */
export const MONSTERA: Kind = {
  geometry(detail) {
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
  float vein = smoothstep(1.0, 0.3, side / mix(0.0052, 0.0016, vColor.y)) * (1.0 - step(0.999, vA.x));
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
  // The skin shines like wax: the sky lies on it in one soft patch.
  vec3 look = normalize(uEye - vWorld);
  vec3 bounce = reflect(-look, n);
  float gloss = smoothstep(0.35, 0.95, dot(bounce, normalize(vec3(uSun.x * 0.6, 0.85, uSun.z * 0.6)))) * (gl_FrontFacing ? 0.34 : 0.05);
  base = mix(base, vec3(0.72, 0.83, 0.74), gloss * (1.0 - 0.6 * stem));`,
};

export interface Climb {
  /** The foot of the climber: the middle of the trunk or the stem that it holds on to. */
  at: readonly [number, number, number];
  /** Which way most of its leaves look, in radians round the trunk: 0 is towards +z, a quarter turn is towards +x. */
  turn: number;
  /** How far up it goes, in metres. */
  high: number;
  count: number;
  /** How thick the trunk is that it climbs. */
  radius?: number;
  /** The size of its largest leaves. */
  size?: number;
  /** How far round the trunk the leaves go: 1 is all the way round, 0.5 is the half that looks along `turn`. */
  around?: number;
}

/** The leaves of a Monstera that climbs a trunk. They look outwards and up to the light, large in the middle and small where it's young. */
export function climber(random: Random, { at, turn, high, count, radius = 0.05, size = 1, around = 0.6 }: Climb): Planting[] {
  // The stem winds a little on its way up, and the leaves leave it by turns to the left and to the right.
  const [wind, start] = [random.between(0.6, 1.3) * (random() < 0.5 ? -1 : 1), random() * 6.28];
  return Array.from({ length: count }, (_, i) => {
    const up = clamp((i + random.between(-0.1, 1.1)) / count);
    const hand = i % 2 ? 1 : -1;
    const stem = Math.sin(start + up * high * wind) * 0.3;
    const yaw = turn + (stem + hand * Math.pow(random(), 1.15)) * Math.PI * around;
    const grown = mix(0.5, 1, smooth(0, 0.3, up)) * mix(1, 0.52, smooth(0.78, 1, up)) * random.between(0.74, 1.12);
    // The blades turn back towards the light more than their stalks do.
    const face = yaw + clamp(turn - yaw, -1, 1) * 0.3 * random() + (random() - 0.5) * 0.5;
    const foot: V3 = [Math.sin(yaw) * radius * 0.94, up * high, Math.cos(yaw) * radius * 0.94];
    return {
      at: [at[0] + foot[0], at[1] + foot[1], at[2] + foot[2]] as const,
      turn: new Quaternion().setFromEuler(new Euler(random.between(-0.12, 0.42), face, (random() - 0.5) * 0.7, 'YXZ')),
      size: size * grown,
      hue: clamp(mix(-0.45, 0.25, up) + (random() - 0.5) * 0.5 + (up > 0.88 ? 0.45 : 0), -1, 1),
      value: clamp(mix(0.86, 1.08, up) + (random() - 0.5) * 0.2, 0.7, 1.3),
    };
  });
}
