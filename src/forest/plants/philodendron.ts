import { Color, Euler, Quaternion, Vector3 } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, createRandom, mix, type Random, smooth } from '../kit';
import { blade, stem } from './fig';
import { between, heart, plane, swell, VEINED, veined, WORN } from './leafwork';

/**
 * One leaf of Philodendron gloriosum, a velvet heart with white veins that creeps over the forest floor. It's half a metre long with its stalk
 * up from the ground at the origin, and its face turns to +z and upwards. color.b says which part it is: below 0.5 the stalk.
 */
export const PHILODENDRON: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(64);
    const top = new Vector3(0, 0.3, 0.06);
    const path = between(new Vector3(), new Vector3(0, 0.16, -0.035), new Vector3(0, 0.27, -0.01), top);
    const green = new Color(0, 0, 0);
    stem(m, path, (t) => mix(0.0075, 0.0042, t), [8, 4, 2, 1][level], [7, 4, 3, 3][level], (t) => [0, 0, 0.3 * t, 0.2 + 0.4 * t], () => green);
    const [along, face] = [new Vector3(0, -0.42, 1), new Vector3(0, 1, 0.5)];
    const long = 0.34;
    if (level < 2) {
      const shape = heart({ long, wide: 0.47, back: 0.3 });
      const put = plane(top, along, face, { long, droop: 0.34, curl: 0.05 });
      const ripple = random.between(0, 6);
      veined(m, {
        ...shape,
        veins: 9,
        rows: [4, 1][level],
        across: [[0, 0.06, 0.2, 0.38, 0.56, 0.73, 0.88, 1], [0, 0.4, 1]][level],
        sweep: 0.2,
        place: put,
        // The skin stands up between the veins like a quilt, and the edge waves.
        lift: (u, s, side, x, y) => 0.3 * x - 1.15 * x * x + (level ? 0 : 0.0042 * swell(u * 9) * smooth(0, 0.16, s) * smooth(1, 0.72, s)) + 0.007 * s * s * Math.sin(u * 15 + side + ripple) - 0.35 * Math.max(0, -y),
        own: (u, s, side, _, y) => [clamp(y / long), side * s, clamp(0.3 + 0.3 * s * s + 0.25 * u), clamp(0.5 + 0.28 * s + 0.2 * u - (y < 0 ? 0.15 : 0))],
        tone: 1,
      });
    } else
      blade(m, {
        from: top.clone().addScaledVector(along.clone().normalize(), -0.07), along, face, long: long + 0.07, wide: 0.165,
        outline: (t) => (t <= 0 || t >= 1 ? 0 : t < 0.5 ? 1 : 0.62), rows: [[0, 0.25, 0.7, 1], [0, 0.35, 1]][level - 2], across: [-1, 0, 1], fold: 0.15, droop: 0.2,
        own: (t, s) => [t, s, 0.3 + 0.3 * t, 0.55 + 0.3 * t], paint: (t, s) => new Color(t * 9, Math.abs(s), 1),
      });
    return m.build();
  },
  colours: { lit: '#3f7d52', shade: '#183f38', through: '#8fc24a' },
  bitten: true,
  paint: /* glsl */ `${VEINED(0.17, { fine: 4, rib: 0.045 })}
  float leaf = step(0.5, vColor.b);
  // Velvet: dark where it's looked at squarely, and pale where it turns away.
  float nap = 1.0 - abs(dot(normalize(vWorld - uEye), n));
  base *= 0.86 + 0.5 * nap * nap + 0.16 * (stroke(vLocal.xz * 18.0) - 0.5);
  vec3 white = vec3(0.83, 0.9, 0.76) * (0.45 + 0.55 * shade);
  if (!gl_FrontFacing) base = mix(base, vec3(0.5, 0.58, 0.46) * (0.5 + 0.5 * shade), 0.5);
  base = mix(base, white, clamp(mid_ * 0.9 + side_ * 0.78 + net_ * 0.05, 0.0, 0.92));
  through = mix(through, vec3(0.8, 0.9, 0.5), clamp(mid_ + side_ * 0.7, 0.0, 1.0) * 0.55);
  vein *= 0.4;
  ${WORN}
  gone = eaten(vLocal.xz, out_, step(0.55, fract(vVary.z * 7.0))) * step(0.3, vVary.w);
  base = mix(vec3(0.5, 0.36, 0.28) * (0.5 + 0.5 * shade), base, leaf);
  leafy *= leaf; gone *= leaf; vein *= leaf; wax = 0.25 * leaf;`,
};

/** A patch of it: a creeping stem under the litter that sends up one leaf after another, all with their faces to the light at `facing`. */
export function creeper(random: Random, { at, facing, count = 7, size = 1, ground }: { at: readonly [number, number, number]; facing: number; count?: number; size?: number; ground(x: number, z: number): number }): Planting[] {
  const way = random() * Math.PI * 2;
  return Array.from({ length: count }, (_, i) => {
    const k = i / Math.max(1, count - 1);
    const off = (k - 0.5) * count * 0.17 * size;
    const side = (i % 2 ? 1 : -1) * random.between(0.06, 0.2) * size;
    const [x, z] = [at[0] + Math.cos(way) * off - Math.sin(way) * side, at[2] + Math.sin(way) * off + Math.cos(way) * side];
    const grown = mix(0.62, 1, Math.sin(Math.PI * clamp(0.15 + k * 0.8)));
    return {
      at: [x, ground(x, z) - 0.01, z] as const,
      turn: new Quaternion().setFromEuler(new Euler(random.between(-0.15, 0.25), facing + random.between(-1, 1), random.between(-0.2, 0.2), 'YXZ')),
      size: size * grown * random.between(0.85, 1.15),
      hue: clamp(random.between(-0.35, 0.15) + (k > 0.85 ? 0.5 : 0), -1, 1),
      value: random.between(0.88, 1.12),
      age: clamp(1 - k + random.between(-0.15, 0.1)),
    };
  });
}
