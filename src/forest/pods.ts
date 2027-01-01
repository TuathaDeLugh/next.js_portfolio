import { type BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Sphere, Vector3 } from 'three';
import { type Air, createMould, createPaint, createRandom, mix, type Part } from './kit';

/** Seed pods of the provision tree, Pachira aquatica, hanging from a bough. */
export interface Pods extends Part {
  /** `at` is the middle of the pod, and its stem goes straight up to the height `hangFrom`. It can be called on every frame. */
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
const STALK = 0.022;
const TOP = TALL / 2;

// The back of a valve is a line that starts outwards at the stalk, runs down and comes in again at the tip. Only its direction is
// written down. The same numbers go into the shader, which adds the opening to that direction, so a valve bends and never stretches.
const WIDEST = 0.47;
const SHOULDER = 2.15;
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
const heading = (u: number, taper: number) => (u < WIDEST ? (Math.PI / 2) * (1 - u / WIDEST) ** SHOULDER : -POINT * ((u - WIDEST) / (1 - WIDEST)) ** taper);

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

/** What a corner belongs to. */
const KIND = { stem: 0, rind: 1, flesh: 2, seed: 3, leaf: 4, cut: 5 } as const;

/** One pod, shut, with its stem from 0 to 1 and its leaves. `a` is how far along, how far across, what it is, and which valve, or how freely a leaf moves. */
function podShape() {
  const m = createMould();
  const random = createRandom(41);
  const rows = [0, 0.035, 0.085, 0.15, 0.235, 0.345, 0.475, 0.61, 0.735, 0.85, 0.94, 1];
  const across = [-1, -0.56, 0, 0.56, 1];

  for (let i = 0; i < VALVES; i++) {
    // The gap between two valves is in front, so that the seeds can be seen.
    const middle = Math.PI / 2 + (i * 2 + 1) * HALF;
    const skin = (v: number, u: number, inner: boolean) => {
      const { r, y, turn } = hull(u);
      const angle = middle + v * HALF;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const thick = inner ? 0.008 + 0.031 * Math.sqrt(Math.sin(Math.PI * Math.min(1, u * 0.96 + 0.02))) * (1 - 0.3 * v ** 4) : 0;
      const wide = Math.max(0, r * (1 - 0.035 * v ** 4) - thick * Math.cos(turn));
      // Each valve is a little rounder than the whole, which is what makes a seam.
      const tilt = inner ? 0 : 0.42 * Math.sign(v) * v ** 4;
      const n = new Vector3(c * Math.cos(turn) - s * tilt, Math.sin(turn), s * Math.cos(turn) + c * tilt).normalize().multiplyScalar(inner ? -1 : 1);
      return { p: [c * wide, y - thick * Math.sin(turn), s * wide] as const, n: [n.x, n.y, n.z] as const };
    };
    for (const inner of [false, true]) {
      const first = m.corners;
      rows.forEach((u, j) => {
        across.forEach((v) => {
          const { p, n } = skin(v, u, inner);
          m.corner(p, n, '#ffffff', [u, v, inner ? KIND.flesh : KIND.rind, i]);
        });
        if (j) for (let k = 0; k < across.length - 1; k++) m.face(...[0, 1, 6, 5].map((o) => first + (j - 1) * across.length + k + o));
      });
    }
    // The cut edges, between the rind and the flesh.
    for (const v of [-1, 1]) {
      const first = m.corners;
      const angle = middle + v * HALF;
      rows.forEach((u, j) => {
        for (const inner of [false, true]) m.corner(skin(v, u, inner).p, [-Math.sin(angle) * v, 0, Math.cos(angle) * v], '#ffffff', [u, inner ? 0 : 1, KIND.cut, i]);
        if (j) m.face(...[0, 1, 3, 2].map((o) => first + (j - 1) * 2 + o));
      });
    }
  }

  const ball = (at: Vector3, r: Vector3, sides: number, rings: number, kind: number, own: number, lean: Quaternion) => {
    const first = m.corners;
    const [p, n] = [new Vector3(), new Vector3()];
    for (let j = 0; j <= rings; j++)
      for (let k = 0; k <= sides; k++) {
        const [up, round] = [(j / rings) * Math.PI, (k / sides) * Math.PI * 2];
        n.set(Math.sin(up) * Math.cos(round), Math.cos(up), Math.sin(up) * Math.sin(round));
        p.copy(n).multiply(r).applyQuaternion(lean).add(at);
        n.divide(r).applyQuaternion(lean).normalize();
        m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], '#ffffff', [k / sides, 1 - (2 * j) / rings, kind, own]);
        if (j && k) {
          const q = first + j * (sides + 1) + k;
          if (j < rings) m.face(q, q - 1, q - sides - 2);
          if (j > 1) m.face(q, q - sides - 2, q - sides - 1);
        }
      }
  };
  ball(new Vector3(0, 0.07, 0), new Vector3(0.1, 0.25, 0.1), 7, 5, KIND.flesh, 9, new Quaternion());
  const seeds: [number, number, number][] = [[4, 0.158, 0.078], [5, 0.035, 0.1], [4, -0.088, 0.084], [1, -0.192, 0.014]];
  seeds.forEach(([count, y, r], ring) => {
    for (let i = 0; i < count; i++) {
      const angle = ((i + (ring % 2 ? 0.5 : 0.1)) / count) * Math.PI * 2 + random.between(-0.15, 0.15);
      const at = new Vector3(Math.cos(angle) * r, y + random.between(-0.014, 0.014), Math.sin(angle) * r);
      const lean = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(Math.cos(angle) * 0.5, random.between(0.5, 1), Math.sin(angle) * 0.5).normalize());
      ball(at, new Vector3(0.067, 0.073, 0.062).multiplyScalar(random.between(0.93, 1.05)), 8, 4, KIND.seed, random(), lean);
    }
  });

  // The stem. Its height is only known once it hangs somewhere, so here it's one metre tall.
  const sides = 5;
  const heights = [-0.002, 0.004, 0.013, 0.03, 0.1, 0.25, 0.42, 0.6, 0.8, 1];
  const first = m.corners;
  heights.forEach((t, j) => {
    const r = j < 4 ? [0.001, 0.038, 0.026, 0.016][j] : mix(0.0125, 0.019, t) + (j % 3 ? 0 : 0.002);
    for (let k = 0; k <= sides; k++) {
      const [c, s] = [Math.cos((k / sides) * Math.PI * 2), Math.sin((k / sides) * Math.PI * 2)];
      m.corner([c * r, t, s * r], [c, j < 3 ? 0.6 : 0, s], '#ffffff', [t, 0, KIND.stem, 0]);
      if (j && k) m.face(...[0, -1, -sides - 2, -sides - 1].map((o) => first + j * (sides + 1) + k + o));
    }
  });

  // Leaves like open hands, on long stalks.
  const up = new Vector3(0, 1, 0);
  for (const [h, angle, long, fingers] of [[0.6, 0.35, 0.36, 6], [0.74, 2.75, 0.38, 6], [0.92, 4.4, 0.34, 5]]) {
    const out = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const side = new Vector3().crossVectors(up, out);
    const palm = out.clone().multiplyScalar(0.2).addScaledVector(up, h + 0.1);
    const stalk = m.corners;
    for (const [t, r] of [[0, 0.009], [0.55, 0.006], [1, 0.006]])
      for (const v of [-1, 1]) {
        const p = new Vector3().addScaledVector(up, h).lerp(palm, t).addScaledVector(up, Math.sin(t * Math.PI) * 0.025 + v * r);
        m.corner([p.x, p.y, p.z], [side.x, 0, side.z], '#ffffff', [0, 0, KIND.leaf, t * 0.3]);
      }
    for (const o of [0, 2]) m.face(stalk + o, stalk + o + 1, stalk + o + 3, stalk + o + 2);
    const forward = out.clone().multiplyScalar(0.9).addScaledVector(up, -0.42).normalize();
    for (let i = 0; i < fingers; i++) {
      const spread = mix(-2.05, 2.05, i / (fingers - 1)) + random.between(-0.1, 0.1);
      const way = forward.clone().multiplyScalar(Math.cos(spread)).addScaledVector(side, Math.sin(spread));
      const reach = long * (0.68 + 0.32 * Math.cos(spread * 0.7)) * random.between(0.93, 1.07);
      const face = new Vector3().crossVectors(side, forward).multiplyScalar(-1).normalize();
      if (face.y < 0) face.negate();
      const wide = new Vector3().crossVectors(face, way).normalize();
      const start = m.corners;
      const shape: [number, number][] = [[0, 0.06], [0.28, 0.72], [0.56, 1], [0.83, 0.56], [1, 0]];
      shape.forEach(([t, w], j) => {
        for (const v of [-1, 0, 1]) {
          const half = w * reach * 0.165;
          const p = palm.clone().addScaledVector(way, reach * t * (1 - 0.1 * t)).addScaledVector(up, -reach * 0.42 * t * t).addScaledVector(wide, v * half).addScaledVector(face, Math.abs(v) * half * 0.4);
          const n = face.clone().addScaledVector(wide, -v * 0.36).addScaledVector(way, 0.5 * t).normalize();
          m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], '#ffffff', [t, v, KIND.leaf, 0.3 + 0.7 * t]);
        }
        if (j) for (const o of [0, 1]) m.face(...(j === shape.length - 1 ? [0, 1, 4] : [0, 1, 4, 3]).map((k) => start + (j - 1) * 3 + o + k));
      });
    }
  }
  return outwards(m.build());
}

/** The painter tells the front of a triangle from its back by the order of its corners, so they have to agree with the way it faces. */
function outwards(shape: BufferGeometry) {
  const [position, normal, index] = [shape.getAttribute('position'), shape.getAttribute('normal'), shape.index!];
  const [a, b, c, n, side] = [0, 1, 2, 3, 4].map(() => new Vector3());
  for (let i = 0; i < index.count; i += 3) {
    const at = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, at[k]));
    n.set(0, 0, 0);
    for (const k of at) n.add(side.fromBufferAttribute(normal, k));
    if (b.sub(a).cross(c.sub(a)).dot(n) < 0) {
      index.setX(i + 1, at[2]);
      index.setX(i + 2, at[1]);
    }
  }
  return shape;
}

const f = (v: number) => v.toFixed(5);
const OPENING = /* glsl */ `
attribute vec4 a;
/** How far open, how high the stem goes, how it's bent, and how far the pod tips towards you when it opens. */
attribute vec4 pod;
attribute vec3 tint;
float heading(float u) { return u < ${f(WIDEST)} ? 1.570796 * pow(1.0 - u / ${f(WIDEST)}, ${f(SHOULDER)}) : ${f(-POINT)} * pow((u - ${f(WIDEST)}) / ${f(1 - WIDEST)}, ${f(HULL.taper)}); }
/** The tip curls away first, and then the whole valve swings out from its hinge. */
float lift(float u, float k) { return k * (0.62 * k * smoothstep(0.0, 0.4, u) + 2.35 * u * u); }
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
float valve(float which, float amount) { float late = mod(which * 2.0, 5.0) * 0.035; return smoothstep(late, 0.86 + late, amount); }
`;

const BEND = /* glsl */ `
  float kind = a.z, k = pod.x;
  if (kind == 1.0 || kind == 5.0 || (kind == 2.0 && a.w < 5.0)) {
    k = valve(a.w, pod.x);
    float way = 1.570796 + (a.w * 2.0 + 1.0) * ${f(HALF)};
    vec3 er = vec3(cos(way), 0.0, sin(way)), et = vec3(-er.z, 0.0, er.x);
    vec2 was = back(a.x, 0.0), now = back(a.x, k);
    float angle = lift(a.x, k), c = cos(angle), s = sin(angle);
    vec2 off = vec2(dot(p, er), p.y) - was, face = vec2(dot(n, er), n.y);
    p = er * (now.x + off.x * c - off.y * s) + et * dot(p, et) + vec3(0.0, now.y + off.y * c + off.x * s, 0.0);
    n = er * (face.x * c - face.y * s) + et * dot(n, et) + vec3(0.0, face.y * c + face.x * s, 0.0);
  } else if (kind == 2.0 || kind == 3.0) {
    // With nothing round them any more, the seeds swell and settle.
    p = p * (1.0 + 0.24 * k) - vec3(0.0, 0.03 * k, 0.0);
  } else if (kind == 0.0) {
    p.y = ${f(TOP)} + p.y * (pod.y - ${f(TOP)});
  }
  if (kind != 0.0 && kind != 4.0) {
    float tip = pod.w * smoothstep(0.1, 1.0, pod.x), c = cos(tip), s = sin(tip);
    p.y -= ${f(TOP)};
    p.yz = vec2(p.y * c + p.z * s, p.z * c - p.y * s);
    p.y += ${f(TOP)};
    n.yz = vec2(n.y * c + n.z * s, n.z * c - n.y * s);
  } else {
    float along = clamp((p.y - ${f(TOP)}) / (pod.y - ${f(TOP)}), 0.0, 1.0);
    p.xz += vec2(0.8, 0.6) * pod.z * sin(along * 3.14159) * (1.0 - 0.35 * along) + vec2(-0.3, 0.5) * pod.z * sin(along * 9.0) * 0.16;
    if (kind == 4.0) {
      mat3 own = mat3(instanceMatrix);
      p += (wind((modelMatrix * instanceMatrix[3]).xyz, a.w, p.y + tint.z * 3.0) * own) / dot(own[0], own[0]) * 0.3;
    }
  }
  vOwn = vec4(a.xyz, k);
  vSelf = a.w;
  vTint = tint;
`;

const PAINT = /* glsl */ `
  float kind = floor(vOwn.z + 0.5), k = vOwn.w, along = vOwn.x, across = vOwn.y;
  vec3 look = normalize(uEye - vWorld);
  float rim = 1.0 - abs(dot(n, look));
  // Turned, so that the grid of the noise never lines up with the pod.
  vec3 skew = vec3(dot(vLocal, vec3(0.8, 0.36, 0.48)), dot(vLocal, vec3(-0.6, 0.48, 0.64)), dot(vLocal, vec3(0.0, -0.8, 0.6)));
  float grain = noise3(skew * 62.0);
  float core = length(vLocal.xz);
  if (kind == 1.0) {
    // Brown velvet: the light catches the hairs at the edges, and the hairs lie in patches.
    float patches = noise3(skew * 8.0 + vTint.z * 9.0);
    float ribs = noise(vec2(across * 7.0 + vSelf * 11.0, along * 2.6));
    base = mix(vec3(0.39, 0.235, 0.155), vec3(0.57, 0.385, 0.26), 0.16 + 0.5 * patches + 0.24 * ribs);
    base = mix(base, vec3(0.50, 0.44, 0.25), 0.35 * smoothstep(0.22, 0.0, along + 0.1 * patches));
    base *= 0.9 + 0.2 * grain;
    float seam = smoothstep(0.80, 1.0, abs(across) + 0.05 * (patches - 0.5));
    base = mix(base, vec3(0.24, 0.125, 0.085), seam * 0.72 * (1.0 - 0.6 * k));
    base += vec3(0.34, 0.22, 0.13) * pow(rim, 2.2) * (1.0 - seam);
    base *= vTint.y;
    base = mix(base, base * vec3(1.1, 0.94, 0.82), vTint.x);
  } else if (kind == 2.0 || kind == 5.0) {
    // Cream flesh, in fibres that run from the stalk to the tip, and sunlight that has got in.
    float fibre = noise(vec2(across * 9.0 + vSelf * 5.0, along * 5.0)) * 0.6 + grain * 0.4;
    float deep = vSelf > 5.0 ? 0.5 : smoothstep(0.75, 0.05, along);
    base = mix(vec3(0.90, 0.80, 0.66), vec3(0.99, 0.93, 0.84), fibre);
    base = mix(base, vec3(1.0, 0.72, 0.38), deep * 0.6);
    float dents = vSelf > 5.0 ? 0.0 : smoothstep(0.55, 0.8, noise(vec2(across * 1.7 + vSelf * 3.0, along * 7.0))) * smoothstep(0.85, 0.5, along);
    base = mix(base, vec3(0.78, 0.55, 0.36), dents * 0.55);
    // The cut shows the dark rind and the pale flesh under it.
    float skin = kind == 5.0 ? smoothstep(0.42, 0.62, across + 0.12 * (fibre - 0.5)) : smoothstep(0.9, 1.0, abs(across)) * 0.35;
    base = mix(base, vec3(0.50, 0.28, 0.16), skin);
    base *= 0.94 + 0.3 * k * deep;
    // Between the seeds it's a hollow, full of warm light.
    if (vSelf > 5.0) base = mix(vec3(0.66, 0.40, 0.20), vec3(1.0, 0.75, 0.44), smoothstep(-0.05, 0.28, vLocal.y)) * (0.75 + 0.35 * k);
    through = vec3(1.0, 0.74, 0.36);
    leafy = 0.55;
  } else if (kind == 3.0) {
    float waver = noise3(vLocal * 24.0);
    float stripe = sin(along * 6.2832 * 8.0 + waver * 6.5 + vSelf * 20.0 + across * 2.2);
    base = mix(vec3(0.42, 0.22, 0.11), vec3(0.64, 0.37, 0.18), noise3(vLocal * 13.0 + vSelf * 7.0));
    base = mix(base, vec3(0.95, 0.83, 0.60), smoothstep(0.55, 0.95, stripe) * (0.1 + 0.9 * smoothstep(0.25, 0.7, noise3(skew * 17.0 + vSelf * 9.0))) * smoothstep(1.0, 0.6, abs(across)) * 0.85);
    base += vec3(1.0, 0.82, 0.55) * pow(max(0.0, dot(n, normalize(look + vec3(0.0, 0.7, 0.0)))), 18.0) * 0.3;
    base = mix(base * vec3(0.62, 0.46, 0.34), base * (1.0 + 0.28 * k), smoothstep(0.045, 0.135, max(core, -vLocal.y * 0.62)));
  } else if (kind == 4.0) {
    float vein = smoothstep(0.1, 0.0, abs(across)) + 0.3 * smoothstep(0.3, 0.0, abs(fract(along * 8.0 - abs(across) * 1.1) - 0.5) - 0.22);
    base = mix(vec3(0.25, 0.42, 0.24), vec3(0.42, 0.60, 0.27), 0.35 + 0.5 * along) * (1.0 + 0.2 * vein);
    through = vec3(0.56, 0.68, 0.25);
    leafy = along > 0.0 ? 1.0 : 0.2;
  } else {
    base = mix(vec3(0.34, 0.27, 0.17), vec3(0.50, 0.44, 0.27), noise(vec2(along * 46.0, vLocal.x * 90.0)));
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

export function createPods(air: Air, count: number): Pods {
  const shape = podShape();
  const own = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  const tints = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
  shape.setAttribute('pod', own);
  shape.setAttribute('tint', tints);
  const material = createPaint(air, {
    declare: 'varying vec4 vOwn; varying vec3 vTint; varying float vSelf;',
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
    });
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
      const ball = mesh.boundingSphere!;
      ball.center.set(0, 0, 0);
      pods.forEach((p) => ball.center.addScaledVector(p.at, 1 / count));
      ball.radius = Math.max(...pods.map((p) => p.at.distanceTo(ball.center) + Math.max(p.hang, p.size) + p.size));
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
          pod.speed.fill(0);
          return;
        }
        settle(pod.open, dt, 3.4);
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
