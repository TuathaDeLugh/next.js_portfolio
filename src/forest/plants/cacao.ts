import { Color, Euler, Quaternion, Vector3 } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, mix, type Random, smooth } from '../kit';
import { blade, stem } from './fig';
import { between, oval, plane, swell, VEINED, veined, WORN } from './leafwork';

/** A pod of the cacao tree (Theobroma cacao), which flowers and fruits straight out of its bark. It hangs from the origin and is 0.22 m long. Green at a hue below 0, and ripening to orange above it. color.r is 1 for the pod, and color.g how deep in a furrow. */
export const CACAO: Kind = {
  geometry(level) {
    const m = createMould();
    const top = new Vector3(0, -0.02, 0.075);
    const wood = new Color(0, 0, 0);
    stem(m, between(new Vector3(0, 0, -0.01), new Vector3(0, 0.012, 0.05), top), () => 0.0065, [5, 3, 2, 1][level], [7, 4, 3, 3][level], () => [0, 0, 0, 0.5], () => wood);
    const [rows, sides] = [[18, 40], [7, 10], [5, 6], [3, 4]][level];
    const axis = new Vector3(0, -1, 0.14).normalize();
    const u = new Vector3(1, 0, 0);
    const v = new Vector3().crossVectors(axis, u);
    const radius = (t: number) => 0.0475 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * 0.985 + 0.008), 0.74)), 0.72) * (1 - 0.32 * t * t);
    let before: number[] = [];
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const row = Array.from({ length: sides + 1 }, (_, s) => {
        const a = (s / sides) * Math.PI * 2;
        // Ten furrows in pairs, and warts between them.
        const furrow = level > 1 ? 0 : 0.5 - 0.5 * Math.cos(a * 10) * 0.6 - 0.2 * Math.cos(a * 5);
        const wart = level ? 0 : 0.035 * Math.sin(a * 23 + t * 31) * Math.sin(t * 57 + a * 7);
        const r = radius(t) * (1 - 0.13 * furrow + wart);
        const d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        const p = top.clone().addScaledVector(axis, 0.2 * t + 0.012 * t ** 6).addScaledVector(d, r);
        const lean = (radius(Math.min(1, t + 0.03)) - radius(Math.max(0, t - 0.03))) / 0.012;
        const side = level > 1 ? 0 : Math.sin(a * 10) * 0.5;
        const n = d.clone().addScaledVector(new Vector3().crossVectors(axis, d), -side).addScaledVector(axis, -lean).normalize();
        return m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], new Color(1, furrow, 0), [t, Math.cos(a), 0, clamp(0.85 - 0.45 * furrow)]);
      });
      for (let s = 1; s < before.length; s++) m.face(before[s], before[s - 1], row[s - 1], row[s]);
      before = row;
    }
    // Tiny pale flowers on the bark beside it.
    if (!level)
      for (let i = 0; i < 5; i++) {
        const foot = new Vector3((i % 2 ? 1 : -1) * (0.02 + 0.012 * i), 0.03 - 0.02 * i, 0.004);
        for (let k = 0; k < 5; k++) {
          const a = k * 1.2566 + i;
          blade(m, { from: foot.clone().add(new Vector3(0, 0, 0.014)), along: new Vector3(Math.cos(a), Math.sin(a), 0.5), face: new Vector3(0, 0, 1), long: 0.012, wide: 0.003, outline: (t) => Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)), rows: [0, 0.6, 1], across: [-1, 1], own: () => [0, 0, 0, 0.9], paint: () => new Color(0, 0, 1) });
        }
        stem(m, (t) => foot.clone().add(new Vector3(0, 0, 0.014 * t)), () => 0.0008, 1, 3, () => [0, 0, 0, 0.7], () => new Color(0, 0, 1));
      }
    return m.build();
  },
  colours: { lit: '#e0a23c', shade: '#7d5a34', through: '#e0a23c' },
  leafy: 0.1,
  paint: /* glsl */ `
  float pod = vColor.r, flower = vColor.b;
  vec3 unripe = vec3(0.56, 0.62, 0.3) * (0.5 + 0.5 * shade), rusty = vec3(0.72, 0.3, 0.2) * (0.5 + 0.5 * shade);
  float ripe = smoothstep(-0.5, 0.5, vVary.x + (noise(vLocal.xy * 24.0) - 0.5) * 0.7 - 0.3 * vColor.g);
  base = mix(unripe, base, ripe);
  base = mix(base, rusty, smoothstep(0.5, 0.75, noise(vLocal.xy * vec2(30.0, 11.0) + 4.0)) * 0.5);
  base *= 0.86 + 0.24 * noise(vLocal.xy * 170.0);
  base = mix(vec3(0.45, 0.36, 0.27), base, pod);
  base = mix(base, vec3(0.98, 0.92, 0.84), flower);
  wax = 0.45 * pod;`,
};

/** One big drooping leaf of the cacao, 0.34 m long. Young ones hang limp and bronze. It grows from the origin along +y with its face to +z. */
export const CACAO_LEAF: Kind = {
  geometry(level) {
    const m = createMould();
    const foot = new Vector3(0, 0.03, 0.006);
    stem(m, between(new Vector3(), new Vector3(0, 0.02, 0), foot), () => 0.003, [3, 1, 1, 1][level], [5, 3, 3, 3][level], () => [0, 0, 0.1, 0.5], () => new Color(0, 0, 0));
    const long = 0.31;
    if (level < 2)
      veined(m, {
        ...oval({ long, wide: 0.058, full: 0.56, tip: 0.22 }), veins: 10, rows: [3, 1][level], across: [[0, 0.15, 0.42, 0.72, 1], [0, 1]][level], sweep: 0.22,
        place: plane(foot, new Vector3(0, 1, 0.1), new Vector3(0, 0, 1), { long, droop: 0.95 }),
        lift: (u, s, side, x) => 0.35 * x - 2.4 * x * x + 0.004 * swell(u * 10) * smooth(0, 0.2, s) * smooth(1, 0.7, s) + 0.005 * s * s * Math.sin(u * 17 + side * 2),
        own: (u, s, side, _, y) => [clamp(y / long), side * s, 0.15 + 0.6 * u * u, clamp(0.45 + 0.3 * s + 0.2 * u)], tone: 1,
      });
    else blade(m, { from: new Vector3(), along: new Vector3(0, 1, 0.1), face: new Vector3(0, 0, 1), long: long + 0.03, wide: 0.05, outline: (t) => (t > 0 && t < 1 ? 1 : 0), rows: level === 2 ? [0, 0.3, 0.75, 1] : [0, 0.5, 1], across: [-1, 1], droop: 0.75, own: (t, s) => [t, s, 0.6 * t, 0.5 + 0.3 * t], paint: (t, s) => new Color(t * 10, Math.abs(s), 1) });
    return m.build();
  },
  colours: { lit: '#4f8b48', shade: '#22503f', through: '#a6c84a' },
  bitten: true,
  paint: /* glsl */ `${VEINED(0.13, { fine: 4, rib: 0.07 })}
  float leaf = step(0.5, vColor.b), young = smoothstep(0.3, 0.1, vVary.w);
  base = mix(base, vec3(0.74, 0.46, 0.32) * (0.5 + 0.5 * shade), young * 0.75);
  through = mix(through, vec3(0.92, 0.55, 0.3), young * 0.7);
  base *= 0.86 + 0.24 * stroke(vLocal.xy * 40.0);
  if (!gl_FrontFacing) base = mix(base, vec3(0.5, 0.6, 0.44) * (0.5 + 0.5 * shade), 0.4);
  base = mix(base, vec3(0.72, 0.78, 0.5) * (0.5 + 0.5 * shade), clamp(mid_ * 0.8 + side_ * 0.35, 0.0, 1.0));
  ${WORN}
  gone = eaten(vLocal.xy, out_, smoothstep(0.4, 1.0, vVary.w));
  base = mix(vec3(0.42, 0.36, 0.24), base, leaf);
  leafy *= leaf; gone *= leaf; vein *= leaf; wax = 0.7 * leaf;`,
};

/** A few pods along the near side of a stem. `bark` says where the bark is at a height, and which way it looks. */
export const pods = (random: Random, bark: (y: number, yaw: number) => Vector3, { from, to, count, facing, size = 1 }: { from: number; to: number; count: number; facing: number; size?: number }): Planting[] =>
  Array.from({ length: count }, (_, i) => {
    const yaw = facing + random.between(-1.25, 1.25);
    const at = bark(mix(from, to, (i + random.between(0.2, 0.8)) / count), yaw);
    return { at: [at.x, at.y, at.z], turn: new Quaternion().setFromEuler(new Euler(0, yaw, random.between(-0.12, 0.12), 'YXZ')), size: size * random.between(0.7, 1.2), hue: clamp(random.between(-0.9, 0.9), -1, 1), value: random.between(0.92, 1.1) };
  });
