import { BufferAttribute, type BufferGeometry, CatmullRomCurve3, Color, CubicBezierCurve3, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, Vector3 } from 'three';
import { type Air, COMMON, createMould, createPaint, createRandom, LIGHT, mix, type Part } from './kit';
import { hills, patch, pipe } from './patch';
import { outside, YAW } from './places';
import { type Ease, settle } from './pods';

/** Flowers of the queen of the night, Epiphyllum oxypetalum: a cactus that lives on branches, and blooms for one night. */
export interface Flowers extends Part {
  /** `at` is the middle of the open flower. Its plant sits on the limb behind and below it. It can be called on every frame. */
  place(which: number, at: Vector3, size: number): void;
  /** How much of the branch is there: 0 is nothing, 1 is all of it. It grows out of the bough it's on. */
  grow(amount: number): void;
  /** 0 is a bud and 1 is in full bloom. It eases there. */
  open(which: number, amount: number): void;
  /** Where its middle is. Only for reading. */
  at(which: number): Vector3;
}

/** What a corner belongs to. */
const KIND = { stem: 0, petal: 1, stamen: 2, style: 3, star: 4, tube: 5, root: 6, pollen: 7, scale: 8 } as const;

/** Where the plant holds on to its limb, seen from the middle of the flower. */
const FOOT = [0, -0.9, -0.62] as const;
/** The limb that carries all of them grows out of the one the guide sleeps on. */
const SOURCE = outside(YAW.home, 9.4, 6.2, 48.3);

/** From the outside in: how many petals, how long, and how wide at their widest. The first are narrow and red, the rest broad and white. */
const WHORLS = [
  { count: 12, long: 0.5, half: 0.02 },
  { count: 11, long: 0.53, half: 0.06 },
  { count: 10, long: 0.51, half: 0.096 },
  { count: 9, long: 0.45, half: 0.104 },
] as const;
const FINE = {
  plain: { petal: [4, 2], skip: 0.72, stamens: 20, filament: 2, star: 7, tube: [8, 5], style: 3, stems: [1.5, 4, 5], roots: [3, 6, 3], pollen: 0, scales: 0, limb: [0.26, 5], twigs: 0 },
  rich: { petal: [16, 6], skip: 1, stamens: 270, filament: 7, star: 15, tube: [30, 12], style: 8, stems: [9, 12, 7], roots: [11, 26, 5], pollen: 26, scales: 15, limb: [0.045, 18], twigs: 17 },
} as const;

/** The flat stems: the points they bend by, which way they face, half their width, and how many teeth they have on a side. */
const STEMS = [
  // The one that bears the flower, close under it.
  { points: [[0, -0.9, -0.62], [-0.22, -0.5, -0.66], [-0.1, -0.5, -0.36], [0.3, -0.84, -0.3]], face: [-0.2, 0.75, 0.7], half: 0.085, teeth: 8 },
  { points: [[0, -0.9, -0.62], [-0.16, -0.52, -0.86], [-0.52, -0.34, -0.8], [-0.6, -0.62, -0.52]], face: [0.25, 0.3, 1], half: 0.092, teeth: 9 },
  { points: [[0, -0.92, -0.62], [0.16, -0.6, -0.42], [0.42, -0.9, -0.3], [0.38, -1.62, -0.42]], face: [0.1, 0.35, 1], half: 0.095, teeth: 11 },
  { points: [[0, -0.92, -0.62], [-0.24, -0.7, -0.4], [-0.42, -1.1, -0.26], [-0.34, -1.5, -0.36]], face: [-0.15, 0.3, 1], half: 0.088, teeth: 9 },
  { points: [[0, -0.9, -0.62], [0.1, -0.66, -0.3], [0.04, -1.05, -0.16], [0.08, -1.34, -0.24]], face: [0.1, 0.4, 1], half: 0.078, teeth: 7 },
  // A young one that still stands up.
  { points: [[0, -0.9, -0.62], [0.14, -0.66, -0.72], [0.34, -0.5, -0.74], [0.5, -0.36, -0.66]], face: [-0.1, 0.1, 1], half: 0.05, teeth: 6 },
  { points: [[0, -0.9, -0.62], [0.12, -0.5, -0.92], [-0.08, -0.2, -0.95], [-0.24, -0.02, -0.82]], face: [0.1, 0, 1], half: 0.062, teeth: 8 },
] as const;
const bentBy = (points: readonly (readonly [number, number, number])[]) => new CubicBezierCurve3(...(points.map((p) => new Vector3(...p)) as [Vector3, Vector3, Vector3, Vector3]));
/** How far along its stem the flower grows, on which edge. Cactus flowers come out of a notch. */
const BEARS = { at: 4.5 / 8, side: 1 } as const;

/** Half the width of a stem along its way: a narrow foot, and round teeth with a notch after each. */
function widthOf(t: number, half: number, teeth: number, v: number) {
  const body = half * (0.2 + 0.8 * Math.min(1, t / 0.16) ** 1.4) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2.4));
  const tooth = (t * teeth + (v > 0 ? 0 : 0.5)) % 1;
  return body * (1 - 0.2 * Math.abs(v) ** 3 * Math.min(1, t / 0.14) * (1 - Math.sin(Math.PI * tooth ** 0.8) ** 0.55));
}

/** A frame that goes with a stem: its middle, the way across it and the way it faces. */
function stemAt(which: number) {
  const { points, face } = STEMS[which];
  const curve = bentBy(points);
  const hint = new Vector3(...face).normalize();
  return (t: number) => {
    const at = curve.getPoint(t);
    const along = curve.getTangent(t);
    const across = new Vector3().crossVectors(along, hint).normalize();
    return { at, across, front: new Vector3().crossVectors(across, along).normalize() };
  };
}
const ROOT = (() => {
  const { at, across } = stemAt(0)(BEARS.at);
  return at.addScaledVector(across, BEARS.side * widthOf(BEARS.at, STEMS[0].half, STEMS[0].teeth, BEARS.side) * 0.96);
})();

/**
 * One flower with its plant. Only the stems have real places. Everything else is rolled out in the shader, from
 * position = (angle round the flower, length, half width) and normal = (whorl, chance, 0).
 * `a` is how far along, how far across, what it is, and for a stem its chance. `color` tells the painter of a stem its teeth and its age.
 */
function flowerShape(quality: Air['quality']) {
  const fine = FINE[quality];
  const rich = quality === 'rich';
  const m = createMould();
  const random = createRandom(23);

  for (let i = 0; i < fine.stems[2]; i++) {
    const { half, teeth } = STEMS[i];
    const frame = stemAt(i);
    const rows = Math.round(teeth * fine.stems[0]);
    const sides = fine.stems[1];
    const beat = random();
    const frames = Array.from({ length: rows + 1 }, (_, j) => frame((j / rows) * 0.999));
    const paint = new Color().setRGB(teeth, i > 4 ? 1 : i === 1 ? 0.35 : 0, beat);
    patch(
      m,
      rows,
      sides,
      (j, k) => {
        const t = j / rows;
        const angle = (k / sides) * Math.PI * 2;
        const v = Math.cos(angle);
        const { at, across, front } = frames[j];
        const wide = widthOf(t, half, teeth, v);
        // A thick midrib in a thin blade, which is wavy towards its edges.
        const rib = (rich ? 1 : 0.3) * Math.exp(-((v / 0.17) ** 2));
        const thick = (0.0045 + 0.017 * rib * (1 - 0.7 * t)) * (1 - t ** 8) * Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** 0.5;
        const wave = (0.012 * Math.sin(t * teeth * Math.PI + beat * 9) + 0.01 * Math.sin(t * 9 + beat * 20)) * v * Math.abs(v) + 0.016 * v * v;
        const p = at.clone().addScaledVector(across, v * wide).addScaledVector(front, thick + wave * Math.min(1, t * 5));
        return [p.x, p.y, p.z];
      },
      (j, k) => [j / rows, Math.cos((k / sides) * Math.PI * 2), KIND.stem, beat],
      { round: true, paint },
    );
  }

  const ribbon = (kind: number, rows: readonly number[], turn: number, long: number, half: number, whorl: number, chance: number, shape: (u: number) => number, columns = 1) => {
    const first = m.corners;
    const n = columns + 1;
    rows.forEach((u, j) => {
      for (let k = 0; k < n; k++) m.corner([turn, long, half * shape(u)], [whorl, chance, 0], '#ffffff', [u, (2 * k) / columns - 1, kind, 0]);
      if (j) for (let o = 0; o < n - 1; o++) m.face(...[0, 1, n + 1, n].map((k) => first + (j - 1) * n + o + k));
    });
  };
  const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
  WHORLS.forEach(({ count, long, half }, whorl) => {
    const many = Math.round(count * fine.skip);
    for (let i = 0; i < many; i++) {
      const turn = ((i + (whorl % 2) * 0.5 + random.between(-0.16, 0.16)) / many) * Math.PI * 2;
      // The red ones are narrow. The white ones are widest beyond the middle, and all are drawn out to a point.
      const shape = whorl ? (u: number) => Math.max(0.24 * (1 - u), (0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, u ** 1.35 * 0.86)) ** 0.9) * Math.max(0, 1 - u ** 7) ** 0.8) : (u: number) => Math.max(0.3 * (1 - u), 1.62 * u ** 0.62 * (1 - u) ** 0.78);
      // Closer together at the tip, where the outline turns.
      ribbon(KIND.petal, steps(fine.petal[0]).map((u) => 1 - (1 - u) ** 1.35), turn, long * random.between(0.93, 1.05), half * random.between(0.9, 1.1) * (rich ? 1 : 1.15), whorl, random(), shape, whorl || !rich ? fine.petal[1] : 2);
    }
  });
  // Two lots of stamens: a ring in the throat, and a long spray that lies on the lower petals.
  for (let i = 0; i < fine.stamens; i++) {
    const ring = i % 3 === 0;
    const turn = i * 2.39996;
    const rows = [...steps(fine.filament).map((u) => u * 0.935), 0.95, 0.975, 1];
    ribbon(KIND.stamen, rich ? rows : [0, 0.5, 0.93, 1], turn, ring ? random.between(0.15, 0.19) : random.between(0.22, 0.34), 1, ring ? 2 : Math.sqrt((i + 0.5) / fine.stamens), random(), (u) => (u > 0.94 ? [1.5, 2.1, 1.3][Math.min(2, Math.round((u - 0.95) / 0.025))] : 1 - 0.35 * u));
  }
  for (let i = 0; i < fine.star; i++) ribbon(KIND.star, steps(rich ? 4 : 1), (i / fine.star) * Math.PI * 2, rich ? 0.052 : 0.05, rich ? 1 : 1.8, 0, random(), (u) => 1.1 - 0.75 * u * u);

  const tube = (kind: number, rows: readonly number[], sides: number) => {
    const first = m.corners;
    rows.forEach((u, j) => {
      for (let k = 0; k <= sides; k++) {
        m.corner([(k / sides) * Math.PI * 2, 0, 0], [0, 0, 0], '#ffffff', [u, k / sides, kind, 0]);
        if (j && k) m.face(...[0, -1, -sides - 2, -sides - 1].map((o) => first + j * (sides + 1) + k + o));
      }
    });
  };
  tube(KIND.style, steps(fine.style), rich ? 7 : 3);
  tube(KIND.tube, steps(fine.tube[0]).map((u) => u ** 1.3), fine.tube[1]);
  for (let i = 0; i < fine.scales; i++) ribbon(KIND.scale, steps(3), i * 2.4, random.between(0.045, 0.09), 0.011, (i + 0.5) / fine.scales, random(), (u) => 1.3 * (1 - u) ** 0.7 * (0.5 + u));

  // Roots that go round the limb.
  for (let i = 0; i < fine.roots[0]; i++) {
    const first = m.corners;
    const [, rows, sides] = fine.roots;
    const chance = random();
    for (let j = 0; j <= rows; j++)
      for (let k = 0; k <= sides; k++) {
        m.corner([(k / sides) * Math.PI * 2, (i / (fine.roots[0] - 1)) * 2 - 1, chance], [0, 0, 0], '#ffffff', [j / rows, k / sides, KIND.root, 0]);
        if (j && k) m.face(...[0, -1, -sides - 2, -sides - 1].map((o) => first + j * (sides + 1) + k + o));
      }
  }
  for (let i = 0; i < fine.pollen; i++) ribbon(KIND.pollen, [0, 0.5, 1], random() * 6.28, random(), 1, random(), random(), (u) => (u === 0.5 ? 1 : 0.5));
  return m.build();
}

const SHARED = /* glsl */ `
varying vec4 vA;
varying vec3 vWorld, vNormalW, vFrom;
varying vec4 vSelf;
varying float vMist, vOpen, vFar;
`;
const vec = (p: readonly number[]) => `vec3(${p.map((n) => n.toFixed(5)).join(', ')})`;

const VERTEX = /* glsl */ `${COMMON}${SHARED}
attribute vec4 a;
attribute vec3 color;
/** Where it is and its size; then how far open, which way the plant turns, how the petals are turned, and chance. */
attribute vec4 spot, own;
/** Which way the bud looks, and which way the flower looks. */
attribute vec3 bud, face;
/** Which way the limb runs under it, and how thick it is there. */
attribute vec4 lie;

/** Petals part at the tip first. The outer ones lead. */
float opened(float whorl, float chance, float u) {
  float k = smoothstep(0.0, 1.0, clamp((own.x - whorl * 0.13 - chance * 0.05) / 0.56, 0.0, 1.0));
  return smoothstep(0.26 * (1.0 - u), 0.74 + 0.26 * (1.0 - u), k);
}
/** Which way a petal runs, measured from the way the flower looks. */
float heading(float whorl, float chance, float u) {
  float shut = (whorl < 0.5 ? 0.50 : 0.44) - (whorl < 0.5 ? 0.92 : 0.86) * u;
  float wide = whorl < 0.5 ? 0.95 + 0.75 * smoothstep(0.0, 0.34, u) + 0.9 * u * u : mix(0.72, 0.30, (whorl - 1.0) * 0.5) + mix(0.62, 0.34, (whorl - 1.0) * 0.5) * smoothstep(0.0, 0.4, u) + mix(0.42, 0.16, (whorl - 1.0) * 0.5) * u * u;
  wide += (chance - 0.5) * 0.26 * u + (fract(chance * 7.0) - 0.5) * 0.16;
  return mix(shut, wide, opened(whorl, chance, u));
}
/** No two plants alike: some are turned the other way, and some are longer. All of it goes round the foot, which never lets go. */
vec3 turned(vec3 d) {
  float c = cos(own.y), s = sin(own.y);
  d.x *= own.w > 0.5 ? -1.0 : 1.0;
  return vec3(d.x * c + d.z * s, d.y, d.z * c - d.x * s);
}
vec3 plant(vec3 p) {
  vec3 d = p - ${vec(FOOT)};
  d.y *= 0.92 + 0.2 * fract(own.w * 5.0);
  d.x += (sin(d.y * 2.4 + own.w * 6.0) - sin(own.w * 6.0)) * 0.05;
  return turned(d) + ${vec(FOOT)};
}
void main() {
  // The whole branch is small while it grows.
  float tall = spot.w * length(modelMatrix[0].xyz);
  vec3 root = (modelMatrix * vec4(spot.xyz, 1.0)).xyz;
  float kind = a.z, u = a.x, v = a.y;
  // The whole plant leans with the wind, and the flower nods.
  vec3 push = wind(root, 0.75, own.w);
  float up_ = smoothstep(0.0, 0.85, own.x);
  vec3 f = normalize(mix(bud, face, up_) + push * 0.35);
  vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), f)), y = cross(f, x);
  vec3 p = vec3(0.0), n = vec3(0.0, 0.0, 1.0);
  float sway = 1.0;
  // Nothing gets thinner than a hair's breadth on screen, or it would flicker.
  float hair = distance(uEye, root) * 0.00044 / max(0.01, tall);
  vSelf = vec4(normal, 0.0);
  vFar = 0.0;
  if (kind == 0.0) {
    p = plant(position);
    n = normalize(turned(normal));
    vSelf = vec4(color, a.w);
    sway = smoothstep(0.1, 0.9, distance(p, ${vec(FOOT)}));
  } else if (kind == 5.0 || kind == 8.0) {
    // The long neck: it hangs out of its notch and lifts the flower. A bud hangs lower.
    vec3 hold = plant(${vec(ROOT.toArray())});
    vec3 b = -f * mix(0.26, 0.4, up_), c = hold + mix(vec3(-0.34 * sign(f.x), 0.04, 0.46), vec3(0.0, 0.02, 0.18), up_);
    float s = kind == 8.0 ? mix(0.1, 0.94, normal.x) : u, w = 1.0 - s;
    p = 3.0 * w * w * s * b + 3.0 * w * s * s * c + s * s * s * hold;
    vec3 t = normalize(3.0 * w * w * b + 6.0 * w * s * (c - b) + 3.0 * s * s * (hold - c));
    vec3 e = normalize(cross(t, vec3(0.94, 0.1, 0.33))), g = cross(t, e);
    float thick = 0.0155 + 0.022 * exp(-s * 13.0) + 0.011 * smoothstep(0.86, 1.0, s);
    n = e * cos(position.x) + g * sin(position.x);
    if (kind == 5.0) p += n * (thick + 0.0022 * sin(s * 58.0 + position.x * 3.0) * smoothstep(0.0, 0.2, s));
    else {
      // Narrow scales that lie along the neck and point to the flower.
      float off = thick + 0.002 + 0.018 * u * u;
      p += n * off - t * u * position.y + cross(t, n) * v * position.z;
      vSelf = vec4(normal.xy, 0.0, 0.0);
      n = normalize(n + t * 0.3);
    }
    sway = 1.0 - s * s;
  } else if (kind == 6.0) {
    // Round the limb it goes, and thins out on the far side.
    vec3 l = lie.xyz, one = normalize(cross(l, vec3(0.0, 0.0, 1.0))), two = cross(one, l);
    if (one.y < 0.0) { one = -one; two = -two; }
    float chance = position.z, way = fract(chance * 13.0) > 0.5 ? 1.0 : -1.0;
    float turn = (0.25 + u * (2.6 + 2.2 * chance)) * way, run = position.y * 0.11 * (0.4 + 1.3 * u) + 0.03 * sin(u * 9.0 + chance * 20.0) * u;
    vec3 out_ = one * cos(turn) + two * sin(turn), round_ = (two * cos(turn) - one * sin(turn)) * way;
    float thick = max(hair, mix(0.0125, 0.003, u));
    vec3 e = normalize(l);
    n = out_ * cos(position.x) + e * sin(position.x);
    p = ${vec(FOOT)} + l * run + out_ * (lie.w + thick * 0.5) + n * thick;
    sway = 0.0;
  } else if (kind == 7.0) {
    // A few grains of pollen on their way down.
    float age = fract(uTime * (0.035 + 0.03 * normal.y) + normal.x + position.y);
    float turn = position.x + age * 2.0;
    p = f * (0.26 + 0.1 * normal.y) + (x * cos(turn) + y * sin(turn)) * (0.05 + 0.14 * position.y) + vec3(push.x * 0.5 * age, -0.95 * age * age - 0.12 * age, 0.0);
    vec3 look = normalize(uEye - root), r = normalize(cross(vec3(0.0, 1.0, 0.0), look));
    float big = max(0.0022, hair * 1.1) * smoothstep(0.0, 0.08, age) * smoothstep(1.0, 0.7, age) * smoothstep(0.7, 1.0, own.x);
    p += (r * v * position.z + cross(look, r) * (u * 1.8 - 0.9)) * big;
    n = look;
  } else {
    // A shut bud is wound up a little.
    float turn = position.x + own.z + (kind == 1.0 ? 0.75 * u * u * (1.0 - opened(normal.x, normal.y, u)) : 0.0);
    vec3 er = x * cos(turn) + y * sin(turn), et = y * cos(turn) - x * sin(turn);
    if (kind == 1.0) {
      float whorl = normal.x, chance = normal.y;
      vec2 at = vec2(0.019 + (3.0 - whorl) * 0.0032, 0.0);
      for (int i = 0; i < 10; i++) {
        float h = heading(whorl, chance, u * (float(i) + 0.5) * 0.1);
        at += vec2(sin(h), cos(h)) * position.y * u * 0.1;
      }
      float h = heading(whorl, chance, u), k = opened(whorl, chance, u);
      vec3 back = er * cos(h) - f * sin(h);
      // Shut, it's wrapped round the others. Open, it's a shallow gutter with a soft edge.
      float roll = mix(max(0.03, at.x) * 1.02, max(0.06, position.z * mix(2.6, 1.25, u * u)), k), bend = v * position.z / roll;
      p = er * at.x + f * at.y + et * sin(bend) * roll + back * (cos(bend) - 1.0) * roll;
      float ruffle = k * v * v * position.z * 0.16 * sin(u * 11.0 + chance * 30.0 + v * 2.0);
      p += back * ruffle;
      n = back * cos(bend) + et * sin(bend);
      vFar = at.x;
      vSelf.w = k;
    } else {
      // A long style and a spray of stamens, folded up in the bud.
      float k = smoothstep(0.28, 1.0, own.x);
      bool ring = normal.x > 1.5;
      float lean = kind == 2.0 ? (ring ? 0.42 + 0.3 * normal.y : 0.12 + 0.62 * normal.x + (normal.y - 0.5) * 0.24) * k : 0.0;
      float curl = kind == 2.0 ? (ring ? -0.5 : 0.75 * (normal.y - 0.35)) * k : 0.0;
      float reach = kind == 2.0 ? position.y : 0.37;
      float s = kind == 4.0 ? 1.0 : u;
      vec3 droop = vec3(0.0, -0.10, 0.0) * k;
      float h = lean + curl * s * 0.5;
      p = (f * cos(h) + er * sin(h)) * reach * s * (0.72 + 0.28 * k) + er * (ring ? 0.02 : 0.011) * (kind == 2.0 ? 1.0 : 0.0);
      // They sink on to the lower petals and turn up again at the end.
      p += kind == 2.0 ? (ring ? vec3(0.0) : droop * (1.5 * s * (1.0 - s) * 1.6 + 0.2 * s) ) : droop * s * (1.3 - 0.9 * s);
      if (kind == 2.0) p += et * v * position.z * max(0.0018, hair);
      if (kind == 3.0) p += er * (0.0052 - 0.0014 * s) * max(1.0, hair / 0.0045);
      if (kind == 4.0) {
        float open_ = 0.3 + k * (0.75 + 0.9 * u);
        p += (er * sin(open_) + f * cos(open_)) * u * position.y + et * v * position.z * max(0.0034, hair);
      }
      n = kind == 3.0 ? er : normalize(f + er * 0.6);
    }
  }
  vFrom = p;
  vec3 w = root + (p + push * 0.4 * sway) * tall;
  vA = a;
  vOpen = own.x;
  vWorld = w;
  vNormalW = n;
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const FRAGMENT = /* glsl */ `${COMMON}${LIGHT}${SHARED}
void main() {
  float kind = floor(vA.z + 0.5), u = vA.x, v = vA.y;
  vec3 look = normalize(uEye - vWorld), n = normalize(vNormalW);
  bool behind = dot(n, look) > 0.0;
  if (!behind) n = -n;
  float shade = 1.0, leafy = 1.0, dark = 0.3 + 0.7 * uNight;
  vec3 base, through, glow = vec3(0.0);
  float far = length(vFrom);
  float px = fwidth(v);
  if (kind == 1.0) {
    float whorl = vSelf.x, chance = vSelf.y, k = vSelf.w, inner = max(0.0, whorl - 1.0) * 0.5;
    float heart = smoothstep(0.2, 0.02, vFar), nerve = smoothstep(0.16, 0.0, abs(v)), line = noise(vec2(v * 5.0 + chance * 40.0, u * 2.0));
    // Fine veins that run together at both ends, as in wet silk.
    float veins = noise(vec2(v * 17.0 + chance * 90.0, u * 3.0)) - 0.5;
    veins *= smoothstep(0.12, 0.03, px);
    base = mix(vec3(0.84, 0.86, 0.86), vec3(1.0, 0.975, 0.93), smoothstep(0.25, 0.75, line));
    base *= 1.0 + 0.16 * veins;
    base = mix(base, vec3(0.80, 0.85, 0.52), heart * 0.8);
    base *= 1.0 - 0.13 * nerve * (1.0 - u);
    // Petals further out lie in the shade of the ones in front of them.
    shade = mix(mix(0.36, 0.86, smoothstep(0.1, 0.44, vFar)), 1.0, inner) * mix(0.6, 1.0, smoothstep(0.03, 0.17, vFar));
    vec3 skin = mix(vec3(0.62, 0.31, 0.29), vec3(0.71, 0.53, 0.40), smoothstep(0.25, 0.75, line * 0.5 + 0.4 * u + 0.15 * nerve));
    skin *= 1.0 + 0.35 * veins;
    float red = whorl < 0.5 ? 1.0 : (whorl < 1.5 ? 0.30 : 0.05) * (behind ? 1.0 : 0.1) * smoothstep(0.9, 0.3, abs(v));
    red = mix(whorl < 0.5 ? 1.0 : 0.55 - 0.45 * u, red, k);
    base = mix(base, skin, red);
    through = mix(vec3(0.62, 0.72, 0.66), skin, red * 0.8) * (0.55 + 0.45 * shade) * (1.0 + 0.3 * veins);
    // Petals drink the moonlight and give it back from inside, most where they're thin.
    float thin = smoothstep(0.0, 0.7, u) * (1.0 - 0.45 * nerve) * (1.0 + 0.5 * veins);
    vec3 moon = mix(vec3(0.57, 0.43, 0.33), vec3(0.42, 0.34, 0.11), heart);
    glow = moon * k * shade * (0.55 + 0.45 * thin) * (1.0 - red * 0.8);
    // A bud is rosy, with pale edges where one petal lies over the next.
    float lap = smoothstep(0.62, 0.97, abs(v));
    glow += mix(vec3(0.25, 0.105, 0.09), vec3(0.38, 0.28, 0.21), lap * 0.45 + 0.4 * u) * (1.0 - k) * (whorl < 0.5 ? 0.9 : 1.35);
    glow += skin * red * k * 0.22;
  } else if (kind == 2.0 || kind == 3.0 || kind == 4.0) {
    float anther = kind == 2.0 ? smoothstep(0.935, 0.945, u) : 0.0;
    base = mix(vec3(0.95, 0.96, 0.84), vec3(0.97, 0.84, 0.52), anther);
    if (kind == 2.0) base = mix(base, vec3(0.80, 0.86, 0.52), smoothstep(0.35, 0.0, u));
    if (kind == 4.0) base = vec3(0.98, 0.97, 0.80);
    through = base;
    shade = kind == 4.0 ? 1.0 : 0.45 + 0.55 * u;
    if (kind == 4.0) n = normalize(n + look * 2.0);
    leafy = 0.3;
    glow = base * vec3(0.52, 0.42, 0.30) * (kind == 4.0 ? 1.0 : 0.35 + 0.65 * u) * smoothstep(0.2, 0.8, vOpen);
  } else if (kind == 7.0) {
    base = vec3(0.98, 0.86, 0.50);
    through = base;
    glow = base * 0.3;
  } else if (kind == 5.0 || kind == 8.0) {
    float lines = noise(vec2(v * 14.0, u * 5.0));
    base = mix(vec3(0.60, 0.34, 0.30), vec3(0.50, 0.50, 0.32), smoothstep(0.1, 0.95, u) * 0.6 + 0.35 * lines);
    if (kind == 8.0) base = mix(vec3(0.66, 0.33, 0.28), vec3(0.80, 0.56, 0.42), u);
    through = vec3(0.7, 0.45, 0.32);
    leafy = 0.4;
    glow = base * 0.16 + mix(vec3(0.16, 0.07, 0.06), vec3(0.30, 0.25, 0.15), vOpen) * exp(-u * 7.0) * (kind == 5.0 ? 1.0 : 0.3);
  } else if (kind == 6.0) {
    base = mix(vec3(0.60, 0.52, 0.40), vec3(0.42, 0.33, 0.25), noise(vec2(u * 20.0, v * 3.0)));
    through = base;
    leafy = 0.0;
  } else {
    // A waxy blade: dark, with a pale midrib, faint ribs out to the notches, and a red margin where it's young.
    float teeth = vSelf.x, age = vSelf.y, chance = vSelf.z, off = abs(v);
    float wash = noise(vec2(u * 5.0 + chance * 20.0, v * 1.6 + chance * 7.0)), edge = smoothstep(0.72, 1.0, off);
    base = mix(vec3(0.20, 0.36, 0.22), vec3(0.42, 0.56, 0.29), smoothstep(0.25, 0.8, wash));
    base = mix(base, vec3(0.52, 0.60, 0.30), age * 0.45);
    float notch = fract(u * teeth + (v > 0.0 ? 0.0 : 0.5) + 0.5) - 0.5;
    float rib = smoothstep(0.10 + px * 2.0, 0.0, abs(notch + 0.34 * (1.0 - off))) * smoothstep(0.1, 0.35, off) * (1.0 - 0.5 * off);
    base = mix(base, vec3(0.60, 0.68, 0.42), rib * 0.28);
    base = mix(base, vec3(0.66, 0.72, 0.45), smoothstep(0.15, 0.03, off) * 0.6);
    base = mix(base, vec3(0.62, 0.30, 0.27), edge * (0.3 + 0.5 * age) * smoothstep(0.3, 0.6, wash + 0.3 * age));
    // A small cushion of felt sits in every notch.
    float felt = smoothstep(0.17, 0.08, length(vec2(notch * 1.1, (1.0 - off) * 1.3)));
    base = mix(base, vec3(0.84, 0.78, 0.64), felt * 0.85);
    base = mix(base, vec3(0.46, 0.36, 0.25), smoothstep(0.1, 0.0, u) * 0.8);
    base *= 0.9 + 0.25 * noise(vec2(u * 60.0, v * 9.0));
    through = mix(vec3(0.46, 0.58, 0.24), vec3(0.72, 0.42, 0.26), edge * 0.6);
    leafy = 0.5;
    shade = mix(0.55, 1.0, smoothstep(0.0, 0.3, u));
    // Wax gives back a little of the sky.
    vec3 away = reflect(-look, n);
    glow = byHeight(uMist, vWorld.y + 8.0) * smoothstep(0.2, 0.95, away.y + 0.2 * wash) * 0.14;
  }
  if (kind == 0.0 || kind == 5.0 || kind == 6.0) {
    // White petals throw some of their light back on the stems.
    float near = exp(-far * far * 3.2) * vOpen * (0.45 + 0.55 * max(0.0, dot(n, normalize(-vFrom + vec3(0.0, 0.0, 0.25)))));
    glow += base * vec3(0.95, 0.98, 0.80) * near * 0.5;
  }
  gl_FragColor = air(lit(base, through, n, shade, leafy, vWorld) + glow * dark, vMist, vWorld);
}`;

/** One branch of the limb that carries the flowers: a smooth line through points, and how thick it is at each of them. */
export interface Branch {
  points: Vector3[];
  thick: number[];
}
/**
 * A limb that grows from `source` through every one of `feet`, and forks where it has to. Each foot is reached from the nearest one
 * below it, so it climbs like a real branch. `places` says on which branch a foot is, and how far along, 0 to 1.
 */
export function limbThrough(source: Vector3, feet: readonly Vector3[], size: number) {
  interface Node {
    at: Vector3;
    foot: number;
    next: Node[];
    load: number;
  }
  const start: Node = { at: source, foot: -1, next: [], load: 0 };
  const grown: Node[] = [];
  [...feet.keys()]
    .sort((a, b) => feet[a].y - feet[b].y || a - b)
    .forEach((foot) => {
      const at = feet[foot];
      // Sideways costs more than up, and a fork costs a little too.
      const cost = (n: Node) => Math.hypot((n.at.x - at.x) * 1.25, n.at.y - at.y, n.at.z - at.z) + n.next.length * size * 0.5;
      const from = grown.length ? grown.reduce((best, n) => (cost(n) < cost(best) ? n : best)) : start;
      const node: Node = { at, foot, next: [], load: 0 };
      from.next.push(node);
      grown.push(node);
    });
  const weigh = (n: Node): number => (n.load = 1 + n.next.reduce((sum, m) => sum + weigh(m), 0));
  weigh(start);
  const thickFor = (load: number) => size * (0.03 + 0.024 * Math.sqrt(load));

  const branches: Branch[] = [];
  const places: { branch: number; at: number }[] = [];
  const grow = (before: Vector3, from: Node, first: Node) => {
    const branch: Branch = { points: [], thick: [] };
    const which = branches.push(branch) - 1;
    const on: [Node, number][] = [];
    const put = (p: Vector3, r: number) => branch.points.push(p) && branch.thick.push(r);
    if (from !== start) put(before, thickFor(first.load) * 0.8);
    put(from.at, thickFor(first.load) * (from === start ? 1.25 : 1));
    let last = from;
    for (let node: Node | undefined = first; node; ) {
      // Wood never grows quite straight.
      const way = node.at.clone().sub(last.at);
      const bow = new Vector3(-way.y, Math.abs(way.x) * 0.35, way.x * 0.3).multiplyScalar((branches.length + node.foot) % 2 ? 0.16 : -0.12);
      put(last.at.clone().lerp(node.at, 0.5).add(bow), thickFor(node.load) * 1.05);
      on.push([node, branch.points.length]);
      put(node.at, thickFor(node.load));
      const [main, ...others]: Node[] = [...node.next].sort((a, b) => b.load - a.load || a.foot - b.foot);
      const under = last.at.clone().lerp(node.at, 0.86);
      for (const other of others) grow(under, node, other);
      last = node;
      node = main;
    }
    // Past the last foot it thins out to nothing.
    const end = last.at;
    const way = end.clone().sub(branch.points[branch.points.length - 2]).normalize().multiplyScalar(size * 0.7);
    put(end.clone().addScaledVector(way, 0.5).add(new Vector3(0, size * 0.06, 0)), thickFor(0) * 0.62);
    put(end.clone().add(way).add(new Vector3(size * 0.1, size * 0.02, 0)), size * 0.004);
    for (const [node, i] of on) places[node.foot] = { branch: which, at: i / (branch.points.length - 1) };
  };
  for (const first of start.next) grow(source, start, first);
  return { branches, places };
}
const curveOf = ({ points }: Branch) => new CatmullRomCurve3(points, false, 'centripetal');
const thickAt = ({ thick }: Branch, t: number) => {
  const i = Math.min(thick.length - 2, Math.floor(t * (thick.length - 1)));
  const k = t * (thick.length - 1) - i;
  return mix(thick[i], thick[i + 1], k * k * (3 - 2 * k));
};

function limbShape(branches: readonly Branch[], size: number, quality: Air['quality']) {
  const fine = FINE[quality];
  const rich = quality === 'rich';
  const m = createMould();
  const random = createRandom(61);
  const bark = (t: number, thick: number) => [t, thick, 0, 1] as const;
  branches.forEach((branch, b) => {
    const curve = curveOf(branch);
    const rows = Math.max(6, Math.round(curve.getLength() / (fine.limb[0] * 1)));
    const line = Array.from({ length: rows + 1 }, (_, j) => curve.getPoint(j / rows));
    const sides = fine.limb[1];
    pipe(
      m,
      line,
      sides,
      (j, angle) => {
        const r = thickAt(branch, j / rows);
        if (!rich) return r;
        // Long ridges in the bark, knots here and there, and cushions of moss.
        const run = (j / rows) * curve.getLength();
        return r * (1 + 0.22 * (hills(angle * 2.5, run * 2.2, b) - 0.5) + 0.34 * Math.max(0, hills(run * 2.6, angle * 0.9, b + 7) - 0.66));
      },
      (j, k) => bark(j / rows, k / sides),
      '#6d6455',
    );
    // Bare twigs that end in a point.
    const few = Math.round((fine.twigs * curve.getLength()) / 3.4);
    for (let i = 0; i < few; i++) {
      const t = mix(0.12, 0.97, (i + random()) / few);
      const at = curve.getPoint(t);
      const along = curve.getTangent(t);
      const way = new Vector3(random.between(-1, 1), random.between(-0.2, 1), random.between(-1, 0.25)).addScaledVector(along, 0.9).normalize();
      const long = size * random.between(0.2, 0.62);
      const thin = Math.min(0.016 * size, thickAt(branch, t) * 0.5);
      const crook = new Vector3(random.between(-1, 1), random.between(0, 1), random.between(-1, 1)).multiplyScalar(0.22 * long);
      const points = Array.from({ length: 9 }, (_, j) => at.clone().addScaledVector(way, (j / 8) * long).addScaledVector(crook, Math.sin((j / 8) * 4.2) * (j / 8)));
      pipe(m, points, 5, (j) => mix(thin, 0.0012, j / 8) * (j % 3 ? 1 : 1.18), (j, k) => [0.5, k / 5, 0, j / 8], '#6d6455');
    }
  });
  return m.build();
}

export function createFlowers(air: Air, count: number): Flowers {
  const random = createRandom(99);
  const each = (size: number, fill: (i: number) => readonly number[]) => new InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => fill(i)).flat()), size);
  const spot = each(4, () => [0, 0, 0, 0]).setUsage(DynamicDrawUsage);
  const own = each(4, (i) => [0, random.between(-0.55, 0.45), random() * 6.28, (i * 0.618034) % 1]).setUsage(DynamicDrawUsage);
  const lie = each(4, () => [0, 1, 0, 0.06]).setUsage(DynamicDrawUsage);
  const way = new Vector3();
  // A bud points up and to one side, and turns to you as it opens.
  const bud = each(3, (i) => way.set((i % 2 ? -1 : 1) * random.between(0.3, 0.65), 1, random.between(0.35, 0.65)).normalize().toArray());
  const face = each(3, (i) => way.set((i % 2 ? -1 : 1) * random.between(0.1, 0.5), random.between(0.08, 0.4), 1).normalize().toArray());

  const sphere = new Sphere();
  const shape: BufferGeometry = flowerShape(air.quality);
  const plants = new InstancedBufferGeometry();
  plants.index = shape.index;
  for (const name of ['position', 'normal', 'a', 'color']) plants.setAttribute(name, shape.getAttribute(name));
  for (const [name, attribute] of Object.entries({ spot, own, bud, face, lie })) plants.setAttribute(name, attribute);
  plants.instanceCount = count;
  plants.boundingSphere = sphere;
  const material = new ShaderMaterial({ uniforms: air.uniforms, side: DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT });

  const wood = createPaint(air, {
    declare: 'varying vec4 vOwn;',
    attributes: 'attribute vec4 a;',
    bend: 'vOwn = a;',
    paint: /* glsl */ `
      float ridge = noise(vec2(vOwn.y * 13.0, dot(vLocal, vec3(1.3, 2.1, 0.7)))), coarse = noise3(vLocal * 7.0), crumb = noise3(vLocal * vec3(34.0, 30.0, 36.0));
      base = mix(vec3(0.42, 0.345, 0.285), vec3(0.74, 0.655, 0.54), smoothstep(0.3, 0.62, ridge * 0.6 + crumb * 0.4));
      base = mix(base, vec3(0.80, 0.82, 0.68), smoothstep(0.60, 0.66, noise3(vLocal * 5.0 + 3.0) + 0.12 * (crumb - 0.5)) * 0.7);
      float moss = smoothstep(0.58, 0.72, 0.6 * n.y + 0.5 * coarse + 0.25 * (crumb - 0.5)) * step(0.999, vOwn.w);
      base = mix(base, mix(vec3(0.36, 0.50, 0.20), vec3(0.70, 0.80, 0.38), crumb), moss * 0.95);
      n = normalize(n + (crumb - 0.5) * (0.16 + 0.4 * moss));
      shade = 0.8 + 0.2 * ridge;`,
  });
  const limb = new Mesh<BufferGeometry, ShaderMaterial>(createMould().build(), wood);
  const empty = () => new Float32Array(9);
  for (const name of ['position', 'normal', 'color']) limb.geometry.setAttribute(name, new BufferAttribute(empty(), 3));
  limb.geometry.setAttribute('a', new BufferAttribute(new Float32Array(12), 4));
  limb.geometry.setIndex([0, 1, 2]);
  limb.geometry.boundingSphere = sphere;
  const group = new Group();
  group.add(new Mesh(plants, material), limb);

  const blooms = Array.from({ length: count }, () => ({ at: new Vector3(), size: 0, ease: { amount: 0, target: 0, speed: 0 } as Ease }));
  /** Whether a flower has moved since the limb was grown. */
  let moved = false;
  function growLimb() {
    moved = false;
    const size = blooms.reduce((sum, b) => sum + b.size, 0) / count;
    if (!size || blooms.some((b) => !b.size)) return;
    const feet = blooms.map((b) => new Vector3(...FOOT).multiplyScalar(b.size).add(b.at));
    const { branches, places } = limbThrough(new Vector3(SOURCE.x, SOURCE.y, SOURCE.z), feet, size);
    const curves = branches.map(curveOf);
    places.forEach(({ branch, at }, i) => {
      const along = curves[branch].getTangent(at);
      lie.setXYZW(i, along.x, along.y, along.z, thickAt(branches[branch], at) / blooms[i].size);
    });
    lie.needsUpdate = true;
    limb.geometry.dispose();
    limb.geometry = limbShape(branches, size, air.quality);
    limb.geometry.computeBoundingSphere();
  }
  return {
    group,
    place(which, at, size) {
      const bloom = blooms[which];
      if (bloom.size === size && bloom.at.equals(at)) return;
      bloom.at.copy(at);
      bloom.size = size;
      moved = true;
      spot.setXYZW(which, at.x, at.y, at.z, size);
      spot.needsUpdate = true;
      sphere.center.set(0, 0, 0);
      for (const b of blooms) sphere.center.addScaledVector(b.at, 1 / count);
      sphere.radius = 0;
      for (const b of blooms) sphere.radius = Math.max(sphere.radius, b.at.distanceTo(sphere.center) + 2.2 * b.size);
    },
    grow(amount) {
      const k = Math.max(amount, 0.0001);
      group.scale.setScalar(k);
      group.position.set(SOURCE.x, SOURCE.y, SOURCE.z).multiplyScalar(1 - k);
    },
    open(which, amount) {
      blooms[which].ease.target = amount;
    },
    at: (which) => blooms[which].at,
    step({ dt }) {
      if (moved) growLimb();
      blooms.forEach(({ ease }, i) => {
        if (dt) settle(ease, dt, 1.35);
        else [ease.amount, ease.speed] = [ease.target, 0];
        own.setX(i, ease.amount);
      });
      own.needsUpdate = true;
    },
    dispose() {
      plants.dispose();
      shape.dispose();
      limb.geometry.dispose();
      material.dispose();
      wood.dispose();
    },
  };
}
