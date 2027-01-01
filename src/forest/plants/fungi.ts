import { Color, Euler, Quaternion, Vector3 } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, createRandom, mix, type Mould, type Random } from '../kit';
import { stem } from './fig';

/** One thin shelf that grows out of bark at `at` along +z: half a disc, a little hollow on top, with waves along its rim. */
function shelf(m: Mould, at: Vector3, { wide, deep, tilt, level, tone, random }: { wide: number; deep: number; tilt: number; level: number; tone: number; random: Random }) {
  const round = [18, 9, 6, 4][level];
  const rings = [[0, 0.22, 0.45, 0.66, 0.84, 0.95, 1], [0, 0.5, 0.88, 1], [0, 0.7, 1], [0, 1]][level];
  const [a, b] = [random.between(0, 6), random.between(0.015, 0.04)];
  const thick = deep * 0.16;
  for (const under of level > 2 ? [0] : [0, 1]) {
    let before: number[] = [];
    for (const r of rings) {
      const row = Array.from({ length: round + 1 }, (_, i) => {
        const turn = (i / round) * Math.PI;
        const wave = 1 + b * Math.sin(turn * 5 + a) + b * 0.6 * Math.sin(turn * 9 + a * 2);
        const [x, z] = [Math.cos(turn) * wide * r * wave, Math.sin(turn) * deep * r * wave - 0.004];
        // Thick at the bark, thin at the rim, and lifted a little there.
        const high = (under ? -thick * (1 - r * r) : thick * 0.35 * (1 - r)) + deep * 0.1 * r * r * Math.sin(turn * 3 + a) + z * tilt;
        const n = new Vector3(Math.cos(turn) * 0.3 * r, under ? -1 : 1, Math.sin(turn) * 0.3 * r).normalize();
        return m.corner([at.x + x, at.y + high, at.z + z], [n.x, n.y, n.z], new Color(r, under, tone), [r, 0, 0, clamp(under ? 0.3 : 0.55 + 0.4 * r)]);
      });
      for (let i = 1; i < before.length; i++) m.face(...(under ? [before[i - 1], before[i], row[i], row[i - 1]] : [before[i], before[i - 1], row[i - 1], row[i]]));
      before = row;
    }
  }
}

/**
 * The vermilion bracket (Pycnoporus sanguineus), which grows on dead wood all over the tropics: a tier of thin shelves, 0.3 m high.
 * The bark is the plane z = 0, and they reach out along +z. color is (how near the rim, 1 for the underside, its number).
 */
export const BRACKET: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(51);
    for (let i = 0; i < [11, 8, 6, 4][level]; i++) {
      const wide = random.between(0.03, 0.07) * (i % 3 ? 1 : 1.25);
      shelf(m, new Vector3(random.between(-0.1, 0.1), 0.03 * i - 0.14 + random.between(-0.01, 0.01), 0), { wide, deep: wide * random.between(0.75, 1), tilt: random.between(-0.12, 0.1), level, tone: random(), random });
    }
    return m.build();
  },
  colours: { lit: '#ff7f3c', shade: '#b04a30', through: '#ff9a4a' },
  leafy: 0.35,
  paint: /* glsl */ `
  // Zones of growth, one inside the other, and a pale new rim.
  float zone = noise(vec2(vColor.r * 9.0 + vColor.b * 7.0, vColor.b * 30.0));
  base = mix(base * (0.74 + 0.45 * zone), vec3(0.98, 0.72, 0.42) * (0.6 + 0.4 * shade), smoothstep(0.9, 1.0, vColor.r) * 0.8);
  base = mix(base, vec3(0.7, 0.2, 0.12), vColor.g * 0.55);
  wax = 0.3 * (1.0 - vColor.g);`,
};

/** Scarlet cup fungi (Cookeina) along a fallen twig, each on a white stalk. The twig lies along x, 0.34 m long, and the cups open along +y. color.r is 0 for the twig, 0.5 for a stalk and 1 for a cup, and color.g is 1 inside it. */
export const CUPS: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(13);
    const wood = new Color(0, 0, 0);
    const twig = (t: number) => new Vector3(mix(-0.19, 0.19, t), 0.008 + 0.01 * Math.sin(t * 5), 0.03 * Math.sin(t * 7));
    stem(m, twig, (t) => 0.0085 * (1 - 0.45 * t), [12, 5, 3, 1][level], [7, 4, 3, 3][level], (t) => [t, 0, 0, 0.5], () => wood);
    const round = [14, 8, 6, 4][level];
    for (let i = 0; i < [8, 7, 5, 4][level]; i++) {
      const from = twig((i + 0.6) / 8.4).add(new Vector3(0, 0.006, random.between(-0.004, 0.004)));
      const [high, wide] = [random.between(0.014, 0.034), random.between(0.011, 0.021)];
      const over = new Vector3(random.between(-0.3, 0.3), 1, random.between(-0.3, 0.3)).normalize();
      const top = from.clone().addScaledVector(over, high);
      stem(m, (t) => from.clone().lerp(top, t), () => 0.0016, 1, [5, 3, 3, 3][level], () => [0, 0, 0, 0.7], () => new Color(0.5, 0, 0));
      const u = new Vector3().crossVectors(over, new Vector3(0, 0, 1)).normalize();
      const v = new Vector3().crossVectors(u, over);
      // Up the outside, over the lip, and down inside.
      const wall: [number, number, number][] = level > 1 ? [[0.1, 0, 0], [1, 1, 0], [0.1, 0.2, 1]] : [[0.1, 0, 0], [0.62, 0.22, 0], [0.9, 0.62, 0], [1.02, 1, 0], [0.93, 0.98, 1], [0.78, 0.6, 1], [0.45, 0.28, 1], [0.05, 0.2, 1]];
      let before: number[] = [];
      for (const [out, up, inside] of wall) {
        const row = Array.from({ length: round + 1 }, (_, s) => {
          const a = (s / round) * Math.PI * 2;
          const d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
          const p = top.clone().addScaledVector(d, out * wide).addScaledVector(over, up * wide * 1.15);
          const n = d.multiplyScalar(inside ? -0.7 : 0.8).addScaledVector(over, inside ? 0.7 : -0.4).normalize();
          return m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], new Color(1, inside, 0), [up, 0, 0, inside ? 0.45 + 0.5 * up : 0.6]);
        });
        for (let s = 1; s < before.length; s++) m.face(before[s], before[s - 1], row[s - 1], row[s]);
        before = row;
      }
    }
    return m.build();
  },
  colours: { lit: '#e8503a', shade: '#a8302c', through: '#ff8a5a' },
  leafy: 0.5,
  paint: /* glsl */ `
  float cup = step(0.75, vColor.r), stalk = step(0.25, vColor.r) - cup;
  base = mix(base, vec3(0.97, 0.66, 0.48) * (0.6 + 0.4 * shade), cup * (1.0 - vColor.g) * 0.6);
  base = mix(base, vec3(0.99, 0.82, 0.66), cup * smoothstep(0.9, 1.0, vA.x) * 0.7);
  base = mix(base, vec3(0.94, 0.88, 0.78) * (0.6 + 0.4 * shade), stalk);
  base = mix(vec3(0.5, 0.4, 0.32) * (0.6 + 0.6 * noise(vLocal.xz * vec2(60.0, 240.0))), base, max(cup, stalk));
  leafy *= cup;
  base *= 1.25;`,
};

/** A tier of brackets on a trunk. `yaw` is the way the bark looks there. */
export const bracket = (random: Random, at: Vector3, yaw: number, size = 1): Planting => ({
  at: [at.x, at.y, at.z],
  turn: new Quaternion().setFromEuler(new Euler(0, yaw, random.between(-0.2, 0.2), 'YXZ')),
  size: size * random.between(0.85, 1.2),
  hue: random.between(-0.1, 0.4),
  value: random.between(0.9, 1.1),
});
