import { Color, Vector3 } from 'three';
import type { Kind } from '../foliage';
import { clamp, createMould, createRandom, mix, smooth } from '../kit';
import { ovalWithDrip, blade, stem } from './fig';
import { plane, veined } from './leafwork';

/** What the wind breaks off: a few dead twigs that lie across each other, a metre wide, on y = 0. */
export const TWIGS: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(17);
    for (let i = 0; i < [6, 5, 4, 2][level]; i++) {
      const yaw = random() * 6.283;
      const long = random.between(0.35, 0.95);
      const from = new Vector3(random.between(-0.25, 0.25) - Math.cos(yaw) * long * 0.5, 0.008 + 0.009 * i, random.between(-0.25, 0.25) - Math.sin(yaw) * long * 0.5);
      const [bend, thick, tone] = [random.between(-0.1, 0.1), random.between(0.005, 0.013), random()];
      const path = (t: number) => from.clone().add(new Vector3(Math.cos(yaw) * long * t - Math.sin(yaw) * bend * Math.sin(t * 4), 0.02 * Math.sin(t * 3) + 0.004 * Math.sin(t * 17), Math.sin(yaw) * long * t + Math.cos(yaw) * bend * Math.sin(t * 4)));
      const paint = new Color(tone, 0, 0);
      const own = (t: number): [number, number, number, number] => [t, 0, 0, 0.7];
      stem(m, path, (t) => thick * (1 - 0.6 * t) * (1 + (level ? 0 : 0.18 * Math.max(0, Math.cos(t * 30)) ** 6)), [14, 5, 3, 1][level], [6, 4, 3, 3][level], own, () => paint);
      for (let j = 0; j < [3, 2, 1, 0][level]; j++) {
        const at = path(0.3 + 0.2 * j);
        const turn = yaw + (j % 2 ? 1 : -1) * random.between(0.5, 1);
        const reach = random.between(0.08, 0.22);
        stem(m, (t) => at.clone().add(new Vector3(Math.cos(turn) * reach * t, 0.05 * t * random.between(0.99, 1) - 0.03 * t * t, Math.sin(turn) * reach * t)), (t) => thick * 0.5 * (1 - 0.6 * t), [5, 2, 1, 1][level], [5, 3, 3, 3][level], own, () => paint);
      }
    }
    return m.build();
  },
  colours: { lit: '#b39a80', shade: '#6b5750', through: '#b39a80' },
  leafy: 0,
  paint: /* glsl */ `
  float run = noise(vLocal.xz * 40.0 + vColor.r * 30.0);
  base *= (0.8 + 0.45 * vColor.r) * (0.76 + 0.4 * run) * vec3(1.35, 1.24, 1.2);
  base = mix(base, vec3(0.72, 0.76, 0.66), smoothstep(0.62, 0.72, noise(vLocal.xz * 22.0 + 9.0)) * 0.7);
  base = mix(base, vec3(0.46, 0.54, 0.3), smoothstep(0.55, 0.75, noise(vLocal.zx * 13.0)) * smoothstep(0.0, 0.7, n.y) * 0.7);`,
};

/** What falls from the palms and the fig trees: a dozen round fruits, some whole, some split to the pale seed, and a brown husk or two. Half a metre across, on y = 0. color is (which sort, how ripe, 1 inside). */
export const WINDFALL: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(37);
    const [rows, sides] = [[8, 10], [4, 6], [3, 5], [2, 4]][level];
    for (let i = 0; i < [16, 12, 9, 6][level]; i++) {
      const a = i * 2.4 + random.between(-0.5, 0.5);
      const far = 0.24 * Math.sqrt((i + 0.3) / 14) * random.between(0.8, 1.3);
      const husk = i % 5 === 3;
      const r = husk ? random.between(0.022, 0.03) : random.between(0.0105, 0.017);
      const tall = husk ? 1.35 : random.between(0.95, 1.15);
      const lie = new Vector3(Math.cos(a * 3.1), random.between(0.05, 0.5), Math.sin(a * 3.1)).normalize();
      const middle = new Vector3(Math.cos(a) * far, r * 0.8, Math.sin(a) * far);
      const u = new Vector3().crossVectors(lie, new Vector3(0, 1, 0)).normalize();
      const v = new Vector3().crossVectors(lie, u);
      const [sort, ripe, open] = [husk ? 1 : 0, random(), i % 4 === 1 && !husk ? 1 : 0];
      let before: number[] = [];
      for (let q = 0; q <= rows; q++) {
        const t = (q / rows) * Math.PI * (open ? 0.62 : 1);
        const row = Array.from({ length: sides + 1 }, (_, s) => {
          const w = (s / sides) * Math.PI * 2;
          const d = u.clone().multiplyScalar(Math.cos(w) * Math.sin(t)).addScaledVector(v, Math.sin(w) * Math.sin(t)).addScaledVector(lie, -Math.cos(t) * tall);
          const p = middle.clone().addScaledVector(d, r);
          const n = d.normalize();
          return m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], new Color(sort, ripe, 0), [q / rows, Math.sin(w * 5), 0, clamp(0.5 + 0.5 * n.y)]);
        });
        for (let s = 1; s < before.length; s++) m.face(before[s - 1], before[s], row[s], row[s - 1]);
        before = row;
      }
      if (open) {
        // The flesh, and a seed in it.
        const rim = Array.from({ length: sides + 1 }, (_, s) => {
          const w = (s / sides) * Math.PI * 2;
          const t = Math.PI * 0.62;
          const p = middle.clone().addScaledVector(u, Math.cos(w) * Math.sin(t) * r).addScaledVector(v, Math.sin(w) * Math.sin(t) * r).addScaledVector(lie, -Math.cos(t) * tall * r);
          return m.corner([p.x, p.y, p.z], [lie.x, lie.y, lie.z], new Color(0, ripe, 1), [1, 0, 0, 0.9]);
        });
        const heart = middle.clone().addScaledVector(lie, r * 0.16);
        const hub = m.corner([heart.x, heart.y, heart.z], [lie.x, lie.y, lie.z], new Color(0, 0, 1), [0, 0, 0, 0.6]);
        for (let s = 1; s < rim.length; s++) m.face(hub, rim[s - 1], rim[s]);
      }
    }
    return m.build();
  },
  colours: { lit: '#8a4257', shade: '#472f40', through: '#8a4257' },
  leafy: 0,
  paint: /* glsl */ `
  float husk = step(0.5, vColor.r);
  base = mix(base, mix(vec3(0.3, 0.2, 0.32), vec3(0.82, 0.4, 0.2), vColor.g) * (0.55 + 0.45 * shade), 0.75);
  base = mix(base, vec3(0.62, 0.48, 0.32) * (0.5 + 0.5 * shade) * (0.8 + 0.3 * abs(vA.y)), husk);
  base = mix(base, mix(vec3(0.5, 0.24, 0.16), vec3(0.96, 0.8, 0.55), smoothstep(0.2, 0.7, vA.x)), vColor.b);
  base *= (0.88 + 0.24 * noise(vLocal.xz * 260.0)) * 1.3;
  wax = 0.55 * (1.0 - husk) * (1.0 - vColor.b);`,
};

/** A stone the creek has rounded, 0.6 m across, sunk a little into y = 0. */
export const STONE: Kind = {
  geometry(level) {
    const m = createMould();
    const [rows, sides] = [[16, 28], [7, 12], [4, 8], [3, 6]][level];
    const lump = (x: number, y: number, z: number) => 1 + 0.1 * Math.sin(x * 2.7 + 1) * Math.cos(z * 2.1) + 0.07 * Math.sin(y * 4 + x * 3) + 0.045 * Math.sin(z * 6 + x * 2) + 0.02 * Math.sin(x * 11 + y * 9);
    const at = (t: number, w: number) => {
      const [x, y, z] = [Math.cos(w) * Math.sin(t), Math.cos(t), Math.sin(w) * Math.sin(t)];
      const r = lump(x, y, z);
      return new Vector3(x * r * 0.31, Math.sign(y) * Math.abs(y) ** 0.85 * r * 0.17 + 0.05, z * r * 0.24);
    };
    let before: number[] = [];
    for (let i = 0; i <= rows; i++) {
      const t = mix(0.001, Math.PI * 0.72, i / rows);
      const row = Array.from({ length: sides + 1 }, (_, s) => {
        const w = (s / sides) * Math.PI * 2;
        const p = at(t, w);
        const n = at(t, w + 0.03).sub(at(t, w - 0.03)).cross(at(Math.min(3, t + 0.03), w).sub(at(Math.max(0.0005, t - 0.03), w))).normalize();
        if (i === 0) n.set(0, 1, 0);
        return m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], '#ffffff', [i / rows, 0, 0, clamp(1.05 - 0.75 * (i / rows) ** 2)]);
      });
      for (let s = 1; s < before.length; s++) m.face(before[s], before[s - 1], row[s - 1], row[s]);
      before = row;
    }
    return m.build();
  },
  colours: { lit: '#a9a294', shade: '#5b5a5c', through: '#a9a294' },
  leafy: 0,
  paint: /* glsl */ `
  float speck = noise(vWorld.xz * 70.0 + vWorld.y * 40.0), broad = noise3(vWorld * 3.7);
  base *= (0.82 + 0.3 * broad) * (0.88 + 0.24 * speck) * 1.15;
  base = mix(base, vec3(0.74, 0.78, 0.68) * (0.5 + 0.5 * shade), smoothstep(0.6, 0.67, noise3(vWorld * 6.0 + 9.0)) * 0.6);
  float tuft = noise(vWorld.xz * 60.0), moss = smoothstep(0.5, 0.66, noise3(vWorld * 2.6) * 0.5 + n.y * 0.34 + (tuft - 0.5) * 0.25);
  base = mix(base, mix(vec3(0.34, 0.42, 0.26), vec3(0.7, 0.74, 0.4), tuft) * (0.55 + 0.45 * shade), moss * 0.9);
  // It's wet up to where the water reached.
  base *= mix(0.55, 1.0, smoothstep(-0.11, 0.0, vWorld.y + 0.05 * broad));
  n = normalize(n + (vec3(speck, tuft, broad) - 0.5) * 0.35);
  wax = 0.5 * (1.0 - moss) * smoothstep(0.02, -0.08, vWorld.y);`,
};

/** A fallen leaf of the cecropia, half a metre wide, silver below: ten long fingers that have dried and curled like a hand. It lies on y = 0. */
export const HAND: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(58);
    const hub = new Vector3(0, 0.06, 0);
    const fingers = [10, 9, 8, 6][level];
    for (let i = 0; i < fingers; i++) {
      const a = ((i + 0.5) / fingers) * 5.6 + 0.35;
      const long = 0.27 * (1 - 0.35 * Math.abs(i / (fingers - 1) - 0.5)) * random.between(0.85, 1.1);
      const along = new Vector3(Math.sin(a), random.between(0.15, 0.55), Math.cos(a));
      const face = new Vector3(random.between(-0.3, 0.3), 1, random.between(-0.3, 0.3));
      const outline = ovalWithDrip(0.1, 1.25, 0.7);
      const droop = random.between(0.55, 1.1);
      const tone = random();
      if (level < 2) {
        const put = plane(hub, along, face, { long, droop, curl: random.between(0.15, 0.4) });
        veined(m, {
          rib: (u) => u * long, edge: (u) => [outline(0.03 + 0.97 * u) * long * 0.15, u * long], veins: 8, rows: [2, 1][level], across: [[0, 0.35, 0.75, 1], [0, 1]][level],
          place: (x, y, h) => { const p = put(x, y, h); p.y = Math.max(0.003, p.y); return p; },
          lift: (u, s, side, x) => 0.5 * x + 0.02 * long * s * Math.sin(u * 15 + side),
          own: (u, s, side) => [u, s * side, 0, clamp(0.4 + 0.3 * u + 0.25 * s)], tone,
        });
      } else blade(m, { from: hub, along, face, long, wide: long * 0.14, outline: (t) => [0.2, 1, 0][Math.round(t * 2)], rows: [0, 0.5, 1], across: [-1, 1], droop: droop * 0.5, own: (t, s) => [t, s, 0, 0.5 + 0.4 * t], paint: (t, s) => new Color(t * 8, Math.abs(s), tone) });
    }
    stem(m, (t) => hub.clone().add(new Vector3(-0.3 * t, -0.055 * smooth(0, 1, t), 0.05 * t)), () => 0.004, [6, 3, 1, 1][level], [5, 3, 3, 3][level], () => [0, 0, 0, 0.6], () => new Color(0.5, 1, 0.5));
    return m.build();
  },
  colours: { lit: '#a87b52', shade: '#6b4d48', through: '#d8a05a' },
  leafy: 0.3,
  bitten: true,
  paint: /* glsl */ `
  float k = vColor.x, soft = clamp(fwidth(k) * 1.4, 0.0, 1.0), y = vColor.y;
  float rib = smoothstep(0.14, 0.04, y), line_ = ruled(k, 0.2, soft) * (1.0 - y);
  base *= vec3(1.6, 1.34, 1.36) * (0.78 + 0.4 * noise(vLocal.xz * 32.0 + vColor.b * 9.0));
  if (!gl_FrontFacing) base = mix(base, vec3(0.92, 0.88, 0.82) * (0.5 + 0.5 * shade), 0.7);
  base = mix(base, base * vec3(1.35, 1.3, 1.2), rib * 0.7 + line_ * 0.35);
  vein = max(rib, line_ * 0.6);
  gone = eaten(vLocal.xz, y, 1.0);`,
};
