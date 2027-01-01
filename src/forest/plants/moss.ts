import { Color, Vector3 } from 'three';
import type { Kind } from '../foliage';
import { clamp, createMould, createRandom, mix, smooth } from '../kit';
import { sheet, stem } from './fig';

/**
 * A patch of selaginella, half a metre across, which is older than the ferns: flat lacy sprays of tiny scales that lie over each other. In deep
 * shade they shine blue. It lies on y = 0. a.x runs out along a spray and color.r across a scale.
 */
export const SELAGINELLA: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(44);
    const sprays = [14, 13, 10, 7][level];
    for (let i = 0; i < sprays; i++) {
      const yaw = i * 2.39996 + random.between(-0.3, 0.3);
      const k = Math.sqrt((i + 0.4) / sprays);
      const foot = new Vector3(Math.sin(yaw) * 0.16 * k, 0, Math.cos(yaw) * 0.16 * k);
      const long = random.between(0.15, 0.24);
      const [rise, turn] = [mix(0.62, 0.2, k) + random.between(-0.1, 0.1), yaw + random.between(-0.5, 0.5)];
      const out = new Vector3(Math.sin(turn), 0, Math.cos(turn));
      const side = new Vector3(out.z, 0, -out.x);
      const path = (t: number) => foot.clone().addScaledVector(out, long * t * mix(Math.cos(rise), 1, t * 0.5)).add(new Vector3(0, long * (Math.sin(rise) * t - 0.3 * t * t) + 0.016, 0));
      const tone = random();
      if (level < 2) stem(m, path, () => 0.0014, [6, 2][level], 3, (t) => [0, 0, 0.3 * t, 0.3], () => new Color(0, 0, tone));
      // Side branches in one plane, each a comb of scales.
      const combs = [8, 6, 4, 1][level];
      for (let j = 0; j < combs; j++)
        for (const way of [-1, 1]) {
          const t = (j + 0.6 + way * 0.14) / (combs + 0.3);
          const from = path(t);
          const wide = long * 0.52 * Math.sin(Math.PI * clamp(0.18 + t * 0.8)) * random.between(0.85, 1.1) * (level > 2 ? 1.4 : 1);
          const go = side.clone().multiplyScalar(way * 0.8).addScaledVector(out, 0.62).add(new Vector3(0, 0.12 - 0.3 * t, 0)).normalize();
          const over = new Vector3().crossVectors(go, new Vector3(0, 1, 0)).normalize();
          const broad = long * [0.045, 0.05, 0.085, 0.3][level];
          const at = (u: number, s: number) => from.clone().addScaledVector(go, wide * u).addScaledVector(over, s * broad * (1 - 0.5 * u)).add(new Vector3(0, -wide * 0.18 * u * u - Math.abs(s) * 0.002, 0));
          const own = (u: number, s: number): [number, number, number, number] => [clamp(0.15 + 0.5 * t + 0.35 * u), s, 0.35 * t + 0.15 * u, clamp(0.35 + 0.35 * u + 0.25 * t)];
          if (level) sheet(m, level > 1 ? [0, 1] : [0, 0.5, 1], [-1, 1], at, own, (u, s) => new Color(Math.abs(s), u * 6, 0.5 + 0.5 * tone));
          else {
            const teeth = 4;
            for (let q = 0; q < teeth; q++)
              for (const s of [-1, 1]) {
                const u = (q + (s > 0 ? 0.5 : 0)) / teeth;
                const corner = (a: number, b: number, c: number) => {
                  const p = at(a, b);
                  return m.corner([p.x, p.y, p.z], [over.x * b * 0.3, 1, over.z * b * 0.3], new Color(c, q, 0.5 + 0.5 * tone), own(a, b));
                };
                const [a, b, c, d] = [corner(u, 0, 0), corner(u + 0.25, 0, 0), corner(u + 0.34, s * 1.2, 1), corner(u + 0.1, s * 0.85, 0.8)];
                if (s * way > 0) m.face(a, b, c, d);
                else m.face(a, d, c, b);
              }
          }
        }
    }
    return m.build();
  },
  colours: { lit: '#6ba25c', shade: '#2c6a62', through: '#b2d65a' },
  leafy: 0.8,
  paint: /* glsl */ `
  float scale = step(0.4, vColor.b);
  float cells = vColor.g, comb = abs(fract(cells) - 0.5) * 2.0;
  base *= 0.8 + 0.3 * vColor.r + 0.1 * comb * (1.0 - clamp(fwidth(cells), 0.0, 1.0));
  // The blue isn't a colour of the leaf. It's the light, and it goes when the leaf turns.
  float turned_ = 1.0 - abs(dot(normalize(vWorld - uEye), n));
  base = mix(base, vec3(0.3, 0.58, 0.66) * (0.5 + 0.5 * shade), 0.5 * smoothstep(0.3, 0.8, turned_) * (1.0 - 0.6 * vA.x) * scale);
  base = mix(base, vec3(0.72, 0.8, 0.42), smoothstep(0.75, 1.0, vA.x) * 0.5);
  base = mix(vec3(0.5, 0.42, 0.28) * (0.5 + 0.5 * shade), base, scale);
  leafy *= scale; wax = 0.3 * scale; vein = (1.0 - vColor.r) * 0.4;`,
};

/** A cushion of moss, 0.3 m across, on y = 0: a dome of hundreds of small green stars, with a few brown spore cases on wires above them. */
export const MOSS: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(71);
    const high = (r: number, a: number) => 0.055 * Math.sqrt(Math.max(0, 1 - r * r)) * (1 + 0.2 * Math.sin(a * 3 + 1)) + 0.012 * Math.sin(r * 9 + a * 2) * (1 - r) - 0.006;
    const at = (r: number, a: number) => new Vector3(Math.cos(a) * r * 0.15 * (1 + 0.14 * Math.sin(a * 3)), high(r, a), Math.sin(a) * r * 0.15 * (1 + 0.14 * Math.sin(a * 2 + 1)));
    const [rings, round] = [[6, 18], [3, 9], [2, 7], [1, 5]][level];
    let before: number[] = [];
    for (let i = 0; i <= rings; i++) {
      const r = i / rings;
      const row = Array.from({ length: round + 1 }, (_, s) => {
        const a = (s / round) * Math.PI * 2;
        const p = at(r, a);
        const n = new Vector3(p.x * 6, 1 - r * 0.5, p.z * 6).normalize();
        return m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], new Color(0, 0, 0), [0.3, 0, 0, clamp(0.75 - 0.5 * r ** 3)]);
      });
      for (let s = 1; s < before.length; s++) m.face(before[s], before[s - 1], row[s - 1], row[s]);
      before = row;
    }
    const tufts = [150, 34, 0, 0][level];
    for (let i = 0; i < tufts; i++) {
      const r = Math.sqrt(random()) * 0.97;
      const a = random() * 6.283;
      const foot = at(r, a);
      const lean = new Vector3(foot.x * 5 + random.between(-0.4, 0.4), 1, foot.z * 5 + random.between(-0.4, 0.4)).normalize();
      const size = random.between(0.011, 0.02) * (level ? 1.5 : 1);
      const tone = random();
      for (let k = 0; k < 3; k++) {
        const b = a + k * 2.094;
        const d = new Vector3(Math.cos(b), 0, Math.sin(b));
        const flat = new Vector3(-d.z, 0, d.x).multiplyScalar(size * 0.24);
        const tip = foot.clone().addScaledVector(lean, size).addScaledVector(d, size * 0.55);
        const mid = foot.clone().addScaledVector(lean, size * 0.5).addScaledVector(d, size * 0.12);
        const n = lean.clone().addScaledVector(d, 0.4).normalize();
        const c = [foot, mid.clone().add(flat), tip, mid.clone().sub(flat)].map((p, j) => m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], new Color(1, tone, 0), [[0.1, 0.5, 1, 0.5][j], 0, 0.05 * j, 0.55 + [0, 0.25, 0.45, 0.25][j]]));
        m.face(...c);
      }
    }
    for (let i = 0; i < [14, 0, 0, 0][level]; i++) {
      const foot = at(random.between(0, 0.8), random() * 6.283);
      const over = new Vector3(random.between(-0.02, 0.02), random.between(0.035, 0.06), random.between(-0.02, 0.02));
      stem(m, (t) => foot.clone().addScaledVector(over, t).add(new Vector3(0, -0.006 * smooth(0.8, 1, t), 0)), (t) => 0.0007 + 0.0022 * smooth(0.84, 0.93, t) * smooth(1.03, 0.95, t), [0, 0.4, 0.82, 0.92, 1], 4, (t) => [t, 0, 0.1 * t, 0.9], () => new Color(0.5, 0, 1));
    }
    return m.build();
  },
  colours: { lit: '#8ea84c', shade: '#3a5a3c', through: '#cfe060' },
  leafy: 0.5,
  paint: /* glsl */ `
  float wire = vColor.b, tip = vColor.r * vA.x;
  float grain = noise(vLocal.xz * 190.0);
  base *= 0.74 + 0.34 * grain + 0.3 * tip;
  base = mix(base, vec3(0.84, 0.86, 0.46) * (0.5 + 0.5 * shade), tip * 0.45 * (0.4 + 0.6 * vColor.g));
  base = mix(base, vec3(0.62, 0.34, 0.2), wire);
  base *= 1.2;`,
};

/** Moss that hangs from a limb in strands, 0.7 m long and as wide as a hand. It's held at the origin and hangs along -y. */
export const BEARD: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(83);
    const strands = [24, 12, 7, 4][level];
    for (let i = 0; i < strands; i++) {
      const k = (i / (strands - 1)) * 2 - 1;
      const foot = new Vector3(k * 0.11 + random.between(-0.01, 0.01), 0.02 - 0.02 * k * k, random.between(-0.03, 0.03));
      const long = (1 - 0.55 * k * k) * random.between(0.35, 0.72);
      const [a, b, c] = [random.between(0, 6), random.between(0.01, 0.03), random.between(-0.05, 0.05)];
      const tone = random();
      const path = (t: number) => foot.clone().add(new Vector3(b * Math.sin(t * 5 + a) + c * t - b * Math.sin(a), -long * t, b * Math.cos(t * 4 + a) - b * Math.cos(a)));
      const yaw = random.between(-0.7, 0.7);
      const wide = [0.006, 0.01, 0.016, 0.03][level];
      const own = (t: number, s: number): [number, number, number, number] => [t, s, 0.85 * t, clamp(0.4 + 0.5 * t)];
      const rows = [9, 5, 2, 1][level];
      sheet(m, Array.from({ length: rows + 1 }, (_, r) => r / rows), [-1, 1], (t, s) => path(t).add(new Vector3(Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(s * wide * (1 - t * 0.85))), own, () => new Color(tone, 0, 0));
      // Short side threads make it ragged.
      if (!level)
        for (let j = 0; j < 9; j++) {
          const t = random.between(0.08, 0.95);
          const p = path(t);
          const d = new Vector3(random.between(-1, 1), -1.5, random.between(-1, 1)).normalize().multiplyScalar(random.between(0.02, 0.06) * (1.2 - t));
          const corners = [p.clone().add(new Vector3(0, 0.005, 0)), p.clone().add(new Vector3(0, -0.005, 0)), p.clone().add(d)].map((q, n) => m.corner([q.x, q.y, q.z], [0.2, 0.3, 1], new Color(tone, 1, 0), own(t, n > 1 ? 1 : 0)));
          m.face(...corners);
        }
    }
    return m.build();
  },
  colours: { lit: '#a9b56c', shade: '#55704e', through: '#d8dc84' },
  leafy: 0.9,
  paint: /* glsl */ `
  base *= 0.78 + 0.4 * vColor.r + 0.2 * (noise(vec2(vA.x * 40.0, vColor.r * 50.0)) - 0.5);
  base = mix(base, vec3(0.5, 0.42, 0.26), smoothstep(0.7, 1.0, vA.x) * 0.45);`,
};
