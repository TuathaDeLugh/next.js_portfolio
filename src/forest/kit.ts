import { BufferAttribute, BufferGeometry, Color, ColorManagement, DataTexture, DoubleSide, LinearFilter, type Object3D, RepeatWrapping, RGFormat, ShaderMaterial, type Side, Vector2, Vector3, Vector4 } from 'three';
import type { Quality } from './quality';
import type { Ball } from './shy';

// Every colour in the forest is mixed the way a painter sees it on screen, so what is typed is what is shown.
ColorManagement.enabled = false;

/** What changes from one frame to the next, for everything that lives in the forest. */
export interface Frame {
  /** Seconds since the start. It stands still when Motion is off. */
  time: number;
  /** Seconds since the last frame, 0 when Motion is off. */
  dt: number;
  eye: Vector3;
  /** Where the pointer looks (x, y, z: a direction from the eye) and how alarming it is (w, 0 to 1). */
  scare: Vector4;
  /** Round things to keep away from: trunks nearby, open leaves, the guide. */
  balls: readonly Ball[];
  /** 0 by day, 1 at night. */
  night: number;
}

/** Anything built for the forest. */
export interface Part {
  group: Object3D;
  step?(frame: Frame): void;
  dispose?(): void;
}

/** An animal. Its group's origin is where it sits or the middle of where it flies. */
export interface Creature extends Part {
  /** Its name in plain English, and in Latin for the field notes. */
  name: string;
  latin: string;
  /** Where its body is now, in the coordinates of its group. Used for clicks, labels and keeping apart. */
  bodies: Ball[];
  /** What a click does. */
  poke?(which: number): void;
}

/** Heights the colours below belong to, in metres. */
export const LEVELS = [0, 8, 24, 33, 50] as const;

const DAY = {
  /** What the distance fades into. */
  mist: ['#2f3a37', '#3f574a', '#698a70', '#c3d0ac', '#f1e6d0'],
  /** The light that falls on things. */
  beam: ['#8f9468', '#a8b071', '#d3d391', '#f3ecb8', '#fff0cf'],
};
const NIGHT = {
  mist: ['#0b1416', '#0e1b1e', '#12262b', '#173138', '#1d3c46'],
  beam: ['#1f3337', '#26403f', '#35565a', '#4a7076', '#6d97a0'],
};

const mixed = (day: readonly string[], night: readonly string[], k: number, into: Color[]) =>
  into.forEach((c, i) => c.set(day[i]).lerp(new Color(night[i]), k));

/** Random numbers to look up, so a pixel doesn't have to work out its own. The second channel is the first one moved by 37 and 17, which makes one look worth two. */
function createGrain() {
  const SIZE = 256;
  const random = createRandom(256);
  const value = Uint8Array.from({ length: SIZE * SIZE }, () => Math.floor(random() * 256));
  const data = new Uint8Array(SIZE * SIZE * 2);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      data[(y * SIZE + x) * 2] = value[y * SIZE + x];
      data[(y * SIZE + x) * 2 + 1] = value[((y + 17) % SIZE) * SIZE + ((x + 37) % SIZE)];
    }
  const texture = new DataTexture(data, SIZE, SIZE, RGFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** The light and the weather, shared by everything that's drawn. */
export function createAir(quality: Quality = 'plain') {
  const five = () => LEVELS.map(() => new Color());
  const uniforms = {
    uTime: { value: 0 },
    uGrain: { value: createGrain() },
    uEye: { value: new Vector3() },
    /** Towards the sun, or the moon. */
    uSun: { value: new Vector3(0.45, 0.5, -0.74).normalize() },
    uMist: { value: five() },
    uBeam: { value: five() },
    uNight: { value: 0 },
    /** Mist per metre. */
    uThick: { value: 0.03 },
    /** 1 when the eye is above the canopy and the mist lies below like a lake. */
    uAbove: { value: 0 },
    /** Where the words are, at most two boxes of them, in pixels: middle x and y from the bottom left, half width and half height. */
    uQuiet: { value: [0, 1].map(() => new Vector4(-9999, -9999, 1, 1)) },
    /** The colour behind the words, and how strongly it settles there. */
    uCalm: { value: new Vector4(1, 1, 1, 0) },
    /** 1 while the page stands at a screenshot, which the calm then leaves alone. */
    uSpare: { value: 0 },
    uScreen: { value: new Vector2(1, 1) },
    /** 1 when mist covers everything, for a place that isn't ready to be seen. */
    uVeil: { value: 0 },
    /** 1 when the forest is an ink drawing on paper, for the field notes. */
    uInk: { value: 0 },
    /** 1 while the forest is painted for the finishing pass, and 0 when it goes straight to the screen. */
    uSheet: { value: 0 },
    /** How much of the light in the air the finishing pass paints, so that nothing else paints it as well. */
    uAired: { value: 0 },
    /** Small lights that fall on what's next to them, such as fireflies: where, and how bright. Only the finishing pass reads them. */
    uLamp: { value: Array.from({ length: 8 }, () => new Vector4()) },
    /** The last three shakes: where, and when. */
    uShake: { value: [0, 1, 2].map(() => new Vector4(0, 0, 0, -99)) },
  };
  return {
    /** How much detail everything that's built with this air may have. It never changes, because the forest is never built again. */
    quality,
    uniforms,
    /** `night` is 0 by day and 1 at night. Dusk, in between, warms up on the way. */
    setNight(night: number) {
      uniforms.uNight.value = night;
      mixed(DAY.mist, NIGHT.mist, night, uniforms.uMist.value);
      mixed(DAY.beam, NIGHT.beam, night, uniforms.uBeam.value);
      const dusk = Math.sin(Math.PI * night);
      const ember = new Color('#d98a5b');
      uniforms.uMist.value.forEach((c, i) => i > 1 && c.lerp(ember, dusk * 0.16 * (i - 1)));
      uniforms.uBeam.value.forEach((c) => c.lerp(ember, dusk * 0.3));
    },
  };
}
export type Air = ReturnType<typeof createAir>;

/** Uniforms and noise. Goes at the top of every shader, vertex or fragment. */
export const COMMON = /* glsl */ `
precision highp float;
uniform float uTime, uNight, uThick, uAbove, uVeil, uInk;
uniform vec3 uEye, uSun;
uniform vec3 uMist[5];
uniform vec3 uBeam[5];
uniform vec4 uQuiet[2];
uniform vec4 uCalm;
uniform float uSpare;
uniform vec2 uScreen;
uniform vec4 uShake[3];

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
/** One of five colours, by height. */
vec3 byHeight(vec3 c[5], float y) {
  vec3 k = mix(c[0], c[1], smoothstep(0.0, 8.0, y));
  k = mix(k, c[2], smoothstep(8.0, 24.0, y));
  k = mix(k, c[3], smoothstep(24.0, 33.0, y));
  return mix(k, c[4], smoothstep(33.0, 50.0, y));
}
/** Wind arrives as gusts that cross the scene, so neighbours move one after another. 0 to 1. */
float gust(vec2 xz) {
  float front = dot(xz, vec2(0.83, 0.31)) * 0.11 - uTime * 0.42;
  float g = noise(vec2(front, dot(xz, vec2(-0.3, 0.8)) * 0.05 + uTime * 0.03));
  return smoothstep(0.35, 0.95, g);
}
/** How far a leaf at world is pushed: flex is 0 where it's held and 1 at its tip. */
vec3 wind(vec3 root, float flex, float phase) {
  float g = gust(root.xz);
  float t = uTime;
  vec3 push = vec3(0.83, -0.25, 0.31) * g * 0.55;
  push += vec3(sin(t * 1.3 + phase * 6.28), sin(t * 1.7 + phase * 9.1) * 0.6, cos(t * 1.1 + phase * 4.7)) * (0.035 + 0.09 * g);
  for (int i = 0; i < 3; i++) {
    float since = t - uShake[i].w;
    float near = exp(-pow(distance(root, uShake[i].xyz) / 1.9, 2.0)) * exp(-since * 1.9) * step(0.0, since);
    push += vec3(sin(since * 17.0 + phase * 6.0), cos(since * 21.0 + phase * 3.0), sin(since * 15.0)) * near * 0.5;
  }
  return push * flex * flex;
}
/** How much mist lies between the eye and something. It comes in clear steps, like layers of paint. root is the whole plant or animal, so one thing is one layer. */
float mistFor(vec3 root, vec3 world) {
  float d = length(vec2(distance(root.xz, uEye.xz), (world.y - uEye.y) * 0.7));
  // It drifts past in banks that lie higher here and lower there.
  float bank = noise(world.xz * 0.06 + vec2(0.0, world.y * 0.12) + uTime * 0.02);
  float m = 1.0 - exp(-max(0.0, d - 3.0) * uThick * (0.72 + 0.56 * bank));
  float s = m * 7.0;
  m = mix(m, (floor(s) + smoothstep(0.3, 0.7, fract(s))) / 7.0, 0.65);
  // Seen from above, mist fills the forest like a lake.
  float shore = 41.0 + 1.6 * bank;
  float lake = 1.0 - exp(-max(0.0, shore - world.y) * 0.34);
  return clamp(1.0 - (1.0 - m) * (1.0 - lake * uAbove), 0.0, 1.0);
}
`;

/** Light and mist for the fragment shader. Goes after COMMON. */
export const LIGHT = /* glsl */ `
uniform sampler2D uGrain;
uniform float uSheet;
/** The same noise as in COMMON, looked up instead of worked out. The lookup names its level of detail, so it may stand in a branch. Pixels use these. Corners keep the exact ones, because they move so slowly. */
float quickNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  return textureLod(uGrain, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).x;
}
float quickNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 two = textureLod(uGrain, (i.xy + vec2(37.0, 17.0) * i.z + f.xy + 0.5) / 256.0, 0.0).xy;
  return mix(two.x, two.y, f.z);
}
#define noise quickNoise
#define noise3 quickNoise3
/** Spots of sun that come through the leaves. 0 to 1. */
float dapple(vec3 world) {
  // The light leans with the sun, but not as low: it comes through where the leaves are thinnest.
  vec2 p = world.xz - world.y * uSun.xz * 0.72;
  float drift = uTime * 0.05;
  float d = noise(p * 0.8 + drift) * 0.62 + noise(p * 2.1 - drift) * 0.38;
  return smoothstep(0.52, 0.74, d);
}
/**
 * base is the colour in plain light and through is the colour when light shines through from behind.
 * shade is 0 in a hollow and 1 in the open. leafy is 1 for a thin leaf and 0 for something solid.
 */
vec3 lit(vec3 base, vec3 through, vec3 n, float shade, float leafy, vec3 world) {
  vec3 beam = byHeight(uBeam, world.y);
  vec3 sky = byHeight(uMist, world.y + 5.0);
  float open = smoothstep(30.0, 46.0, world.y);
  float sun = mix(dapple(world), 1.0, open) * shade;
  float face = dot(n, uSun);
  // Two soft steps of tone, as if laid down with a brush.
  float tone = smoothstep(-0.15, 0.25, face) * 0.55 + smoothstep(0.35, 0.75, face) * 0.45;
  float up = 0.5 + 0.5 * n.y;
  vec3 ambient = (mix(byHeight(uMist, world.y - 4.0) * 0.72, sky * 1.12, up) + 0.13 - 0.07 * uNight) * (0.5 + 0.5 * shade);
  vec3 c = base * (ambient * 1.05 + beam * tone * sun * 0.85);
  float back = smoothstep(0.0, 0.9, -face) * leafy;
  c += through * beam * back * (0.25 + 0.75 * sun) * 0.8;
  return c;
}
/** How far inside the calm behind the words this pixel is, 0 to 1. Its edge is ragged, like a wash that was left to run. */
float calmHere() {
  if (uCalm.a < 0.01) return 0.0;
  float ragged = (noise(gl_FragCoord.xy / uScreen.y * 5.0 + uTime * 0.04) - 0.5) * 0.09;
  float a = length(max(abs(gl_FragCoord.xy - uQuiet[0].xy) - uQuiet[0].zw, 0.0));
  float b = length(max(abs(gl_FragCoord.xy - uQuiet[1].xy) - uQuiet[1].zw, 0.0));
  return (1.0 - smoothstep(0.0, 0.2, min(a, b) / uScreen.y + ragged)) * uCalm.a;
}
/** 1 where something keeps its own colours in the field notes, such as a screenshot. At its own stop the calm spares it as well. */
float keeps = 0.0;
/** The field notes: a thin wash, two directions of hatching for the shade and a line where a surface turns away. Mist thins the ink. */
vec3 inked(float tone, float change, vec3 across, vec3 upwards, float mist, vec3 world) {
  const vec3 PAPER = vec3(0.961, 0.925, 0.847), INK = vec3(0.13, 0.17, 0.15);
  float dark = 1.0 - smoothstep(0.06, 0.62, tone);
  vec2 at = gl_FragCoord.xy / uScreen.y * 900.0;
  at += vec2(sin(at.y * 0.031) + sin(at.y * 0.083 + at.x * 0.02), sin(at.x * 0.027) + sin(at.x * 0.071)) * 1.7;
  float one = abs(fract((at.x + at.y) / 6.5) - 0.5) * 2.0, two = abs(fract((at.x - at.y * 0.8) / 7.5) - 0.5) * 2.0;
  float lines = smoothstep(0.34, 0.1, one - dark * 0.35) * smoothstep(0.22, 0.5, dark) + smoothstep(0.3, 0.08, two - dark * 0.2) * smoothstep(0.6, 0.85, dark);
  vec3 flat_ = cross(across, upwards);
  float turn = abs(dot(flat_, normalize(world - uEye))) / max(length(flat_), 1e-9);
  float outline = smoothstep(0.34, 0.12, turn) + smoothstep(0.05, 0.2, change);
  float ink = clamp(dark * 0.24 + min(lines, 1.0) * 0.5 + min(outline, 1.0) * 0.55, 0.0, 0.92);
  return mix(PAPER, INK, ink * pow(1.0 - clamp(max(mist, uVeil), 0.0, 1.0), 1.25));
}
/** The last step of every shader: the mist, and the calm behind the words. For the finishing pass its alpha says how far it may be touched: not at all where a thing keeps its own colours. */
vec4 air(vec3 colour, float mist, vec3 world) {
  // Slopes and lookups stay outside the branch. With one of them inside, Windows runs both sides for every pixel, and the forest at half the speed.
  float tone = dot(colour, vec3(0.3, 0.59, 0.11)) * (1.0 + 1.3 * uNight), change = fwidth(tone);
  vec3 across = dFdx(world), upwards = dFdy(world), drawn = colour;
  if (uInk > 0.0) drawn = inked(tone, change, across, upwards, mist, world);
  vec3 dir = normalize(world - uEye);
  float glow = pow(max(0.0, dot(dir, uSun)), 5.0);
  vec3 m = byHeight(uMist, mix(uEye.y, world.y, 0.6));
  m += byHeight(uBeam, uEye.y) * glow * 0.16 * (1.0 - uNight * 0.7);
  colour = mix(mix(colour, m, max(mist, uVeil)), drawn, uInk * (1.0 - keeps));
  colour = mix(colour, uCalm.rgb, calmHere() * (1.0 - keeps * uSpare));
  return vec4(clamp(colour, 0.0, 1.0), 1.0 - keeps * uSheet);
}
`;

interface Look {
  /** GLSL that may change `vec3 base`, `vec3 through`, `vec3 n`, `float shade` and `float leafy`. It can read `vColor`, `vLocal`, `vWorld` and your own uniforms. */
  paint?: string;
  /** GLSL that may move `vec3 p` and turn `vec3 n` before the model's own matrix, and can read your own attributes. */
  bend?: string;
  /** Extra declarations for both shaders. */
  declare?: string;
  /** Extra declarations for the vertex shader alone, such as attributes. */
  attributes?: string;
  uniforms?: Record<string, { value: unknown }>;
  side?: Side;
  /** How thin it is: 1 for a wing or a petal, 0 for a body. */
  leafy?: number;
}

/**
 * A plain painted material for animals and single objects. The geometry needs position, normal and color, where color is the paint at that corner.
 * Works for Mesh and for InstancedMesh.
 */
export function createPaint(air: Air, { paint = '', bend = '', declare = '', attributes = '', uniforms = {}, side = DoubleSide, leafy = 0 }: Look = {}) {
  return new ShaderMaterial({
    uniforms: { ...air.uniforms, ...uniforms },
    side,
    vertexShader: /* glsl */ `${COMMON}
${declare}
${attributes}
attribute vec3 color;
varying vec3 vColor, vLocal, vWorld, vNormalW;
varying float vMist;
void main() {
  vec3 p = position, n = normal;
  ${bend}
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(p, 1.0);
  vColor = color;
  vLocal = position;
  vWorld = w.xyz;
  vNormalW = mat3(m) * n;
  vMist = mistFor(m[3].xyz, w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
${declare}
varying vec3 vColor, vLocal, vWorld, vNormalW;
varying float vMist;
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 base = vColor, through = vColor * 1.25;
  float shade = 1.0, leafy = float(${leafy.toFixed(2)});
  ${paint}
  gl_FragColor = air(lit(base, through, n, shade, leafy, vWorld), vMist, vWorld);
}`,
  });
}

type V3 = readonly [number, number, number];

/** Collects triangles. Every corner has a place, a direction and a colour, or for plants, four numbers of its own. */
export function createMould() {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const a: number[] = [];
  const index: number[] = [];
  const scratch = new Color();
  const self = {
    get corners() {
      return position.length / 3;
    },
    /** `own` is for plants: how far along the leaf (0 to 1), how far across it (-1 to 1), how freely it moves (0 to 1) and how open to the light it is (0 to 1). */
    corner(p: V3, n: V3, paint: string | Color = '#ffffff', own: readonly [number, number, number, number] = [0, 0, 0, 1]) {
      position.push(...p);
      normal.push(...n);
      scratch.set(paint as string);
      color.push(scratch.r, scratch.g, scratch.b);
      a.push(...own);
      return position.length / 3 - 1;
    },
    face(...corners: number[]) {
      for (let i = 2; i < corners.length; i++) index.push(corners[0], corners[i - 1], corners[i]);
    },
    /**
     * A body made of rings along a spine: a neck, a limb, a beak, a whole bird. Each ring has a middle, a half width and a half height.
     * `up` is the way its height points. The ends are closed.
     */
    loft(rings: readonly { at: V3; wide: number; high?: number; paint?: string | Color; belly?: string | Color }[], sides = 10, up: V3 = [0, 1, 0]) {
      const first = self.corners;
      const spine = rings.map((r) => new Vector3(...r.at));
      const along = new Vector3();
      const u = new Vector3();
      const v = new Vector3();
      rings.forEach((r, i) => {
        along.copy(spine[Math.min(i + 1, spine.length - 1)]).sub(spine[Math.max(0, i - 1)]).normalize();
        u.crossVectors(along, v.set(...up));
        if (u.lengthSq() < 1e-6) u.crossVectors(along, v.set(1, 0.01, 0));
        u.normalize();
        v.crossVectors(u, along).normalize();
        const high = r.high ?? r.wide;
        for (let s = 0; s <= sides; s++) {
          const t = (s / sides) * Math.PI * 2;
          const [c, d] = [Math.cos(t), Math.sin(t)];
          const n = new Vector3().addScaledVector(u, c / Math.max(r.wide, 1e-4)).addScaledVector(v, d / Math.max(high, 1e-4)).normalize();
          const top = scratch.set((r.paint ?? '#ffffff') as string).clone();
          if (r.belly) top.lerp(new Color(r.belly as string), Math.min(1, Math.max(0, 0.5 - d * 1.6)));
          self.corner(
            [spine[i].x + u.x * c * r.wide + v.x * d * high, spine[i].y + u.y * c * r.wide + v.y * d * high, spine[i].z + u.z * c * r.wide + v.z * d * high],
            [n.x, n.y, n.z],
            top,
          );
        }
      });
      for (let i = 0; i < rings.length - 1; i++)
        for (let s = 0; s < sides; s++) {
          const q = first + i * (sides + 1) + s;
          index.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
        }
      return self;
    },
    build() {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
      geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
      geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
      geometry.setAttribute('a', new BufferAttribute(new Float32Array(a), 4));
      geometry.setIndex(index);
      return geometry;
    },
  };
  return self;
}
export type Mould = ReturnType<typeof createMould>;

/** The same numbers every time, so the forest is the same forest on every visit. */
export function createRandom(seed: number) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, {
    between: (from: number, to: number) => from + next() * (to - from),
    pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)],
  });
}
export type Random = ReturnType<typeof createRandom>;

export const clamp = (v: number, from = 0, to = 1) => Math.min(to, Math.max(from, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (from: number, to: number, v: number) => {
  const k = clamp((v - from) / (to - from));
  return k * k * (3 - 2 * k);
};
