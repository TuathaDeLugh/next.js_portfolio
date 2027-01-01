import { Color, Vector3 } from 'three';
import type { Kind } from '../foliage';
import { clamp, createMould, createRandom, mix, smooth } from '../kit';
import { blade, stem } from './fig';
import { oval, plane, swell, VEINED, veined, WORN } from './leafwork';

/**
 * Hot lips (Palicourea elata), a knee-high shrub of the deep shade. Two red bracts pout at the end of every branch, with small white stars
 * between them. It stands on the origin, 0.7 m high. color.b is 1 for a leaf, 0.5 for a lip, 0.25 for a star and 0 for a stem.
 */
export const HOTLIPS: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(66);
    const wood = new Color(0, 0, 0);
    const branches = [
      { from: new Vector3(), to: new Vector3(0.02, 0.64, 0.05), lip: 1 },
      { from: new Vector3(0.005, 0.2, 0.01), to: new Vector3(0.24, 0.52, 0.12), lip: 1 },
      { from: new Vector3(0.008, 0.27, 0.01), to: new Vector3(-0.22, 0.56, 0.1), lip: 0.8 },
      { from: new Vector3(0.01, 0.34, 0.02), to: new Vector3(0.04, 0.55, -0.2), lip: 0 },
    ].slice(0, [4, 4, 3, 2][level]);
    branches.forEach(({ from, to, lip }, b) => {
      const go = (t: number) => from.clone().lerp(to, t).add(new Vector3(0, 0.07 * Math.sin(Math.PI * t) * (b ? 1 : 0), 0));
      stem(m, go, (t) => mix(b ? 0.0045 : 0.0075, 0.0028, t), [9, 4, 2, 1][level], [6, 4, 3, 3][level], (t) => [0, 0, 0.25 * t, 0.25 + 0.5 * t], () => wood);
      const nodes = (b ? [0.45, 0.78, 1] : [0.45, 0.68, 0.86, 1]).slice(level > 2 ? 1 : 0);
      nodes.forEach((t, i) => {
        for (const half of [0, 1]) {
          const a = i * 1.57 + half * Math.PI + b * 0.7 + random.between(-0.2, 0.2);
          const out = new Vector3(Math.sin(a), 0, Math.cos(a));
          const last = t === 1;
          const long = (last ? 0.15 : 0.19) * random.between(0.85, 1.1);
          const at = go(t);
          const along = out.clone().add(new Vector3(0, last ? 0.55 : 0.3, 0));
          const face = new Vector3(0, 1, 0).addScaledVector(out, -0.3);
          const own = (u: number, s: number): [number, number, number, number] => [u, s, 0.25 * t + 0.4 * u, clamp(0.36 + 0.25 * t + 0.2 * u + 0.15 * Math.abs(s))];
          if (level < 2)
            veined(m, {
              ...oval({ long, wide: long * 0.2, full: 0.48, tip: 0.2 }), veins: 8, rows: [2, 1][level], across: [[0, 0.3, 0.7, 1], [0, 1]][level], sweep: 0.2,
              place: plane(at, along, face, { long, droop: 0.55 }), lift: (u, s, e, x) => 0.3 * x + 0.02 * long * swell(u * 8) * smooth(0, 0.2, s) * smooth(1, 0.7, s) + 0.014 * long * s * Math.sin(u * 13 + e),
              own: (_, s, e, __, y) => own(clamp(y / long), s * e), tone: 1,
            });
          else blade(m, { from: at, along, face, long, wide: long * 0.19, outline: (u) => (u > 0 && u < 1 ? 1 : 0), rows: [0, 0.5, 1], across: [-1, 1], droop: 0.35, own, paint: (u, s) => new Color(u * 8, Math.abs(s), 1) });
        }
      });
      if (!lip) return;
      // The two lips: broad, full, and rolled back.
      const at = go(1).add(new Vector3(0, 0.016, 0));
      const look = new Vector3(to.x * 0.9, 0.45, 1).normalize();
      const right = new Vector3().crossVectors(new Vector3(0, 1, 0), look).normalize();
      const up = new Vector3().crossVectors(look, right);
      const size = 0.05 * lip;
      const [rows, sides] = [[10, 16], [5, 8], [3, 5], [2, 4]][level];
      for (const way of [1, -1]) {
        let before: number[] = [];
        for (let i = 0; i <= rows; i++) {
          const t = i / rows;
          const row = Array.from({ length: sides + 1 }, (_, k) => {
            const s = (k / sides) * 2 - 1;
            const wide = Math.sqrt(Math.max(0, 1 - s * s * 0.94));
            // Out from the mouth, over the full edge, and back underneath.
            const a = t * 2.9;
            const p = at.clone().addScaledVector(right, s * size * (1 - 0.12 * t)).addScaledVector(up, way * wide * size * (0.1 + 0.34 * (1 - Math.cos(a)) * (way > 0 ? 0.9 : 1.15)) - (way > 0 ? 0.16 * size * Math.exp(-s * s * 18) * t : 0)).addScaledVector(look, wide * size * 0.5 * Math.sin(a) - s * s * size * 0.3);
            const n = look.clone().multiplyScalar(Math.sin(a * 0.9 + 0.5)).addScaledVector(up, -way * Math.cos(a * 0.9 + 0.5)).addScaledVector(right, s * 0.5).normalize();
            return m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], new Color(s * 4, t, 0.5), [t, s, 0.3, clamp(0.4 + 0.5 * Math.sin(a * 0.8 + 0.3))]);
          });
          for (let k = 1; k < before.length; k++) m.face(before[k - 1], before[k], row[k], row[k - 1]);
          before = row;
        }
      }
      const stars = [5, 3, 1, 0][level];
      for (let i = 0; i < stars; i++) {
        const mid = at.clone().addScaledVector(right, (i - (stars - 1) / 2) * size * 0.26).addScaledVector(look, size * (0.62 + 0.1 * (i % 2))).addScaledVector(up, size * 0.12 * ((i % 3) - 1));
        stem(m, (t) => at.clone().lerp(mid, t), () => 0.0015, 1, 3, () => [0, 0, 0.3, 0.8], () => new Color(0, 0, 0.25));
        for (let k = 0; k < 5; k++) {
          const a = k * 1.2566 + i;
          blade(m, { from: mid, along: right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)).addScaledVector(look, 0.35), face: look, long: 0.0115, wide: 0.0034, outline: (t) => Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)), rows: [0, 0.5, 1], across: [-1, 1], own: () => [0, 0, 0.3, 0.95], paint: () => new Color(0, 0, 0.25) });
        }
      }
    });
    return m.build();
  },
  colours: { lit: '#4b8a4a', shade: '#20503f', through: '#a4c94c' },
  bitten: true,
  paint: /* glsl */ `${VEINED(0.13, { fine: 4, rib: 0.06 })}
  float leaf = step(0.75, vColor.b), lip = step(0.4, vColor.b) * (1.0 - leaf), star = step(0.15, vColor.b) * (1.0 - leaf) * (1.0 - lip);
  base *= 0.88 + 0.22 * stroke(vLocal.xz * 50.0);
  if (!gl_FrontFacing) base = mix(base, vec3(0.52, 0.62, 0.46) * (0.5 + 0.5 * shade), 0.4 * leaf);
  base = mix(base, vec3(0.7, 0.78, 0.5) * (0.5 + 0.5 * shade), clamp(mid_ * 0.8 + side_ * 0.4, 0.0, 1.0) * leaf);
  ${WORN}
  gone = eaten(vLocal.xz, out_, 0.0) * leaf;
  base = mix(vec3(0.42, 0.42, 0.26) * (0.5 + 0.5 * shade), base, leaf);
  vec3 red = mix(vec3(0.62, 0.07, 0.1), vec3(0.95, 0.16, 0.14), shade) * (0.92 + 0.14 * noise(vColor.xy * vec2(9.0, 3.0)));
  base = mix(base, red, lip);
  through = mix(through, vec3(1.0, 0.3, 0.2), lip);
  base = mix(base, vec3(0.98, 0.96, 0.88), star);
  vein *= leaf; leafy *= max(leaf, 0.5 * lip); wax = 0.55 * leaf + 0.5 * lip;`,
};
