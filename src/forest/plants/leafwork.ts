import { Color, Vector3 } from 'three';
import { clamp, mix, type Mould, type Random } from '../kit';

export type Own = [number, number, number, number];
type Side = -1 | 1;

/**
 * A leaf laid out by its veins. `u` counts the side veins from the foot (0) to the tip (1) and `s` runs along one of them, from the midrib (0) to
 * the edge (1). Lying flat, the tip is on +y. Both halves are the same shape with accidents of their own.
 */
export interface Veined {
  /** How far up the midrib vein u leaves it. */
  rib(u: number): number;
  /** Where it meets the edge: across, and up. */
  edge(u: number, side: Side): readonly [number, number];
  /** How much a vein sweeps towards the tip on its way, in parts of its length. */
  sweep?: number;
  /** Side veins on each half, and how many rows of corners stand between two of them. */
  veins: number;
  rows: number;
  across: readonly number[];
  /** How high the skin is over the flat leaf, in metres. */
  lift(u: number, s: number, side: Side, x: number, y: number): number;
  /** From the flat leaf to where it really is. */
  place(x: number, y: number, h: number): Vector3;
  own(u: number, s: number, side: Side, x: number, y: number): Own;
  /** Told to the shader in color.b: which leaf this is, 0 to 1. */
  tone?: number;
  /** One colour for all of it instead of those numbers, for a shader that counts the veins itself. */
  paint?: Color;
}

/**
 * Builds one. color.r counts the veins, so a whole number is a vein, color.g is s, and color.b is the tone. The directions come from the shape
 * itself, so a swelling between two veins is lit as one.
 */
export function veined(m: Mould, { rib, edge, sweep = 0.12, veins, rows, across, lift, place, own, tone = 0.5, paint: all }: Veined) {
  const flat = (u: number, s: number, side: Side): [number, number] => {
    const from = rib(u);
    const [x, y] = edge(u, side);
    // Straight across first, and then towards the tip.
    const bow = -sweep * 2 * s * (1 - s) * Math.abs(x);
    return [x * s * side, mix(from, y, s) + bow];
  };
  const at = (u: number, s: number, side: Side) => {
    const [x, y] = flat(u, s, side);
    return place(x, y, lift(u, s, side, x, y));
  };
  const e = 0.004;
  const [a, b, c, d, n, up] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const many = veins * rows;
  const paint = new Color();
  for (const side of [-1, 1] as const) {
    let before: number[] = [];
    let turned = false;
    for (let i = 0; i <= many; i++) {
      const u = i / many;
      const row = across.map((s) => {
        const p = at(u, s, side);
        const [v, t] = [clamp(u, 0.012, 0.988), clamp(s, 0.05, 1 - e)];
        a.copy(at(v, t + e, side)).sub(b.copy(at(v, t - e, side)));
        c.copy(at(v + e, t, side)).sub(d.copy(at(v - e, t, side)));
        n.crossVectors(a, c).normalize();
        const [x, y] = flat(u, s, side);
        const h = lift(u, s, side, x, y);
        up.copy(place(x, y, h + 0.01)).sub(p);
        const over = n.dot(up) < 0;
        if (over) n.negate();
        if (i === many >> 1 && s === across[across.length >> 1]) turned = over;
        return m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], all ?? paint.setRGB(u * veins, s, tone), own(u, s, side, x, y));
      });
      pending.push([before, row]);
      before = row;
    }
    for (const [low, high] of pending.splice(0))
      for (let k = 1; k < low.length; k++) {
        if (turned) m.face(low[k - 1], high[k - 1], high[k], low[k]);
        else m.face(low[k - 1], low[k], high[k], high[k - 1]);
      }
  }
}
const pending: [number[], number[]][] = [];

/** How much the skin swells between two veins: 0 on them and 1 half way. */
export const swell = (cells: number) => {
  const f = cells - Math.floor(cells);
  return Math.sqrt(Math.max(0, 4 * f * (1 - f)));
};

/** The plane of a leaf that heads along `along` with its face to `face`. Its tip hangs, and it rolls up a little as it ages. */
export function plane(from: Vector3, along: Vector3, face: Vector3, { long, droop = 0.2, curl = 0 }: { long: number; droop?: number; curl?: number }) {
  const y = along.clone().normalize();
  const x = new Vector3().crossVectors(y, face).normalize();
  const z = new Vector3().crossVectors(x, y);
  const steps = 20;
  // The midrib is walked in small steps, so that a leaf that hangs doesn't get longer.
  const spine = [from.clone()];
  const ups = [z.clone()];
  for (let i = 0; i < steps; i++) {
    const lean = droop * 1.9 * Math.pow((i + 0.5) / steps, 1.25);
    spine.push(spine[i].clone().addScaledVector(y, (Math.cos(lean) * long) / steps).addScaledVector(z, (-Math.sin(lean) * long) / steps));
    ups.push(z.clone().multiplyScalar(Math.cos(lean)).addScaledVector(y, Math.sin(lean)));
  }
  return (across: number, up: number, high: number) => {
    const k = clamp(up / long) * steps;
    const i = Math.min(steps - 1, Math.floor(k));
    const p = spine[i].clone().lerp(spine[i + 1], k - i);
    const n = ups[i].clone().lerp(ups[i + 1], k - i);
    if (up < 0) p.addScaledVector(y, up);
    const roll = curl ? (across / long) * curl * 6 : 0;
    const wide = roll ? (Math.sin(roll) / roll) * across : across;
    return p.addScaledVector(x, wide).addScaledVector(n, high + (roll ? ((1 - Math.cos(roll)) / Math.abs(roll)) * Math.abs(across) : 0));
  };
}

/** The edge of an oval leaf with a narrow tip for the rain to run off: `wide` is half its width, and `full` is where it's widest. */
export function oval({ long, wide, full = 0.42, tip = 0.16, foot = 0.5 }: { long: number; wide: number; full?: number; tip?: number; foot?: number }) {
  /** Half the width at y = t * long. */
  const half = (t: number) => {
    if (t <= 0 || t >= 1) return 0;
    const body = t < full ? Math.pow(Math.sin((Math.PI / 2) * (t / full)), foot * 1.5) : Math.pow(Math.cos((Math.PI / 2) * clamp((t - full) / (1 - tip * 0.55 - full))), 0.8);
    return wide * Math.max(body, t > full ? 0.16 * Math.pow((1 - t) / tip, 0.9) * (t > 1 - tip ? 1 : 0) : 0);
  };
  return {
    half,
    rib: (u: number) => long * (u < 1 ? 0.96 * u * (0.86 + 0.14 * u) : 1),
    edge: (u: number): readonly [number, number] => {
      const t = clamp(mix(0.0, 1, Math.pow(u, 0.86)));
      return [half(t), t * long];
    },
  };
}

/** A smooth line through points, for an edge that's drawn by hand. */
export function traced(points: readonly (readonly [number, number])[]) {
  const pick = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  return (u: number): [number, number] => {
    const k = clamp(u) * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(k));
    const t = k - i;
    const [p, q, r, s] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
    const go = (c: 0 | 1) => 0.5 * (2 * q[c] + (r[c] - p[c]) * t + (2 * p[c] - 5 * q[c] + 4 * r[c] - s[c]) * t * t + (3 * q[c] - p[c] - 3 * r[c] + s[c]) * t * t * t);
    return [Math.max(0, go(0)), go(1)];
  };
}

/** A heart: the veins fan out from the stalk, and the two lobes at its foot reach `back` behind it. Everything but `long` is in parts of it. */
export function heart({ long, wide, back = 0.24 }: { long: number; wide: number; back?: number }) {
  const line = traced([[0.012, -0.03], [0.3 * wide, -0.8 * back], [0.66 * wide, -back], [0.95 * wide, -0.3 * back], [wide, 0.17], [0.88 * wide, 0.4], [0.58 * wide, 0.64], [0.2 * wide, 0.85], [0, 1]]);
  return {
    rib: (u: number) => long * 0.97 * Math.pow(clamp((u - 0.3) / 0.7), 1.15),
    edge: (u: number): readonly [number, number] => {
      const [x, y] = line(u);
      return [x * long, y * long];
    },
  };
}

/** Bites an insect took out of a margin, by turning its edge in: 0 for none. `at` is where, on u. */
export function bites(random: Random, many: number) {
  const all = Array.from({ length: many }, () => ({ at: random.between(0.15, 0.9), wide: random.between(0.02, 0.05), deep: random.between(0.1, 0.3), side: random() < 0.5 ? -1 : 1 }));
  return (u: number, side: Side) => {
    let in_ = 0;
    for (const b of all) if (b.side === side) in_ = Math.max(in_, b.deep * Math.sqrt(Math.max(0, 1 - ((u - b.at) / b.wide) ** 2)));
    return 1 - in_;
  };
}

/** GLSL for a leaf made by veined(): sets `vein`, and paints the veins and the skin between them. `thick` is how broad a side vein is, in parts of the gap. */
export const VEINED = (thick = 0.16, { fine = 5, rib = 0.05 }: { fine?: number; rib?: number } = {}) => /* glsl */ `
  float cells = vColor.x, out_ = vColor.y, soft = clamp(fwidth(cells) * 1.2, 0.0, 1.0);
  float side_ = ruled(cells, ${thick.toFixed(3)} * (1.0 - 0.6 * out_), soft) * smoothstep(1.02, 0.82, out_);
  float mid_ = smoothstep(${rib.toFixed(3)} + clamp(fwidth(out_), 0.0, 0.4), ${(rib * 0.35).toFixed(3)}, out_) * smoothstep(1.0, 0.8, vA.x);
  // Between the side veins run finer ones, like rungs.
  float net_ = ruled(out_ * 13.0 + 0.5 * sin(cells * 6.283), 0.2, clamp(fwidth(out_ * 13.0) * 1.6, 0.0, 1.0)) * 0.5 + ruled(cells * ${fine.toFixed(1)} + 0.3 * noise(vLocal.xy * 40.0), 0.24, clamp(fwidth(cells * ${fine.toFixed(1)}) * 1.6, 0.0, 1.0)) * 0.5;
  vein = clamp(mid_ + side_ * 0.8 + net_ * 0.16, 0.0, 1.0);
`;

/** Dry and eaten away at the tip and along the edge. */
export const WORN = /* glsl */ `
  float dry_ = smoothstep(0.93, 1.05, max(out_ * 0.93, vA.x) + 0.16 * (noise(vLocal.xy * 30.0 + vVary.z * 20.0) - 0.45) + 0.1 * smoothstep(0.6, 1.0, vVary.w));
  base = mix(base, vec3(0.56, 0.41, 0.25) * (0.5 + 0.5 * shade), dry_ * 0.85);
  through = mix(through, vec3(0.66, 0.42, 0.17), dry_ * 0.8);
`;

/** A path through points, for a stalk. */
export const between = (...points: Vector3[]) => (t: number) => {
  // de Casteljau: one smooth curve that starts at the first and ends at the last.
  let row = points;
  while (row.length > 1) row = row.slice(1).map((p, i) => row[i].clone().lerp(p, t));
  return row[0].clone();
};
