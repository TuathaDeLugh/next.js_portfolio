import { CatmullRomCurve3, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Sphere, Vector3 } from 'three';
import { type Air, createMould, createPaint, createRandom, mix, type Part } from './kit';
import { hills, patch, pipe, type Point } from './patch';
import { BOUGH, outside, YAW } from './places';

/**
 * Seed pods of the pink cedar, Cedrela fissilis, a cousin of the mahoganies. They hang on woody stalks and split from the tip into five
 * valves. Inside, winged seeds are packed round a column with five ridges.
 */
export interface Pods extends Part {
  /** `at` is the middle of the pod, and its stalk goes straight up to the height `hangFrom`, where a twig holds it. It can be called on every frame. */
  place(which: number, at: Vector3, size: number, hangFrom: number): void;
  /** 0 is shut and 1 is wide open. It eases there. */
  open(which: number, amount: number): void;
  /** Gives it a push. */
  shake(which: number): void;
  /** Where its middle is now. Only for reading. */
  at(which: number): Vector3;
}

const VALVES = 5;
/** Half the angle that one valve covers. */
const HALF = Math.PI / VALVES;
/** How tall a pod is, and how wide the stalk is where the valves are hinged. */
const TALL = 0.78;
const STALK = 0.034;
const TOP = TALL / 2;

// The back of a valve is a line that starts outwards at the stalk, runs down and comes in again at the tip. Only its direction is
// written down. The same numbers go into the shader, which adds the opening to that direction, so a valve bends and never stretches.
const WIDEST = 0.58;
const START = 1.08;
const SHOULDER = 1.75;
const POINT = 1.2;
const STEPS = 16;
/** Where the back of a closed valve has got to, out from the middle and down from the hinge, for a valve one metre long. */
function back(u: number, taper: number) {
  let [out, down] = [0, 0];
  for (let i = 0; i < STEPS; i++) {
    const q = heading((u * (i + 0.5)) / STEPS, taper);
    out += (Math.sin(q) * u) / STEPS;
    down += (Math.cos(q) * u) / STEPS;
  }
  return { out, down };
}
const heading = (u: number, taper: number) => (u < WIDEST ? START * (1 - u / WIDEST) ** SHOULDER : -POINT * ((u - WIDEST) / (1 - WIDEST)) ** taper);

/** How sharply the tip comes in, and how long a valve is, so that all five tips meet in one point. */
export const HULL = (() => {
  let [low, high] = [0.3, 6];
  for (let i = 0; i < 40; i++) {
    const taper = (low + high) / 2;
    const { out, down } = back(1, taper);
    if ((out * TALL) / down + STALK < 0) low = taper;
    else high = taper;
  }
  return { taper: low, long: TALL / back(1, low).down };
})();

/** The outside of a closed pod: how far from its middle line, how high, and which way it runs. */
export function hull(u: number) {
  const { out, down } = back(u, HULL.taper);
  return { r: Math.max(0, STALK + out * HULL.long), y: TOP - down * HULL.long, turn: heading(u, HULL.taper) };
}
const HULL_AT = Array.from({ length: 101 }, (_, i) => hull(i / 100));
/** How far the inside of a closed pod reaches at a height. */
function roomAt(y: number) {
  const i = HULL_AT.findIndex((h) => h.y <= y);
  return Math.max(0, (i < 0 ? 0 : HULL_AT[i].r) - 0.04);
}

/** What a corner belongs to. */
const KIND = { stalk: 0, rind: 1, flesh: 2, seed: 3, leaf: 4, cut: 5, flyer: 6, twig: 7 } as const;
/** How finely each level is made: corners along and across a valve, inside it, and so on. */
const FINE = {
  plain: { along: 11, across: 4, inside: 2, edge: 1, core: [4, 10], rows: 4, seed: [3, 1], stalk: [6, 5], twig: [7, 5], leaves: 5, pairs: 6, leaflet: [3, 1] },
  rich: { along: 76, across: 26, inside: 14, edge: 4, core: [44, 60], rows: 6, seed: [12, 6], stalk: [34, 14], twig: [40, 14], leaves: 11, pairs: 11, leaflet: [9, 2] },
} as const;

/**
 * One pod, shut, with its stalk from 0 to 1, the twig that holds it and the leaves on that. `a` is how far along, how far across, what it
 * is, and which valve, or chance, or how freely a leaf moves. `color` is the place a seed turns round, or where on the twig a leaf sits.
 */
function podShape(quality: Air['quality']) {
  const fine = FINE[quality];
  const rich = quality === 'rich';
  const m = createMould();
  const random = createRandom(41);

  /** The woody rind: long low ridges, warts, and cracks that run with the grain. */
  const bumps = (u: number, v: number, i: number) => {
    if (!rich) return 0;
    const crack = Math.abs(hills(v * 3.4 + i * 9.1 + 0.5 * hills(u * 6, v * 2, i), u * 2.6, i) - 0.5);
    const calm = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.5;
    return calm * (0.013 * (hills(v * 2.2 + i * 5.3, u * 5, 1) - 0.5) + 0.007 * (hills(v * 7 + i * 3.7, u * 15, 2) - 0.5) - 0.0075 * Math.max(0, 1 - crack / 0.035) * (1 - 0.6 * v ** 8));
  };
  for (let i = 0; i < VALVES; i++) {
    // The gap between two valves is in front, so that the seeds can be seen.
    const middle = Math.PI / 2 + (i * 2 + 1) * HALF;
    const skin = (v: number, u: number, deep: number): Point => {
      const { r, y, turn } = hull(u);
      // The seam wanders a little, and the valve beside it wanders with it.
      const seam = rich ? 0.035 * (hills(u * 9, 4.2, i + (v > 0 ? 1 : 0)) - 0.5) * Math.sin(Math.PI * u) : 0;
      const angle = middle + (v + seam * v ** 6) * HALF;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      // Inside, two shallow beds where the seeds lay, and a low ridge between them.
      const bed = rich ? 0.006 * Math.cos(v * Math.PI * 2.1) * Math.sin(Math.PI * u) : 0;
      const wall = 0.012 + 0.026 * Math.sqrt(Math.sin(Math.PI * Math.min(1, u * 0.96 + 0.02))) * (1 - 0.35 * v ** 4) + bed;
      const thick = deep * wall - (1 - deep) * bumps(u, v, i);
      // Each valve is a little rounder than the whole, which is what makes a seam.
      const wide = Math.max(0, r * (1 - (rich ? 0.055 : 0.035) * Math.abs(v) ** 5) - thick * Math.cos(turn));
      return [c * wide, y - thick * Math.sin(turn), s * wide];
    };
    // Closer together at the tip, where it turns most.
    const down = (j: number) => 1 - (1 - j / fine.along) ** 1.12;
    const over = (k: number, n: number) => (rich ? Math.sin(((2 * k) / n - 1) * 1.35) / Math.sin(1.35) : (2 * k) / n - 1);
    patch(m, fine.along, fine.across, (j, k) => skin(over(k, fine.across), down(j), 0), (j, k) => [down(j), over(k, fine.across), KIND.rind, i]);
    patch(m, fine.along, fine.inside, (j, k) => skin(over(k, fine.inside), down(j), 1), (j, k) => [down(j), over(k, fine.inside), KIND.flesh, i], { flip: true });
    // The cut edges, between the rind and the inside.
    for (const v of [-1, 1])
      patch(
        m,
        fine.along,
        fine.edge,
        (j, k) => {
          const p = skin(v, down(j), k / fine.edge);
          // It tore where it was weakest, so it isn't quite flat.
          const out = k % fine.edge ? 0.004 * (hills(j * 0.7, k * 1.7, i) - 0.2) * v : 0;
          return [p[0] - Math.sin(middle + v * HALF) * out, p[1], p[2] + Math.cos(middle + v * HALF) * out];
        },
        (j, k) => [down(j), 1 - k / fine.edge, KIND.cut, i],
        { flip: v < 0 },
      );
  }

  // The column in the middle, with a ridge for every seam.
  {
    const [rows, sides] = fine.core;
    const from = TOP - 0.02;
    const to = -0.285;
    patch(
      m,
      rows,
      sides,
      (j, k) => {
        const t = j / rows;
        const y = mix(from, to, t);
        const angle = (k / sides) * Math.PI * 2;
        const ridge = Math.max(0, Math.cos((angle - Math.PI / 2) * VALVES)) ** (rich ? 2.5 : 1);
        const reach = t >= 1 ? 0.002 : Math.min(roomAt(y), (0.05 - 0.018 * t) * (1 - t ** 14) + ridge * 0.055 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)));
        const r = reach * (1 + (rich ? 0.09 * (hills(k * 1.3, t * 24) - 0.5) : 0));
        return [Math.cos(angle) * r, y, Math.sin(angle) * r];
      },
      (j, k) => [j / rows, Math.max(0, Math.cos(((k / sides) * Math.PI * 2 - Math.PI / 2) * VALVES)), KIND.flesh, 9],
      { round: true },
    );
  }

  // The seeds: a body at the bottom and one thin wing that points up. They lie on one another like slates.
  const LONG = 0.31;
  const pivot = new Color();
  for (let i = 0; i < VALVES; i++)
    for (let row = 0; row < fine.rows; row++)
      for (const side of [-1, 1]) {
        const own = random();
        const level = row / (fine.rows - 1);
        const angle = Math.PI / 2 + (i * 2 + 1) * HALF + side * 0.26 + random.between(-0.035, 0.035);
        const lean = random.between(-0.1, 0.1);
        const from = mix(-0.262, -0.055, level) + (side > 0 ? 0.017 : 0) + random.between(-0.006, 0.006);
        const layer = (fine.rows - 1 - row) * (0.06 / fine.rows) + (side > 0 ? 0.004 : 0);
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const long = LONG * random.between(0.93, 1.04);
        const out = (t: number) => Math.max(0.03, Math.min(0.066 + 0.07 * level, roomAt(from + t * long) - layer - 0.008));
        const [up, across] = fine.seed;
        // Two of the outer ones in front let go when the pod opens.
        const flies = row === fine.rows - 2 && ((i === 0 && side < 0) || (i === VALVES - 1 && side > 0));
        pivot.setRGB(c * out(0.1), from + 0.1 * long, s * out(0.1));
        patch(
          m,
          up,
          across,
          (j, k) => {
            const t = rich ? j / up : [0, 0.24, 0.72, 1][j];
            const v = (2 * k) / across - 1;
            const nut = Math.max(0, 1 - ((t - 0.13) / 0.15) ** 2);
            const wing = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.1) / 0.9) ** 0.8 * 0.93)) ** 0.5;
            const half = Math.max(0.027 * Math.sqrt(nut), t > 0.12 ? 0.054 * wing * (rich ? 1 : 1.1) : 0.004);
            const x = v * half + Math.sin(lean) * (t - 0.1) * long + 0.008 * Math.sin(t * 3 + own * 6);
            const r = out(t) + 0.0065 * Math.sqrt(nut) * (1 - v * v) + (rich ? 0.0035 * Math.sin(v * 5 + t * 9 + own * 20) * t : 0);
            return [c * r - s * x, from + t * long, s * r + c * x];
          },
          (j, k) => [rich ? j / up : [0, 0.24, 0.72, 1][j], (2 * k) / across - 1, flies ? KIND.flyer : KIND.seed, flies ? (i ? 0.25 : 0.75) : row + own * 0.99],
          { flip: true, paint: pivot },
        );
      }

  // The stalk. Its height is only known once it hangs somewhere, so here it's one metre tall. It swells where the valves are hinged.
  {
    const [rows, sides] = fine.stalk;
    const heights = rich ? Array.from({ length: rows + 1 }, (_, j) => (j / rows) ** 2.2) : [0, 0.012, 0.03, 0.1, 0.35, 0.7, 1];
    const line = heights.map((t) => new Vector3(0, t, 0));
    pipe(
      m,
      line,
      sides,
      (j, angle) => {
        const t = heights[j];
        const knob = j ? 0.03 * Math.exp(-((t / 0.03) ** 1.5)) : 0;
        return (j ? 0.019 + 0.004 * t + knob : 0.05) * (1 + (rich ? 0.16 * (hills(angle * 1.6, t * 22, 3) - 0.5) : 0));
      },
      (j, k) => [heights[j], k / sides, KIND.stalk, 0],
    );
  }
  // The twig, which the shader bends from the bough to the top of the stalk.
  {
    const [rows, sides] = fine.twig;
    patch(
      m,
      rows,
      sides,
      (j, k) => [Math.cos((k / sides) * Math.PI * 2), Math.sin((k / sides) * Math.PI * 2), j / rows],
      (j, k) => [j / rows, k / sides, KIND.twig, 0],
      { round: true },
    );
  }

  // Leaves with many leaflets in pairs, one leaf after another up the twig. In each, x goes to the side, y up and z forward.
  const up = new Vector3(0, 1, 0);
  const [dir, wide, face, at, to, leaflet] = [0, 1, 2, 3, 4, 5].map(() => new Vector3());
  const seat = new Color();
  for (let i = 0; i < fine.leaves; i++) {
    const t = mix(rich ? 0.3 : 0.5, 0.985, i / (fine.leaves - 1));
    const s = i % 2 ? 1 : -1;
    const long = mix(0.62, 0.9, Math.sin(Math.PI * Math.min(1, i / fine.leaves + 0.25))) * random.between(0.9, 1.1);
    const aim = random.between(-0.35, 0.55) + (i === fine.leaves - 1 ? 0.3 : 0);
    dir.set(s * Math.cos(aim), random.between(0.42, 0.8), Math.sin(aim)).normalize();
    const droop = random.between(0.55, 0.85);
    const beat = random();
    seat.setRGB(t, beat, i / fine.leaves);
    const spine = (k: number, into: Vector3) => into.copy(dir).multiplyScalar(long * k).addScaledVector(up, -long * droop * k * k);
    const line = Array.from({ length: rich ? 15 : 4 }, (_, j) => spine(j / (rich ? 14 : 3), new Vector3()));
    pipe(m, line, rich ? 6 : 3, (j) => mix(0.0085, 0.003, j / (line.length - 1)) + (j ? 0 : 0.007), (j) => [0, 0, KIND.leaf, (0.55 * j) / (line.length - 1)], seat);
    for (let pair = 0; pair < fine.pairs; pair++)
      for (const side of [-1, 1]) {
        const k = mix(0.24, 0.99, (pair + (side > 0 ? 0.16 : 0)) / (fine.pairs - 0.5));
        spine(Math.min(1, k + 0.02), to).sub(spine(k - 0.02, at)).normalize();
        wide.crossVectors(to, up).normalize();
        face.crossVectors(wide, to).normalize();
        const reach = long * 0.34 * Math.sin(Math.PI * mix(0.3, 0.86, pair / (fine.pairs - 1))) * random.between(0.92, 1.08);
        leaflet.copy(wide).multiplyScalar(side).addScaledVector(to, mix(0.3, 1.1, (pair / fine.pairs) ** 2)).addScaledVector(face, random.between(0, 0.22)).normalize();
        const over = new Vector3().crossVectors(leaflet, face).normalize();
        const top = new Vector3().crossVectors(over, leaflet).normalize();
        const foot = spine(k, new Vector3());
        const [rows, halves] = fine.leaflet;
        const sag = random.between(0.18, 0.5);
        patch(
          m,
          rows,
          halves * 2,
          (j, c) => {
            const q = rich ? j / rows : [0, 0.3, 0.68, 1][j];
            const v = c / halves - 1;
            // Wider on one side of the midrib at the foot, and curved like a sickle towards the tip.
            const lop = 1 + 0.35 * side * v * (1 - q);
            const half = reach * 0.165 * lop * Math.max(0.02, Math.sin(Math.PI * Math.min(1, q ** 0.74)) ** 0.85 * (1 - 0.25 * q * q));
            const p = foot.clone().addScaledVector(leaflet, reach * (q - 0.06 * q * q)).addScaledVector(over, v * half - side * reach * 0.13 * q * q);
            p.addScaledVector(up, -reach * sag * q * q).addScaledVector(top, Math.abs(v) * half * 0.3 + (rich ? 0.02 * reach * Math.sin(q * 21 + beat * 9) * v * v : 0));
            return [p.x, p.y, p.z];
          },
          (j, c) => [rich ? j / rows : [0, 0.3, 0.68, 1][j], c / halves - 1, KIND.leaf, 0.5 * k + 0.5 * (j / rows)],
          { paint: seat, flip: true },
        );
      }
  }
  return m.build();
}

const f = (v: number) => v.toFixed(5);
const OPENING = /* glsl */ `
attribute vec4 a;
/** How far open, how high the stalk goes, how it's bent, and how far the pod tips towards you when it opens. */
attribute vec4 pod;
/** Where the stalk hangs from and how many seconds ago the seeds let go, and where the twig leaves the bough. */
attribute vec4 hook;
attribute vec3 hold;
attribute vec3 tint;
float heading(float u) { return u < ${f(WIDEST)} ? ${f(START)} * pow(1.0 - u / ${f(WIDEST)}, ${f(SHOULDER)}) : ${f(-POINT)} * pow((u - ${f(WIDEST)}) / ${f(1 - WIDEST)}, ${f(HULL.taper)}); }
/** Wood bends most at the hinge, and only a little further down. */
float lift(float u, float k) { return k * (1.02 * smoothstep(0.0, 0.3, u) + 0.62 * u * u); }
vec2 back(float u, float k) {
  vec2 at = vec2(${f(STALK)}, ${f(TOP)});
  for (int i = 0; i < ${STEPS}; i++) {
    float q = u * (float(i) + 0.5) / ${STEPS}.0;
    float way = heading(q) + lift(q, k);
    at += vec2(sin(way), -cos(way)) * u * ${f(HULL.long / STEPS)};
  }
  return at;
}
/** One after another, not quite together. */
float valve(float which, float amount) { float late = mod(which * 2.0, 5.0) * 0.045; return smoothstep(late, 0.8 + late, amount); }
/** The pod tips towards you as it opens, so that you look into it. */
vec3 tipped(vec3 p) {
  float tip = pod.w * smoothstep(0.1, 1.0, pod.x), c = cos(tip), s = sin(tip);
  return vec3(p.x, p.y * c + p.z * s, p.z * c - p.y * s);
}
/** Out of the bough, over, and down to the top of the stalk. */
vec3 twig(float t, out vec3 along) {
  float size = length(instanceMatrix[1].xyz), j = 1.0 - t;
  vec3 from = hold, to = hook.xyz, way = to - from, side = vec3(way.x, 0.0, way.z);
  vec3 b = from + side * 0.1 + vec3(0.0, 0.42 * size, 0.0), c = to - side * 0.16 + vec3(0.0, 0.3 * size, 0.0);
  along = normalize(j * j * (b - from) + 2.0 * j * t * (c - b) + t * t * (to - c));
  return j * j * j * from + 3.0 * j * j * t * b + 3.0 * j * t * t * c + t * t * t * to;
}
`;

const BEND = /* glsl */ `
  float kind = a.z, k = pod.x;
  vec4 yaw = vec4(normalize(vec2(instanceMatrix[0].x, instanceMatrix[0].z)), 0.0, 0.0);
  if (kind == 1.0 || kind == 5.0 || (kind == 2.0 && a.w < 5.0)) {
    k = valve(a.w, pod.x);
    if (k > 0.0) {
      float way = 1.570796 + (a.w * 2.0 + 1.0) * ${f(HALF)};
      vec3 er = vec3(cos(way), 0.0, sin(way)), et = vec3(-er.z, 0.0, er.x);
      vec2 was = back(a.x, 0.0), now = back(a.x, k);
      float angle = lift(a.x, k), c = cos(angle), s = sin(angle);
      vec2 off = vec2(dot(p, er), p.y) - was, face = vec2(dot(n, er), n.y);
      p = er * (now.x + off.x * c - off.y * s) + et * dot(p, et) + vec3(0.0, now.y + off.y * c + off.x * s, 0.0);
      n = er * (face.x * c - face.y * s) + et * dot(n, et) + vec3(0.0, face.y * c + face.x * s, 0.0);
    }
  } else if (kind == 3.0 || kind == 6.0) {
    // With nothing round them any more, the seeds come loose, and their wings lean out.
    vec3 er = normalize(vec3(color.x, 0.0, color.z));
    float loose = smoothstep(0.25, 1.0, k), lean = loose * (kind == 6.0 ? 0.25 : 0.04 + 0.055 * floor(a.w));
    float high = max(0.0, p.y - color.y);
    p += er * (high * sin(lean) + 0.008 * loose) - vec3(0.0, high * (1.0 - cos(lean)), 0.0);
    n = normalize(n - vec3(0.0, lean * dot(n, er), 0.0));
  } else if (kind == 0.0) {
    p.y = ${f(TOP)} - 0.012 + p.y * (pod.y - ${f(TOP)} + 0.012);
  }
  float since = 0.0;
  if (kind == 0.0) {
    float along = clamp((p.y - ${f(TOP)}) / (pod.y - ${f(TOP)}), 0.0, 1.0);
    p.xz += vec2(0.8, 0.6) * pod.z * sin(along * 3.14159) * (1.0 - 0.35 * along) + vec2(-0.3, 0.5) * pod.z * sin(along * 9.0) * 0.16;
  } else if (kind == 4.0 || kind == 7.0) {
    // These stay with the bough, and don't swing with the pod.
    float size = length(instanceMatrix[1].xyz);
    vec3 along, ahead = normalize(vec3(hook.x - hold.x, 0.0, hook.z - hold.z)), side = vec3(ahead.z, 0.0, -ahead.x), w, face;
    if (kind == 7.0) {
      vec3 at = twig(p.z, along), over = cross(along, side);
      face = side * p.x + over * p.y;
      float thick = mix(0.034, 0.0235, p.z) + 0.05 * exp(-p.z * 11.0) + 0.006 * exp(-pow((fract(p.z * 7.0) - 0.5) * 9.0, 2.0)) * step(0.15, p.z);
      w = at + face * size * thick;
    } else {
      vec3 at = twig(color.x, along);
      face = side * n.x + vec3(0.0, n.y, 0.0) + ahead * n.z;
      w = at + (side * p.x + vec3(0.0, p.y, 0.0) + ahead * p.z) * size;
      w += wind(at, a.w, color.y + tint.z * 3.0) * 0.32 * size;
    }
    mat3 back_ = inverse(mat3(instanceMatrix));
    p = back_ * (w - instanceMatrix[3].xyz);
    n = back_ * face;
  } else {
    p.y -= ${f(TOP)};
    p = tipped(p);
    p.y += ${f(TOP)};
    n = tipped(n);
    since = max(0.0, hook.w - a.w * 1.4);
    if (kind == 6.0 && since > 0.0) {
      // A seed that has let go: it falls a little, catches the air with its wing, and spins down.
      float size = length(instanceMatrix[1].xyz), other = a.w > 0.5 ? 1.0 : -1.0;
      vec3 er = normalize(vec3(color.x, 0.0, color.z)), off = position - color;
      vec3 from = (instanceMatrix * vec4(tipped(color - vec3(0.0, ${f(TOP)}, 0.0)) + vec3(0.0, ${f(TOP)}, 0.0), 1.0)).xyz;
      vec3 ahead = normalize(instanceMatrix[2].xyz), side = normalize(instanceMatrix[0].xyz);
      float gone = 1.0 - exp(-since * 1.5), turn = 9.0 * (since - 0.4 * (1.0 - exp(-since * 2.5))) * other + a.w * 9.0;
      vec3 at = from + (ahead * 0.14 * gone + side * other * (0.2 * gone + 0.07 * since) + vec3(cos(turn * 0.5), 0.0, sin(turn * 0.5)) * 0.03 * gone) * size;
      at.y -= size * 0.34 * (since - 0.55 * (1.0 - exp(-since / 0.55)));
      // It spins round a line that leans towards you, so you see the whole circle.
      vec3 up = normalize(vec3(0.0, 0.8, 0.0) + ahead * 0.75 + side * 0.3 * other), one = normalize(cross(up, ahead)), two = cross(one, up);
      vec3 wing = normalize(one * cos(turn) + two * sin(turn) + up * 0.3), across = normalize(cross(up, wing)), face = cross(wing, across);
      float air = smoothstep(0.0, 0.7, since), left = 1.0 - smoothstep(6.0, 7.5, since);
      vec3 w = mix((instanceMatrix * vec4(p, 1.0)).xyz, at + (wing * off.y + across * dot(off, vec3(-er.z, 0.0, er.x)) + face * dot(off, er)) * size * left, air);
      mat3 back_ = inverse(mat3(instanceMatrix));
      p = back_ * (w - instanceMatrix[3].xyz);
      n = normalize(mix(n, normalize(back_ * face), air));
    }
  }
  vOwn = vec4(a.xyz, k);
  vSelf = vec4(a.w, yaw.x, yaw.y, since);
  vTint = tint;
`;

const PAINT = /* glsl */ `
  float kind = floor(vOwn.z + 0.5), k = vOwn.w, along = vOwn.x, across = vOwn.y, self = vSelf.x;
  vec3 look = normalize(uEye - vWorld);
  float rim = 1.0 - abs(dot(n, look));
  // Turned, so that the grid of the noise never lines up with the pod.
  vec3 skew = vec3(dot(vLocal, vec3(0.8, 0.36, 0.48)), dot(vLocal, vec3(-0.6, 0.48, 0.64)), dot(vLocal, vec3(0.0, -0.8, 0.6))) + vTint.z * 3.0;
  float grain = noise3(skew * 62.0);
  float fibre = noise(vec2(across * 11.0 + self * 5.0, along * 3.0));
  float core = length(vLocal.xz);
  #ifdef RICH
  float px = length(fwidth(vLocal));
  float crisp = smoothstep(0.012, 0.003, px);
  #endif
  if (kind == 1.0) {
    // Grey-brown wood, paler where the weather has worn it, with washes that run down it.
    float patches = noise3(skew * vec3(7.0, 7.0, 7.0));
    float ribs = noise(vec2(across * 6.0 + self * 11.0, along * 2.2 + 0.4 * patches));
    float tone = 0.18 + 0.42 * patches + 0.4 * ribs;
    base = mix(vec3(0.30, 0.20, 0.145), vec3(0.50, 0.365, 0.265), smoothstep(0.3, 0.52, tone));
    base = mix(base, vec3(0.64, 0.50, 0.37), smoothstep(0.58, 0.72, tone) * 0.8);
    base = mix(base, vec3(0.43, 0.42, 0.28), 0.5 * smoothstep(0.2, 0.0, along + 0.16 * patches));
    float seam = smoothstep(0.84, 1.0, abs(across) + 0.05 * (patches - 0.5));
    #ifdef RICH
    // Small corky spots that stand out a little, and cracks along the grain.
    float girth = core * 4.7, run = along * 26.0;
    vec2 cell = vec2(across * 0.6283 * girth * 6.0 + self * 17.0 + 40.0, run), id = floor(cell);
    vec2 jitter = vec2(hash(id), hash(id + 7.3)), spot = (fract(cell) - 0.5 - (jitter - 0.5) * 0.62) * vec2(2.1, 0.95);
    float big = mix(0.10, 0.34, hash(id + 3.7)) * step(0.3 + 0.4 * patches, hash(id + 1.9)), far = length(spot) + 0.05 * (grain - 0.5);
    float wart = smoothstep(big, big * 0.55, far) * crisp;
    float lit_ = clamp(0.5 - dot(spot, vec2(0.5, 0.86)) / max(big, 0.05), 0.0, 1.0);
    float split_ = noise(vec2(across * 7.0 * girth + self * 31.0 + 0.7 * noise(vec2(run * 0.5, self * 9.0)), run * 0.16));
    float crack = smoothstep(0.035, 0.008, abs(split_ - 0.5)) * smoothstep(0.35, 0.6, ribs + 0.2 * grain) * smoothstep(0.02, 0.006, px);
    float strand = noise(vec2(across * 46.0 * girth + self * 13.0, run * 0.55)) - 0.5;
    base *= 1.0 + 0.28 * strand * crisp;
    base = mix(base, mix(vec3(0.46, 0.33, 0.23), vec3(0.74, 0.61, 0.45), smoothstep(0.25, 0.8, lit_)), wart * 0.8);
    // Some have a slit down the middle.
    base = mix(base, vec3(0.30, 0.18, 0.12), wart * smoothstep(0.07, 0.02, abs(spot.x)) * smoothstep(big * 0.8, big * 0.4, abs(spot.y)) * 0.7);
    base = mix(base, vec3(0.20, 0.115, 0.075), smoothstep(big * 1.35, big, far) * (1.0 - wart) * step(0.01, big) * 0.35 * crisp);
    base = mix(base, vec3(0.16, 0.09, 0.06), crack * 0.75);
    n = normalize(n + vec3(0.0, 1.0, 0.0) * ((lit_ - 0.5) * wart * 0.3 + strand * 0.1));
    #else
    base = mix(base, vec3(0.70, 0.56, 0.41), smoothstep(0.66, 0.8, noise3(skew * vec3(40.0, 27.0, 40.0))) * 0.6);
    #endif
    base *= 0.92 + 0.16 * grain;
    base = mix(base, vec3(0.17, 0.095, 0.065), seam * 0.82 * (1.0 - 0.5 * k));
    base += vec3(0.20, 0.16, 0.11) * pow(rim, 2.6) * (1.0 - seam);
    base *= 1.1 * vTint.y;
    base = mix(base, base * vec3(1.08, 0.95, 0.84), vTint.x);
  } else if (kind == 2.0 || kind == 5.0) {
    float deep = self > 5.0 ? 0.5 : smoothstep(0.75, 0.05, along);
    // Inside, pale polished wood in fibres, with the beds the seeds left.
    base = mix(vec3(0.72, 0.52, 0.34), vec3(0.93, 0.79, 0.58), smoothstep(0.2, 0.75, fibre * 0.75 + grain * 0.25));
    base = mix(base, vec3(0.86, 0.58, 0.33), deep * 0.45);
    #ifdef RICH
    float thread = noise(vec2(across * 60.0 + self * 9.0, along * 7.0)) - 0.5;
    base *= 1.0 + 0.26 * thread * crisp;
    #endif
    if (kind == 5.0) {
      // The cut shows dark bark, then the red wood, then the pale lining.
      base = mix(base, vec3(0.62, 0.34, 0.21), smoothstep(0.1, 0.35, across));
      base = mix(base, vec3(0.28, 0.165, 0.11), smoothstep(0.66, 0.84, across + 0.14 * (grain - 0.5)));
      base *= 0.9 + 0.25 * grain;
    } else if (self < 5.0) {
      float ridge = smoothstep(0.16, 0.0, abs(across)), bed = smoothstep(0.75, 0.35, abs(abs(across) - 0.48) * 2.0);
      base = mix(base, base * vec3(0.80, 0.68, 0.56), bed * smoothstep(0.05, 0.25, along) * smoothstep(0.95, 0.7, along) * 0.75);
      base = mix(base, vec3(0.97, 0.86, 0.66), ridge * 0.5);
      base = mix(base, vec3(0.42, 0.24, 0.15), smoothstep(0.93, 1.0, abs(across)) * 0.6);
      base = mix(base, vec3(0.45, 0.27, 0.17), smoothstep(0.12, 0.0, along) * 0.7);
    } else {
      // The column is corky, lighter on its ridges.
      base = mix(vec3(0.50, 0.33, 0.21), vec3(0.87, 0.71, 0.50), smoothstep(0.15, 0.95, across + 0.35 * (grain - 0.5)));
      shade = mix(0.55, 1.0, across);
    }
    // Shut, no light gets in, and it only comes in slowly.
    base *= 0.9 + 0.2 * k * deep;
    through = vec3(0.95, 0.66, 0.36);
    leafy = 0.12;
  } else if (kind == 3.0 || kind == 6.0) {
    self = fract(self);
    float body = smoothstep(0.30, 0.2, along + 0.05 * (1.0 - abs(across)));
    float vein = noise(vec2(across * 9.0 + 2.0 * along + self * 17.0, along * 2.0)) - 0.5;
    base = mix(vec3(0.66, 0.43, 0.25), vec3(0.85, 0.68, 0.45), smoothstep(0.3, 0.95, along + 0.5 * vein));
    base = mix(base, base * vec3(0.9, 0.78, 0.66), step(0.5, fract(self * 13.0)) * 0.6);
    base *= 1.0 + 0.34 * vein;
    #ifdef RICH
    float thread = noise(vec2(across * 34.0 * (0.6 + along) + self * 50.0, along * 6.0)) - 0.5;
    base *= 1.0 + 0.3 * thread * crisp;
    // A thicker rib runs up one side of the wing.
    base = mix(base, vec3(0.50, 0.28, 0.14), smoothstep(0.1, 0.02, abs(across - 0.72 + 0.1 * along)) * 0.55);
    #endif
    base = mix(base, vec3(0.37, 0.19, 0.105) * (0.85 + 0.4 * grain), body);
    base = mix(base, base * 0.5, smoothstep(0.7, 1.0, abs(across)) * (1.0 - step(0.01, vSelf.w)) * 0.8);
    through = vec3(0.92, 0.66, 0.36);
    leafy = 0.6 * (1.0 - body);
    shade = kind == 6.0 && vSelf.w > 0.0 ? 1.0 : mix(0.72, 1.0, smoothstep(0.0, 0.35, along));
    base *= 1.0 + 0.16 * k;
  } else if (kind == 4.0) {
    float mid = smoothstep(0.1, 0.0, abs(across)), side_ = abs(fract(along * 9.0 - abs(across) * 1.25) - 0.5);
    float vein = smoothstep(0.36, 0.5, side_) * smoothstep(0.02, 0.12, abs(across));
    float wash = noise(vec2(along * 3.0 + self * 31.0, across * 1.5 + vTint.z * 9.0));
    base = mix(vec3(0.20, 0.37, 0.19), vec3(0.42, 0.58, 0.25), smoothstep(0.25, 0.8, 0.35 * along + 0.65 * wash));
    base = mix(base, vec3(0.66, 0.74, 0.42), mid * 0.65 + vein * 0.2);
    // The youngest still have some red in them.
    base = mix(base, vec3(0.62, 0.42, 0.24), smoothstep(0.8, 1.0, vColor.z) * 0.35);
    through = mix(vec3(0.58, 0.72, 0.24), vec3(0.83, 0.86, 0.42), vein * 0.35) * (1.0 - 0.35 * mid);
    leafy = along > 0.0 ? 1.0 : 0.2;
  } else {
    // Young wood: grey, with pale spots and a few rings where leaves have been.
    float ring = noise(vec2(along * 60.0, 2.0)), spots = smoothstep(0.66, 0.78, noise3(vWorld * 26.0));
    base = mix(vec3(0.33, 0.26, 0.18), vec3(0.53, 0.45, 0.33), noise3(vWorld * vec3(18.0, 5.0, 18.0)) * 0.7 + 0.3 * ring);
    base = mix(base, vec3(0.68, 0.60, 0.46), spots * 0.55);
    // Moss comes up from the bough over the foot of it.
    float moss = step(6.5, kind) * max(smoothstep(0.1, 0.9, n.y) * 0.4, smoothstep(0.2, 0.08, along + 0.1 * grain) * 0.85);
    base = mix(base, mix(vec3(0.30, 0.38, 0.15), vec3(0.50, 0.57, 0.24), grain), moss);
  }
`;

/** What the wind does in the shaders, so that the pods swing while the leaves beside them move. */
const fract = (v: number) => v - Math.floor(v);
function hash(x: number, y: number) {
  const [a, b] = [fract(x * 123.34), fract(y * 456.21)];
  const d = a * (a + 45.32) + b * (b + 45.32);
  return fract((a + d) * (b + d));
}
function gust(x: number, z: number, time: number) {
  const [u, v] = [(x * 0.83 + z * 0.31) * 0.11 - time * 0.42, (z * 0.8 - x * 0.3) * 0.05 + time * 0.03];
  const [i, j, p, q] = [Math.floor(u), Math.floor(v), fract(u), fract(v)];
  const s = p * p * (3 - 2 * p);
  const g = mix(mix(hash(i, j), hash(i + 1, j), s), mix(hash(i, j + 1), hash(i + 1, j + 1), s), q * q * (3 - 2 * q));
  const k = Math.min(1, Math.max(0, (g - 0.35) / 0.6));
  return k * k * (3 - 2 * k);
}

/** Something that eases to where it should be. */
export interface Ease {
  amount: number;
  target: number;
  speed: number;
}
/** As quick as it can be without going too far, and never shaky, however long the frame took. */
export function settle(e: Ease, dt: number, haste: number) {
  const off = e.amount - e.target;
  const push = (e.speed + haste * off) * dt;
  const left = Math.exp(-haste * dt);
  e.amount = e.target + (off + push) * left;
  e.speed = (e.speed - haste * push) * left;
}

/** How hard a push is, in radians a second. */
const PUSH = 0.3;

/** The middle of the bough, along the same points that it's grown from in grow.ts. */
const boughLine = (() => {
  const v = ({ x, y, z }: { x: number; y: number; z: number }) => new Vector3(x, y, z);
  const [from, to] = [v(BOUGH.from), v(BOUGH.to)];
  const points = [v(outside(YAW.about, 14, 6.2, 34.6)), from, from.clone().lerp(to, 0.45).add(new Vector3(0, 0.35, 0)), to, v(outside(YAW.about, 10.4, -14, 37.4))];
  return new CatmullRomCurve3(points, false, 'centripetal').getSpacedPoints(160);
})();
/** Where the twig of a pod leaves the bough: the nearest place on it. */
const holdOf = ({ x, z }: Vector3) => boughLine.reduce((best, p) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best));

export function createPods(air: Air, count: number): Pods {
  const shape = podShape(air.quality);
  const own = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  const tints = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const hooks = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  const holds = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  shape.setAttribute('pod', own);
  shape.setAttribute('hook', hooks);
  shape.setAttribute('hold', holds);
  shape.setAttribute('tint', tints);
  const material = createPaint(air, {
    declare: `${air.quality === 'rich' ? '#define RICH\n' : ''}varying vec4 vOwn, vSelf; varying vec3 vTint;`,
    attributes: OPENING,
    bend: BEND,
    paint: PAINT,
  });
  const mesh = new InstancedMesh(shape, material, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.boundingSphere = new Sphere();

  const random = createRandom(7);
  const pods = Array.from({ length: count }, (_, i) => {
    tints.setXYZ(i, random(), random.between(0.88, 1.12), random());
    return {
      open: { amount: 0, target: 0, speed: 0 } as Ease,
      at: new Vector3(),
      size: 0,
      hang: 1,
      now: new Vector3(),
      /** Which way it looks, and how far it's turned from there. */
      facing: 0,
      turn: random.between(-0.22, 0.22),
      wide: [1, 1.1, 0.92, 1.05][i % 4],
      tall: [1.03, 0.95, 1.05, 0.99][i % 4],
      bow: random.between(0.05, 0.1) * (i % 2 ? -1 : 1),
      tip: random.between(0.3, 0.42),
      /** Seconds since its loose seeds let go, 0 while they're in their place. */
      flown: 0,
      /** How far it has swung, towards x and towards z, and how it's twisted. */
      swing: [0, 0, 0],
      speed: [0, 0, 0],
      side: i % 2 ? -1 : 1,
    };
  });

  const [lean, spin, whole, size, up, matrix] = [new Quaternion(), new Quaternion(), new Quaternion(), new Vector3(), new Vector3(0, 1, 0), new Matrix4()];
  const write = () => {
    pods.forEach((pod, i) => {
      const [x, z, twist] = pod.swing;
      lean.set(-z / 2, 0, x / 2, 1).normalize();
      spin.setFromAxisAngle(up, pod.facing + pod.turn + twist);
      pod.now.set(0, -pod.hang, 0).applyQuaternion(lean);
      pod.now.set(pod.now.x + pod.at.x, pod.now.y + pod.at.y + pod.hang, pod.now.z + pod.at.z);
      size.set(pod.size * pod.wide, pod.size * pod.tall, pod.size * pod.wide);
      mesh.setMatrixAt(i, matrix.compose(pod.now, whole.multiplyQuaternions(lean, spin), size));
      own.setXYZW(i, pod.open.amount, pod.size ? pod.hang / (pod.size * pod.tall) : 1, pod.bow, pod.tip);
      hooks.setXYZW(i, pod.at.x, pod.at.y + pod.hang, pod.at.z, pod.flown);
    });
    hooks.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
    own.needsUpdate = true;
  };

  return {
    group: mesh,
    place(which, at, size, hangFrom) {
      const pod = pods[which];
      pod.at.copy(at);
      pod.now.copy(at);
      pod.size = size;
      pod.hang = Math.max(0.5 * size, hangFrom - at.y);
      // Everything stands round the open shaft at x = 0, z = 0, and is seen from there.
      pod.facing = Math.hypot(at.x, at.z) > 1 ? Math.atan2(-at.x, -at.z) : 0;
      const hold = holdOf(at);
      holds.setXYZ(which, hold.x, hold.y + 0.09, hold.z);
      holds.needsUpdate = true;
      const ball = mesh.boundingSphere!;
      ball.center.set(0, 0, 0);
      pods.forEach((p) => ball.center.addScaledVector(p.at, 1 / count));
      ball.radius = Math.max(...pods.map((p) => p.at.distanceTo(ball.center) + Math.max(p.hang, p.size) + p.size * 1.5 + 2));
    },
    open(which, amount) {
      pods[which].open.target = amount;
    },
    shake(which) {
      const { speed, side } = pods[which];
      speed[0] += PUSH * side;
      speed[1] += PUSH * 0.45;
      speed[2] += PUSH * 2.2 * side;
    },
    at: (which) => pods[which].now,
    step({ time, dt }) {
      pods.forEach((pod, i) => {
        if (!dt) {
          pod.open.amount = pod.open.target;
          pod.open.speed = 0;
          pod.flown = 0;
          pod.speed.fill(0);
          return;
        }
        settle(pod.open, dt, 3.4);
        // Two seeds spin away each time it opens. By the next time others have come loose.
        if (pod.flown || pod.open.amount > 0.62) pod.flown += dt;
        if (pod.flown > 9 && pod.open.amount < 0.02) pod.flown = 0;
        const g = gust(pod.at.x, pod.at.z, time);
        const sway = Math.sin(time * 0.9 + i * 2.1);
        // A long stem swings slowly.
        const pull = Math.min(14, 9.8 / Math.max(0.5, pod.hang));
        const push = [0.83 * (g * 0.05 + sway * 0.006), 0.31 * g * 0.05 + Math.sin(time * 0.7 + i * 1.3) * 0.005, g * 0.1 * pod.side + sway * 0.03];
        const steps = Math.ceil(dt / 0.02);
        for (let s = 0; s < steps; s++)
          for (let axis = 0; axis < 3; axis++) {
            const hold = axis === 2 ? 3 : pull;
            pod.speed[axis] += (dt / steps) * (hold * (push[axis] - pod.swing[axis]) - 0.85 * pod.speed[axis]);
            pod.swing[axis] += (dt / steps) * pod.speed[axis];
          }
      });
      write();
    },
    dispose() {
      shape.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
