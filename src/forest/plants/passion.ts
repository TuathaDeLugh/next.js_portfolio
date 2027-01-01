import { Color, Euler, Quaternion, Vector3 } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, mix, type Random, smooth } from '../kit';
import { blade, stem } from './fig';
import { between, plane, swell, traced, VEINED, veined, WORN } from './leafwork';
import type { Stem } from './wood';

/** Three pointed lobes with teeth, like a vine's. Round it once, from the notch at the stalk to the tip. */
const LOBED = traced([[0.01, -0.02], [0.2, -0.13], [0.33, -0.06], [0.56, 0.13], [0.75, 0.37], [0.56, 0.41], [0.35, 0.44], [0.25, 0.5], [0.29, 0.62], [0.27, 0.74], [0.15, 0.89], [0, 1]]);

/** One leaf of the crimson passion flower (Passiflora vitifolia) with its stalk and the curl of its tendril, 0.17 m long. It grows from the vine at the origin along +y and looks to +z. color.b is 1 for the leaf and 0 for the rest. */
export const PASSION_LEAF: Kind = {
  geometry(level) {
    const m = createMould();
    const green = new Color(0, 0, 0);
    const foot = new Vector3(0, 0.035, 0.02);
    stem(m, between(new Vector3(), new Vector3(0, 0.02, 0.002), foot), () => 0.0017, [4, 2, 1, 1][level], [5, 3, 3, 3][level], (t) => [0, 0, 0.3 * t, 0.5], () => green);
    const long = 0.135;
    const [along, face] = [new Vector3(0, 1, 0.25), new Vector3(0, -0.1, 1)];
    if (level < 2)
      veined(m, {
        rib: (u) => long * 0.95 * clamp((u - 0.36) / 0.64) ** 1.1,
        edge: (u) => {
          const [x, y] = LOBED(u);
          const tooth = level ? 0 : 0.03 * (1 - 2 * Math.abs(((u * 33) % 1) - 0.5)) * smooth(0.05, 0.15, u) * smooth(1, 0.9, u);
          return [x * long * (1 + tooth * 1.6), y * long + tooth * long * 0.6];
        },
        veins: 11, rows: [4, 1][level], across: [[0, 0.25, 0.55, 0.85, 1], [0, 0.6, 1]][level], sweep: 0.05,
        place: plane(foot, along, face, { long, droop: 0.5 }),
        lift: (u, s, side, x) => 0.2 * x - (1.1 * x * x) / long + 0.018 * long * swell(u * 11) * smooth(0, 0.3, s) * smooth(1, 0.7, s) + 0.02 * long * s * Math.sin(u * 9 + side),
        own: (u, s, side, _, y) => [clamp(y / long), s * side, 0.35 + 0.3 * s, clamp(0.5 + 0.35 * s + 0.1 * u)],
        tone: 1,
      });
    else blade(m, { from: foot, along, face, long, wide: long * 0.55, outline: (t) => [0, 1, 0.45, 0][Math.round(t * 3)], rows: level === 2 ? [0, 1 / 3, 2 / 3, 1] : [0, 1 / 3, 1], across: [-1, 1], droop: 0.25, own: (t, s) => [t, s, 0.5, 0.5 + 0.4 * t], paint: (t, s) => new Color(t * 11, Math.abs(s), 1) });
    if (!level) {
      // A tendril that feels for something to hold.
      const coil = (t: number) => new Vector3(-0.072 * t - 0.012 * smooth(0.45, 1, t) * Math.sin(t * 26 + 1), 0.05 * t + 0.012 * smooth(0.45, 1, t) * Math.sin(t * 26), 0.004 + 0.035 * t);
      stem(m, coil, (t) => mix(0.0009, 0.0005, t), 34, 3, (t) => [0, 0, 0.5 * t, 0.7], () => green);
    }
    return m.build();
  },
  colours: { lit: '#5c9347', shade: '#265441', through: '#b4d24c' },
  bitten: true,
  paint: /* glsl */ `${VEINED(0.12, { fine: 3, rib: 0.05 })}
  float leaf = step(0.5, vColor.b);
  base *= 0.88 + 0.2 * stroke(vLocal.xy * 60.0);
  if (!gl_FrontFacing) base = mix(base, vec3(0.5, 0.6, 0.42) * (0.5 + 0.5 * shade), 0.4);
  base = mix(base, vec3(0.7, 0.78, 0.46) * (0.5 + 0.5 * shade), clamp(mid_ * 0.7 + side_ * 0.4, 0.0, 1.0) * leaf);
  ${WORN}
  gone = eaten(vLocal.xy * 1.5, out_, step(0.5, fract(vVary.z * 7.0)));
  base = mix(vec3(0.5, 0.6, 0.3) * (0.5 + 0.5 * shade), base, leaf);
  leafy *= leaf; gone *= leaf; vein *= leaf; wax = 0.45 * leaf;`,
};

const RED = new Color('#d3232e');
const ROSE = new Color('#ee5a4c');
const PALE = new Color('#f6dcc8');

/** Its flower, as wide as a hand: ten long scarlet petals, a ring of threads, and the tall pillar that carries the stamens. The stalk comes from the origin along +y, and it opens to +z. a.x is 0 for what's green. */
export const PASSION_FLOWER: Kind = {
  geometry(level) {
    const m = createMould();
    const green = new Color('#8aa04e');
    const at = new Vector3(0, 0.07, 0.03);
    stem(m, between(new Vector3(), new Vector3(0, 0.05, -0.005), at), (t) => mix(0.0018, 0.004, t ** 4), [5, 3, 1, 1][level], [5, 4, 3, 3][level], () => [0, 0, 0.2, 0.6], () => green);
    const many = [10, 10, 8, 6][level];
    for (let i = 0; i < many; i++) {
      const a = (i / many) * Math.PI * 2;
      const inner = i % 2;
      const long = 0.064 * (inner ? 0.93 : 1);
      const along = new Vector3(Math.cos(a), Math.sin(a), inner ? 0.28 : 0.1);
      blade(m, {
        from: at.clone().add(new Vector3(0, 0, inner * 0.002)), along, face: new Vector3(0, 0, 1), long, wide: 0.0115, outline: (t) => (t <= 0 ? 0.5 : Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * t)) ** 0.6 * (t < 1 ? 1 : 0)),
        rows: [[0, 0.15, 0.35, 0.55, 0.75, 0.9, 1], [0, 0.4, 0.8, 1], [0, 0.5, 1], [0, 1]][level].map((t) => t), across: [[-1, -0.5, 0, 0.5, 1], [-1, 0, 1], [-1, 1], [-1, 1]][level], fold: 0.4, droop: 0.12 + 0.1 * (i % 3), wave: 0.1,
        own: (t, s) => [0.1 + 0.9 * t, s, 0.2 + 0.2 * t, clamp(0.5 + 0.45 * t)], paint: (t) => ROSE.clone().lerp(RED, smooth(0.05, 0.4, t)),
      });
    }
    // The ring of threads, white at the foot.
    const threads = [30, 14, 7, 0][level];
    for (let i = 0; i < threads; i++) {
      const a = (i / threads) * Math.PI * 2 + (i % 2) * 0.05;
      const d = new Vector3(Math.cos(a), Math.sin(a), 0);
      const foot = at.clone().addScaledVector(d, 0.008);
      stem(m, (t) => foot.clone().addScaledVector(d, 0.009 * t).add(new Vector3(0, 0, 0.017 * t)), (t) => 0.0009 * (1 - 0.6 * t) * [1, 1.6, 3][level], 1, 3, (t) => [0.5, 0, 0.2, 0.7 + 0.3 * t], (t) => PALE.clone().lerp(RED, t));
    }
    const pillar = (t: number) => at.clone().add(new Vector3(0, -0.006 * t * t, 0.036 * t));
    stem(m, pillar, (t) => 0.0022 + 0.0016 * smooth(0.8, 1, t), [5, 2, 1, 1][level], [6, 4, 3, 3][level], () => [0, 0, 0.2, 0.8], () => PALE);
    if (level < 3)
      for (let i = 0; i < 8; i++) {
        const style = i > 4;
        const a = style ? i * 2.1 : i * 1.2566;
        const d = new Vector3(Math.cos(a), Math.sin(a), style ? 0.5 : 0.05).multiplyScalar(0.012);
        const from = pillar(style ? 1 : 0.82);
        stem(m, (t) => from.clone().addScaledVector(d, t), (t) => 0.0008 + 0.0016 * smooth(0.75, 1, t), [4, 2, 1][level], [4, 3, 3][level], () => [0, 0, 0.2, 0.9], () => (style ? green : new Color('#e9c766')));
      }
    return m.build();
  },
  colours: { lit: '#ffffff', shade: '#a2808f', through: '#ffd7c4' },
  coloured: true,
  leafy: 0.7,
  paint: /* glsl */ `
  float petal = step(0.05, vA.x), run = vA.y * 3.0;
  vein = ruled(run, 0.2, clamp(fwidth(run) * 1.4, 0.0, 1.0)) * petal * 0.5;
  base *= (0.92 + 0.16 * stroke(vLocal.xy * 140.0)) * (1.0 - 0.1 * vein) * 1.15;`,
};

/** A passion flower that hangs along a path, such as a liana or a limb: a thin green stem, a leaf at every joint to the left and right in turn, and here and there a flower. */
export function passion(random: Random, path: readonly Vector3[], { facing, size = 1, leaves = 20, flowers = 4 }: { facing: number; size?: number; leaves?: number; flowers?: number }): { stems: Stem[]; leaves: Planting[]; flowers: Planting[] } {
  const at = (k: number) => {
    const i = Math.min(path.length - 2, Math.floor(k * (path.length - 1)));
    return path[i].clone().lerp(path[i + 1], k * (path.length - 1) - i);
  };
  const plantings = (many: number, each: (i: number) => { k: number; lean: number; roll: number; big: number }): Planting[] =>
    Array.from({ length: many }, (_, i) => {
      const { k, lean, roll, big } = each(i);
      const p = at(clamp(k, 0.01, 0.99));
      return { at: [p.x, p.y, p.z], turn: new Quaternion().setFromEuler(new Euler(lean, facing + random.between(-0.7, 0.7), roll, 'YXZ')), size: size * big, hue: random.between(-0.3, 0.35), value: random.between(0.88, 1.12), age: random.between(0.1, 0.9) };
    });
  return {
    stems: [{ path, from: 0.006 * size, to: 0.003 * size, sort: 'vine', flex: 0 }],
    leaves: plantings(leaves, (i) => ({ k: (i + random()) / leaves, lean: random.between(0, 0.7), roll: (i % 2 ? 1 : -1) * random.between(0.6, 1.7), big: random.between(0.75, 1.25) })),
    flowers: plantings(flowers, (i) => ({ k: (i + random.between(0.2, 0.8)) / flowers, lean: random.between(0.1, 0.6), roll: random.between(-0.8, 0.8), big: random.between(0.95, 1.25) })),
  };
}
