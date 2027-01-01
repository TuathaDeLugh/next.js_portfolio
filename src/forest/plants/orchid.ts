import { Color, Vector3 } from 'three';
import type { Kind } from '../foliage';
import { clamp, createMould, createRandom, mix, type Mould, smooth } from '../kit';
import { blade, stem } from './fig';
import { between, oval, plane, veined } from './leafwork';

const GREEN = new Color('#6f9a4c');
const BULB = new Color('#8ea35a');
const PETAL = new Color('#c77bd0');
const DEEP = new Color('#8b2f96');
const GOLD = new Color('#f2cf58');

/** One flower that looks along `face` from `at`: three narrow sepals, two broad petals, and a lip that's rolled round the column. */
function bloom(m: Mould, at: Vector3, face: Vector3, up: Vector3, size: number, level: number, seed: number) {
  const random = createRandom(seed);
  const z = face.clone().normalize();
  const x = new Vector3().crossVectors(up, z).normalize();
  const y = new Vector3().crossVectors(z, x);
  const way = (a: number, out: number) => x.clone().multiplyScalar(Math.sin(a)).addScaledVector(y, Math.cos(a)).addScaledVector(z, out);
  const parts = [
    [0, 1, 0.2, 0.02], [2.15, 0.96, 0.2, 0.06], [-2.15, 0.96, 0.2, 0.06], // sepals
    [1.2, 1, 0.37, 0.12], [-1.2, 1, 0.37, 0.12], // petals
  ] as const;
  for (const [turn, long, wide, out] of parts) {
    const petal = wide > 0.3;
    const along = way(turn + random.between(-0.08, 0.08), out);
    const own = (t: number, s: number): [number, number, number, number] => [0.1 + 0.9 * t, s, 0.25 + 0.15 * t, clamp(0.55 + 0.4 * t)];
    if (level < 2) {
      veined(m, {
        ...oval({ long: long * size, wide: wide * size, full: petal ? 0.55 : 0.45, tip: 0.1 }), veins: 3, rows: [3, 1][level], across: [[0, 0.3, 0.65, 0.9, 1], [0, 0.6, 1]][level], sweep: 0.3,
        place: plane(at, along, z, { long: long * size, droop: petal ? 0.22 : 0.3 }),
        lift: (u, s, side) => size * (0.06 * s * (petal ? 1 : 0.6) + (petal ? 0.05 * s * s * Math.sin(u * 15 + side * 2) : 0) * smooth(0.1, 0.4, u)),
        own: (_, s, side, __, v) => own(clamp(v / (long * size)), s * side),
        paint: PETAL,
      });
    } else blade(m, { from: at, along, face: z, long: long * size, wide: wide * size, outline: (t) => Math.sin(Math.PI * Math.min(1, t * 0.97)) ** 0.7, rows: [0, 0.5, 1], across: [-1, 1], own, paint: () => PETAL });
  }
  // The lip: a tube at first, then a broad frilled apron with gold in its throat.
  const [rows, sides] = [[9, 4, 2, 1][level], [14, 8, 4, 2][level]];
  let before: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const open = smooth(0.35, 0.8, t);
    const row = Array.from({ length: sides + 1 }, (_, k) => {
      const s = (k / sides) * 2 - 1;
      const a = s * mix(2.5, 1.0, open);
      const r = size * mix(0.13, 0.42, open) * (1 - 0.25 * smooth(0.85, 1, t) * (1 - Math.abs(s)));
      const frill = open * size * 0.05 * Math.sin(s * 17 + 1) * smooth(0.7, 1, t);
      const p = at.clone().addScaledVector(z, size * (0.62 * t - 0.12 * open * open) + frill).addScaledVector(x, Math.sin(a) * r).addScaledVector(y, -Math.cos(a) * r * mix(1, 0.75, open) + size * (0.12 - 0.34 * t * t) + frill);
      const n = x.clone().multiplyScalar(-Math.sin(a)).addScaledVector(y, Math.cos(a)).addScaledVector(z, open);
      n.normalize();
      const c = DEEP.clone().lerp(GOLD, smooth(0.5, 0.15, Math.abs(s)) * smooth(0.9, 0.45, t)).lerp(PETAL, smooth(0.8, 1, Math.max(t, Math.abs(s) * 0.9)) * 0.5);
      return m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], c, [0.15 + 0.8 * t, s, 0.35, clamp(0.4 + 0.6 * t)]);
    });
    for (let k = 1; k < before.length; k++) m.face(before[k - 1], row[k - 1], row[k], before[k]);
    before = row;
  }
}

/**
 * Cattleya violacea, an orchid of the trees beside the Amazon's rivers: fat green bulbs, two stiff leaves on each, and two or three flowers as
 * wide as a hand. It holds on at the origin and opens along +y, with the flowers towards +z. Half a metre high. a.x is 0 for the plant itself.
 */
export const ORCHID: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(29);
    const held = (t: number): [number, number, number, number] => [0, 0, 0.12 * t, 0.35 + 0.5 * t];
    const bulbs = [[-0.11, 0.17, -0.5], [-0.04, 0.2, -0.15], [0.03, 0.22, 0.12], [0.1, 0.19, 0.45], [0.16, 0.11, 0.8]].slice(0, [5, 5, 4, 3][level]);
    for (const [x, high, lean] of bulbs) {
      const path = between(new Vector3(x * 0.55, 0, 0), new Vector3(x, high * 0.5, 0.02), new Vector3(x + lean * 0.1, high, 0.03));
      stem(m, path, (t) => 0.005 + 0.0125 * Math.sin(Math.PI * clamp(0.12 + 0.86 * t)), [9, 4, 3, 2][level], [8, 5, 4, 3][level], held, (t) => BULB.clone().lerp(GREEN, t));
      for (const side of level > 2 ? [1] : [-1, 1]) {
        const long = random.between(0.16, 0.24);
        const from = path(0.98);
        const along = new Vector3(lean * 0.7 + side * 0.5, 1, random.between(-0.1, 0.45));
        const face = new Vector3(-side * 0.7, 0.25, 0.7);
        if (level < 2)
          veined(m, {
            ...oval({ long, wide: long * 0.16, full: 0.5, tip: 0.06 }), veins: 3, rows: [3, 1][level], across: [[0, 0.35, 0.75, 1], [0, 1]][level], sweep: 0.4,
            place: plane(from, along, face, { long, droop: 0.35 }), lift: (_, __, ___, px) => px * 0.45,
            own: (u, s, e) => [0, s * e, 0.12 + 0.1 * u, clamp(0.45 + 0.4 * u + 0.1 * s)], paint: GREEN,
          });
        else blade(m, { from, along, face, long, wide: long * 0.19, outline: (t) => Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.04)) ** 0.5, rows: [0, 0.5, 1], across: [-1, 1], own: (t, s) => [0, s, 0.12, 0.5 + 0.4 * t], paint: () => GREEN });
      }
    }
    // The flowers come from between the leaves.
    const heads = [[0.03, 0.3, 0.1, -0.2, 0.3], [0.11, 0.25, 0.11, 0.5, 0.05], [-0.06, 0.24, 0.1, -0.7, -0.05]].slice(0, [3, 3, 2, 2][level]);
    heads.forEach(([x, y, z, turn, tip], i) => {
      const at = new Vector3(x, y, z);
      const face = new Vector3(Math.sin(turn), tip, Math.cos(turn));
      stem(m, between(new Vector3(0.03, 0.2, 0.03), new Vector3(x * 0.8, y, z * 0.3), at), (t) => mix(0.003, 0.0022, t), [6, 3, 1, 1][level], [5, 3, 3, 3][level], held, () => GREEN);
      bloom(m, at, face, new Vector3(0, 1, 0), 0.068, level, 5 + i);
    });
    // Thick white roots run along the bark.
    if (level < 2)
      for (let i = 0; i < 9; i++) {
        const yaw = i * 0.72 + random.between(-0.2, 0.2);
        const long = random.between(0.09, 0.2);
        stem(m, (t) => new Vector3(Math.cos(yaw) * (0.02 + long * t), 0.004 - 0.02 * t, Math.sin(yaw) * (0.02 + long * t) + 0.02 * Math.sin(t * 6 + i)), (t) => mix(0.0042, 0.0026, t), 5, 4, () => [0, 0, 0, 0.5], () => new Color('#c9c7ae'));
      }
    return m.build();
  },
  colours: { lit: '#ffffff', shade: '#8f8aa8', through: '#ffe2f6' },
  coloured: true,
  leafy: 0.8,
  paint: /* glsl */ `
  float petal = step(0.05, vA.x), run = vA.y * 6.0;
  vein = ruled(run, 0.26, clamp(fwidth(run) * 1.4, 0.0, 1.0)) * 0.5;
  base *= 0.93 + 0.14 * stroke(vLocal.xy * 90.0) - 0.06 * vein;
  base = mix(base, base * vec3(1.14, 1.2, 1.1), petal * smoothstep(0.35, 0.0, abs(vA.y)) * 0.6);
  wax = mix(0.7, 0.15, petal);
  base *= mix(1.0, 1.2, petal);`,
};
