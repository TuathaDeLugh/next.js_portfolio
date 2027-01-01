import { Color, Vector3 } from 'three';
import type { Kind, Planting } from '../foliage';
import { clamp, createMould, createRandom, mix, type Random, smooth } from '../kit';
import { aim, sheet } from './fig';

/** All the leaves of the fullest rosette. The plainer ones leave some out, so that every detail is the same plant. */
const COUNT = 26;
const KEEP = [
  (_: number) => true,
  (i: number) => i % 3 !== 1,
  (i: number) => i % 2 === 0,
] as const;

/**
 * A whole bromeliad, such as Neoregelia: strap leaves that hold a cup of water, and a heart that flushes crimson and orange before it flowers.
 * It holds on to the bark at the origin and opens along +y. About half a metre across. color.r is how near the heart a leaf is.
 */
export const BROMELIAD: Kind = {
  geometry(level) {
    const detail = Math.max(0, level - 1) as 0 | 1 | 2;
    const m = createMould();
    const random = createRandom(77);
    for (let i = 0; i < COUNT; i++) {
      // 0 in the heart and 1 outside. The same numbers are drawn for a leaf that's left out.
      const k = Math.pow(i / (COUNT - 1), 0.85);
      const yaw = i * 2.39996 + random.between(-0.12, 0.12);
      const start = mix(0.1, 0.62, k) + random.between(-0.04, 0.04);
      const end = mix(0.55, 2.25, Math.pow(k, 0.8)) + random.between(-0.18, 0.18);
      const long = mix(0.17, 0.37, smooth(0, 0.75, k)) * random.between(0.94, 1.06);
      const wide = mix(0.02, 0.0285, k) * [1, 1.15, 1.7][detail];
      const roll = random.between(-0.25, 0.25);
      const tone = random();
      if (!KEEP[detail](i)) continue;

      const out = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const x = new Vector3().crossVectors(new Vector3(0, 1, 0), out).negate();
      const lean = (t: number) => mix(start, end, Math.pow(t, 1.7));
      const steps = 24;
      const spine = [out.clone().multiplyScalar(0.012 + 0.03 * k)];
      for (let j = 0; j < steps; j++) {
        const a = lean((j + 0.5) / steps);
        spine.push(spine[j].clone().addScaledVector(out, (Math.sin(a) * long) / steps).add(new Vector3(0, (Math.cos(a) * long) / steps, 0)));
      }
      const at = (t: number, s: number) => {
        const j = Math.min(steps - 1, Math.floor(clamp(t) * steps));
        const p = spine[j].clone().lerp(spine[j + 1], clamp(t) * steps - j);
        const w = wide * (1 + [0.55, 0.45, 0][detail] * Math.pow(1 - clamp(t / 0.4), 1.5)) * Math.pow(1 - Math.pow(clamp(t), 3.4), 0.9);
        const a = lean(t);
        // Channelled all the way: deep at the foot, where it holds water, and flatter at the tip.
        const up = w * Math.pow(Math.abs(s), 1.6) * mix(0.95, 0.45, t) + w * s * roll * t;
        return p.addScaledVector(x, s * w).addScaledVector(out, -Math.cos(a) * up).add(new Vector3(0, Math.sin(a) * up, 0));
      };
      const heart = new Color(1 - smooth(0.12, 0.72, k), tone, 0);
      sheet(
        m,
        level ? [[0, 0.16, 0.32, 0.47, 0.61, 0.75, 0.89, 1], [0, 0.3, 0.58, 0.8, 1], [0, 0.32, 0.68, 1]][detail] : [0, 0.09, 0.19, 0.3, 0.41, 0.52, 0.63, 0.74, 0.84, 0.92, 0.97, 1],
        !level ? [-1, -0.62, -0.25, 0.25, 0.62, 1] : detail === 2 ? [-1, 1] : [-1, 0, 1],
        at,
        (t, s) => [t, s, 0.55 * Math.pow(t, 1.3) * mix(0.5, 1, k), clamp(mix(0.16, 0.5, smooth(0, 0.3, t)) + 0.4 * smooth(0.2, 0.9, t) + 0.1 * Math.abs(s) + 0.14 * (1 - k))],
        () => heart,
      );
    }
    return m.build();
  },
  colours: { lit: '#7b9d55', shade: '#345f52', through: '#b2c650' },
  leafy: 0.75,
  paint: /* glsl */ `
  float y = abs(vA.y), t = vA.x, heart = vColor.r;
  float streak = noise(vec2(vA.y * 7.0 + vColor.g * 30.0, t * 5.0));
  base *= 0.84 + 0.3 * streak;
  base = mix(base, base * vec3(1.18, 1.12, 0.92), smoothstep(0.3, 0.0, y) * 0.35);
  // Faint pale bands of scales across the back of a leaf, as on many of them.
  float band = smoothstep(0.45, 0.75, noise(vec2(t * 26.0 + vColor.g * 9.0, y * 0.8)));
  base = mix(base, vec3(0.66, 0.74, 0.64) * (0.5 + 0.5 * shade), band * (gl_FrontFacing ? 0.1 : 0.34));
  // The flush starts at the foot of each leaf, and reaches furthest on the youngest.
  float reach = heart * 1.1 + 0.02 + 0.1 * (streak - 0.5);
  float flush = smoothstep(reach, reach - 0.34, t);
  vec3 warm = mix(vec3(0.9, 0.52, 0.22), vec3(0.74, 0.17, 0.19), smoothstep(0.25, 1.0, flush));
  warm = mix(warm, vec3(0.55, 0.1, 0.22), smoothstep(0.35, 0.0, t) * 0.5);
  base = mix(base, warm * (0.45 + 0.6 * shade), smoothstep(0.0, 0.5, flush) * 0.95);
  through = mix(through, warm * vec3(1.15, 1.05, 0.9), smoothstep(0.0, 0.5, flush));
  // Small dark teeth along the margin, and a thorn at the tip.
  float saw = abs(fract(t * 30.0) - 0.5) * 2.0;
  float soft = clamp(fwidth(t * 30.0) * 1.5, 0.0, 1.0);
  float tooth = smoothstep(0.0, 0.06 + soft * 0.2, y - 0.975 + 0.15 * mix(saw, 0.5, soft)) * (1.0 - soft * 0.6);
  base = mix(base, vec3(0.3, 0.16, 0.17), tooth * 0.75);
  through = mix(through, vec3(0.4, 0.18, 0.15), tooth * 0.7);
  base = mix(base, vec3(0.5, 0.18, 0.18), smoothstep(0.93, 1.0, t) * 0.7);
  #ifdef RICH
    float run = vA.y * 7.0 + vColor.g * 5.0;
    vein = ruled(run, 0.3, clamp(fwidth(run) * 1.4, 0.0, 1.0)) * 0.4;
    base *= 1.0 - 0.12 * vein;
  #endif
  wax = 0.6;`,
};

/** A bromeliad on a trunk or a bough, with a few younger ones beside it. `out` is the way the bark faces there; they lean from that towards the light. */
export function bromeliad(
  random: Random,
  { at, out, size = 1, young = 0, hue = 0, value = 1 }: { at: readonly [number, number, number]; out: Vector3; size?: number; young?: number; hue?: number; value?: number },
): Planting[] {
  const normal = out.clone().normalize();
  const level = new Vector3().crossVectors(normal, new Vector3(0, 1, 0));
  if (level.lengthSq() < 1e-4) level.set(1, 0, 0);
  level.normalize();
  const rise = new Vector3().crossVectors(level, normal).normalize();
  return Array.from({ length: 1 + young }, (_, i) => {
    const grown = i ? random.between(0.45, 0.7) : random.between(0.92, 1.08);
    const round = random() * 0.9 + i * 2.5;
    const away = i ? 0.16 * size : 0;
    const from = new Vector3(...at).addScaledVector(level, Math.cos(round) * away).addScaledVector(rise, Math.sin(round) * away);
    const open = normal.clone().addScaledVector(new Vector3(0, 1, 0), random.between(0.5, 0.95)).addScaledVector(level, i ? Math.cos(round) * 0.45 : random.between(-0.15, 0.15));
    return {
      at: [from.x, from.y, from.z] as const,
      turn: aim(open, new Vector3(random.between(-1, 1), 0.1, random.between(-1, 1))),
      size: size * grown,
      hue: clamp(hue + random.between(-0.25, 0.25), -1, 1),
      value: clamp(value * random.between(0.92, 1.1), 0.7, 1.3),
    };
  });
}
