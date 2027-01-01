import { Color, Vector3 } from 'three';
import type { Kind } from '../foliage';
import { clamp, createMould, createRandom, mix, smooth } from '../kit';
import { createBow, move, settle, stalk, type V3 } from './fern';
import { stem } from './fig';

const LONG = 2.6;
const BARE = 0.12;
const RACHIS = createBow([0, 0, 0], LONG, (t) => 0.05 + 1.32 * Math.pow(t, 1.5));

/** One feather leaf of a palm such as Euterpe or Attalea, 2.6 m along its rib. Plant a crown of them with `rosette`. */
export const PALM: Kind = {
  geometry(level) {
    const detail = Math.max(0, level - 1) as 0 | 1 | 2;
    const m = createMould();
    const random = createRandom(95);
    const freely = (t: number) => 0.8 * Math.pow(t, 1.4);
    stalk(m, RACHIS, {
      rings: level ? [10, 6, 4][detail] : 22,
      sides: level ? [3, 2, 2][detail] : 7,
      to: 0.985,
      thick: (t) => (mix(0.021, 0.0035, Math.pow(t, 0.75)) + 0.006 * smooth(0.07, 0, t)) * [1, 1, 1.3][detail],
      own: (t) => [t, 0, freely(t), 0.3 + 0.6 * smooth(0, 0.4, t)],
    });
    const pairs = [39, 38, 16][detail];
    for (let i = 0; i < pairs; i++)
      for (const side of [-1, 1]) {
        const k = clamp((i + 0.5 + side * 0.17 + (random() - 0.5) * 0.7) / pairs);
        const t = mix(BARE, 0.985, k);
        const chance = random();
        const kinked = chance > 0.965;
        const long = 0.82 * (0.5 + 0.5 * smooth(0, 0.28, k)) * mix(1, 0.3, Math.pow(k, 2.3)) * random.between(0.88, 1.08);
        const broad = (0.0225 * (0.72 + 0.28 * smooth(0, 0.3, k)) * mix(1, 0.6, k * k) * (0.9 + 0.2 * random())) * [1, 1.1, 2.3][detail];
        const angle = mix(1.35, 0.42, Math.pow(k, 1.25)) + (random() - 0.5) * 0.24;
        const lift = random.between(0.05, 0.42);
        const weight = kinked ? 2.6 : random.between(1.1, 2.1) * mix(1, 0.7, k);
        if (chance < 0.03) continue;
        const [T, N] = [RACHIS.along(t), RACHIS.up(t)];
        // Straight down for a frond that leans out of its crown as most do.
        const down: V3 = [0, -0.5 - N[1] * 0.3, 0.6 - N[2] * 0.3];
        const path: { at: V3; go: V3 }[] = [];
        let at = RACHIS.at(t);
        const steps = 12;
        for (let s = 0; s <= steps; s++) {
          const v = s / steps;
          const go = move([0, 0, 0], [[1, 0, 0], side * Math.sin(angle)], [T, Math.cos(angle)], [N, lift], [down, weight * Math.pow(v, 1.25)]);
          const l = Math.hypot(...go);
          const unit: V3 = [go[0] / l, go[1] / l, go[2] / l];
          path.push({ at, go: unit });
          at = move(at, [unit, long / steps]);
        }
        const corner = (v: number, w: number) => {
          const { at: p, go } = path[Math.round(v * steps)];
          // Across the blade: square to where it runs, as flat as the leaf allows.
          const flat: V3 = [N[1] * go[2] - N[2] * go[1], N[2] * go[0], -N[1] * go[0]];
          const l = Math.hypot(...flat) || 1;
          const over: V3 = [(flat[1] * go[2] - flat[2] * go[1]) / l, (flat[2] * go[0] - flat[0] * go[2]) / l, (flat[0] * go[1] - flat[1] * go[0]) / l];
          const sky = over[1] * N[1] + over[2] * N[2] < 0 ? -1 : 1;
          const n: V3 = [over[0] * sky, over[1] * sky, over[2] * sky];
          return m.corner(
            // Folded along the middle like a roof.
            move(p, [flat, (w * broad) / l], [n, -Math.abs(w) * broad * 0.55]),
            n,
            new Color().setRGB(w, v, 0),
            [t, side * v, clamp(freely(t) + 0.34 * v * v), clamp(0.36 + 0.5 * smooth(0, 0.45, v) + 0.12 * t - (w ? 0 : 0.14) * (1 - v))],
          );
        };
        if (!level) {
          // Narrow where it leaves the rib, broad soon after, and drawn out into a long thread.
          const outline = [0.3, 0.86, 1, 1, 0.97, 0.9, 0.8, 0.68, 0.54, 0.36, 0.2, 0.07, 0];
          let before: number[] = [];
          for (const s of [0, 1, 2, 4, 6, 8, 10, 11, 12]) {
            const w = outline[s];
            const row = w ? [-1, 0, 1].map((c) => corner(s / steps, c * w)) : [corner(1, 0)];
            if (row.length > 1) for (let c = 1; c < before.length; c++) m.face(before[c - 1], before[c], row[c], row[c - 1]);
            else for (let c = 1; c < before.length; c++) m.face(before[c - 1], before[c], row[0]);
            before = row;
          }
        } else if (detail === 2) m.face(corner(0, -1), corner(1, 0), corner(0, 1));
        else if (detail === 1) {
          const [a, b, c, d] = [corner(0, 0), corner(0.42, -1), corner(0.42, 1), corner(1, 0)];
          m.face(a, b, c);
          m.face(b, d, c);
        } else {
          const a = corner(0, 0);
          const [b, c, d] = [-1, 0, 1].map((w) => corner(0.33, w));
          const [e, f] = [-0.78, 0.78].map((w) => corner(0.67, w));
          const g = corner(1, 0);
          m.face(a, b, c);
          m.face(a, c, d);
          m.face(b, e, c);
          m.face(c, e, f);
          m.face(c, f, d);
          m.face(e, g, f);
        }
      }
    return settle(m, 0.3);
  },
  colours: { lit: '#5d9649', shade: '#1d4c40', through: '#b9cf52' },
  paint: /* glsl */ `
  float stem = step(0.5, vColor.z);
  float fold = smoothstep(0.3, 0.0, abs(vColor.x));
  base *= 0.9 + 0.2 * noise(vec2(vA.x * 46.0, vA.y * 2.0));
  base = mix(base, base * vec3(1.28, 1.24, 1.05), fold * 0.5 * (1.0 - stem));
  vein = fold * 0.4 * (1.0 - stem);
  #ifdef RICH
    // Each leaflet has its own run of parallel veins, and some are darker than their neighbours.
    float run = vColor.x * 3.5, soft = clamp(fwidth(run) * 1.4, 0.0, 1.0);
    vein = max(vein, ruled(run, 0.3, soft) * 0.45 * (1.0 - stem));
    base *= 0.86 + 0.28 * noise(vec2(vA.x * 90.0, 8.0 * sign(vA.y)));
  #endif
  wax = 0.5 * (1.0 - stem);
  // Old sun and insects: the very ends are dry.
  float dry = smoothstep(0.9, 1.02, vColor.y + (0.1 + 0.25 * smoothstep(0.6, 1.0, vVary.w)) * noise(vec2(vA.x * 70.0, 3.0))) * (1.0 - stem);
  base = mix(base, vec3(0.6, 0.47, 0.27), dry * 0.75);
  through = mix(through, vec3(0.7, 0.48, 0.2), dry * 0.6);
  base = mix(base, mix(vec3(0.46, 0.55, 0.32), vec3(0.64, 0.7, 0.38), smoothstep(0.03, 0.35, vA.x)), stem);
  leafy *= 1.0 - stem;`,
};

/** The fan leaf: the length of its stalk, and the radius of its blade. */
const HOLD = createBow([0, 0, 0], 0.7, (t) => 0.06 + 0.42 * t * t);
const FAN_WIDE = 0.44;
const FAN_PLANE = createBow(HOLD.at(1), FAN_WIDE, (t) => 1.86 + 0.4 * t);

/** One round fan leaf on its stalk, like the palms of the Amazon's shade (Itaya, Chelyocarpus): pleated, and cut from the edge into wedges. */
export const FAN: Kind = {
  geometry(level) {
    const detail = Math.max(0, level - 1) as 0 | 1 | 2;
    const m = createMould();
    const random = createRandom(18);
    stalk(m, HOLD, {
      rings: level ? [6, 3, 2][detail] : 12,
      sides: level ? [4, 3, 3][detail] : 7,
      thick: (t) => mix(0.0125, 0.0075, t),
      own: (t) => [t, 0, 0.22 * t * t, 0.3 + 0.35 * t],
    });
    // Wedges of several folds each, with deep cuts between some and shallow ones between others.
    const folds = [2, 3, 2, 3, 3, 2, 2, 3, 3, 2, 3, 2, 3, 2, 2];
    const all = folds.reduce((a, b) => a + b, 0);
    const open = 2.78;
    let gone = 0;
    const wedges = folds.map((n) => {
      const from = mix(-open, open, gone / all);
      gone += n;
      return { n, from, to: mix(-open, open, gone / all), cut: random.between(0.34, 0.62), sag: random.between(-0.06, 0.03), long: random.between(0.94, 1.05) };
    });
    wedges.forEach(({ n, from, to, cut, sag, long }, w) => {
      const next = wedges[w + 1]?.cut ?? 0.2;
      const cells = [n * 2, n, 1][detail];
      const corner = (c: number, r: number, end = 0) => {
        const u = c / cells;
        // Past the cuts each wedge draws in a little from its neighbours.
        const gap = [0.022, 0.026, 0.045][detail] * (u < 0.5 ? smooth(cut - 0.1, 1, r) * (1 - 2 * u) : -smooth(next - 0.1, 1, r) * (2 * u - 1));
        const turn = mix(from, to, u) + gap;
        const round = (0.86 + 0.18 * Math.pow(Math.cos(turn / 2), 2)) * long;
        const reach = (r + end) * round;
        const [x, y] = [Math.sin(turn) * reach * FAN_WIDE, Math.cos(turn) * reach];
        const N = FAN_PLANE.up(Math.max(0, y));
        const ridge = detail === 0 ? (c % 2 ? 1 : -1) : 0;
        // The ends hang a little, each by itself.
        const loose = level ? 0 : -0.05 * Math.pow(smooth(0.6, 1, r), 2) * (0.5 + Math.abs(Math.sin(w * 2.3 + u * 4)));
        const high = ridge * 0.0125 * Math.pow(r, 0.7) + 0.05 * r - 0.1 * r * r + sag * smooth(cut, 1.1, r) * 1.2 + loose;
        const fold = detail === 0 ? (c % 2 ? 1 : 0) : detail === 1 ? c : c * n;
        return m.corner(
          move(FAN_PLANE.at(y), [[1, 0, 0], x], [N, high]),
          N,
          new Color().setRGB(detail === 0 ? fold : fold * 2, r, 0),
          [r, turn / open, clamp(0.22 + 0.36 * r * r), clamp(0.42 + 0.46 * smooth(0, 0.7, r) + (detail === 0 ? ridge * 0.1 : 0))],
        );
      };
      const rows = level ? [[0.015, 0.38, 0.72, 0.97], [0.015, 0.55, 0.97], [0.0, 0.98]][detail] : [0.012, 0.12, 0.26, 0.4, 0.53, 0.65, 0.76, 0.86, 0.94];
      const teeth = level ? [0.045, -0.015] : [0.075, -0.03];
      let before: number[] = [];
      rows.forEach((r, i) => {
        // The ends of the folds stick out as short teeth.
        const row = Array.from({ length: cells + 1 }, (_, c) => corner(c, r, detail === 0 && i === rows.length - 1 ? teeth[c % 2 ? 0 : 1] * (level ? 1 : 0.6 + 0.8 * Math.abs(Math.sin(c * 5.1 + w * 3))) : 0));
        if (i) for (let c = 0; c < cells; c++) m.face(before[c], before[c + 1], row[c + 1], row[c]);
        before = row;
      });
    });
    return settle(m, 0.2);
  },
  colours: { lit: '#5a9a50', shade: '#1b4b40', through: '#b4cf4c' },
  paint: /* glsl */ `
  float stem = step(0.5, vColor.z);
  // vColor.x is 0 in a valley and 1 on a ridge, whether the folds are real or only painted.
  float fold = abs(fract(vColor.x * 0.5) * 2.0 - 1.0);
  fold = 1.0 - fold;
  base *= 0.74 + 0.42 * smoothstep(0.0, 0.9, fold) + 0.08 * (noise(vec2(vA.y * 60.0, vA.x * 3.0)) - 0.5);
  through *= 0.78 + 0.3 * fold;
  vein = (1.0 - smoothstep(0.0, 0.25, fold)) * 0.7 * (1.0 - stem);
  wax = 0.45 * (1.0 - stem);
  base = mix(base, vec3(0.68, 0.76, 0.42), smoothstep(0.14, 0.02, vColor.y) * 0.6 * (1.0 - stem));
  if (!gl_FrontFacing) base = mix(base, vec3(0.55, 0.64, 0.52), 0.35);
  base = mix(base, vec3(0.57, 0.52, 0.3), smoothstep(0.95, 1.03, vColor.y + 0.07 * noise(vec2(vA.y * 40.0, 1.0))) * 0.55 * (1.0 - stem));
  base = mix(base, mix(vec3(0.45, 0.4, 0.25), vec3(0.54, 0.64, 0.36), vA.x), stem);
  leafy *= 1.0 - stem;`,
};

/**
 * The top of a slender palm (Euterpe), where its leaves begin: a smooth green shaft of sheaths, and under it the brushes that hold its dark
 * fruits. The foot of the crown is at the origin, and the trunk comes up along +y. 1.5 m high for a crown of size 1. color.b is 1 for a fruit.
 */
export const HEART: Kind = {
  geometry(level) {
    const m = createMould();
    const random = createRandom(23);
    const green = new Color(0, 0, 0);
    const sheath = (t: number): [number, number, number, number] => [t, 0, 0, 0.4 + 0.4 * t];
    stem(m, (t) => new Vector3(0, mix(-0.42, 0.09, t), 0), (t) => 0.05 + 0.019 * Math.sin(Math.PI * clamp(0.12 + 0.62 * (1 - t))) - 0.02 * smooth(0.8, 1, t), [12, 5, 3, 2][level], [12, 7, 5, 4][level], sheath, () => green);
    const brushes = [3, 2, 2, 1][level];
    for (let b = 0; b < brushes; b++) {
      const yaw = b * 2.3 + 0.4;
      const out = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const foot = out.clone().multiplyScalar(0.02).setY(-0.42);
      const arm = (t: number) => foot.clone().addScaledVector(out, 0.19 * t).add(new Vector3(0, 0.03 * t - 0.05 * t * t, 0));
      stem(m, arm, (t) => mix(0.016, 0.007, t), [5, 2, 1, 1][level], [6, 4, 3, 3][level], () => [0, 0, 0.05, 0.5], () => new Color(1, 0, 0));
      for (let i = 0; i < [12, 7, 4, 3][level]; i++) {
        const t = random.between(0.25, 1);
        const from = arm(t);
        const a = yaw + random.between(-1.1, 1.1);
        const long = random.between(0.25, 0.48);
        const hang = (k: number) => from.clone().add(new Vector3(Math.sin(a) * long * 0.45 * (1 - (1 - k) ** 2), -long * k * k * 0.95, Math.cos(a) * long * 0.45 * (1 - (1 - k) ** 2)));
        const own = (k: number): [number, number, number, number] => [k, 0, 0.25 * k, 0.5 + 0.3 * k];
        stem(m, hang, () => 0.0032 * [1, 1.5, 2.4, 4][level], [5, 2, 1, 1][level], 3, own, () => new Color(1, 0, 0));
        for (let f = 0; f < [7, 4, 0, 0][level]; f++) {
          const k = (f + 1.2) / 8.2;
          const p = hang(level ? k * 1.75 : k).add(new Vector3(random.between(-0.008, 0.008), 0, random.between(-0.008, 0.008)));
          const r = level ? 0.011 : 0.0085;
          stem(m, (q) => p.clone().add(new Vector3(0, mix(-r, r, q), 0)), (q) => r * Math.sqrt(Math.max(0.03, 1 - (2 * q - 1) ** 2)), [0.02, 0.5, 0.98], level ? 5 : 4, () => own(k), () => new Color(1, random(), 1));
        }
      }
    }
    return m.build();
  },
  colours: { lit: '#7fa85a', shade: '#3f6b50', through: '#7fa85a' },
  leafy: 0,
  paint: /* glsl */ `
  float brush = step(0.5, vColor.r), fruit = step(0.5, vColor.b);
  // Old sheaths leave a pale line round the shaft where they let go.
  base *= 0.9 + 0.2 * noise(vec2(vLocal.y * 9.0, atan(vLocal.z, vLocal.x) * 3.0));
  base = mix(base, vec3(0.72, 0.5, 0.3), smoothstep(0.16, 0.0, vA.x) * (1.0 - brush) * 0.8);
  base = mix(base, vec3(0.78, 0.62, 0.36) * (0.5 + 0.5 * shade), brush);
  base = mix(base, mix(vec3(0.38, 0.22, 0.34), vec3(0.56, 0.62, 0.32), step(0.66, vColor.g)) * (0.6 + 0.5 * shade), fruit);
  wax = 0.5 * (1.0 - brush) + 0.5 * fruit;`,
};
