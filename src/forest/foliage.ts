import { type BufferGeometry, CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, Quaternion, ShaderMaterial, Sphere, Vector3, ZeroFactor } from 'three';
import { type Air, COMMON, LIGHT } from './kit';
import type { Quality } from './quality';

/** How fine a shape is. 0 is for right beside the eye on a real graphics card, 1 for a few metres off, 2 for further, 3 for the distance. */
export type Level = 0 | 1 | 2 | 3;

/** A kind of plant, or a part of one that's planted on its own, such as a single frond. */
export interface Kind {
  /**
   * Built with createMould(). It grows from the origin along +y, with its face towards +z, one metre being one metre.
   * `a` is (how far along, how far across, how freely it moves, how open to the light).
   */
  geometry(level: Level): BufferGeometry;
  /** In plain light, in a hollow, and with the light behind it. */
  colours: { lit: string; shade: string; through: string };
  /**
   * GLSL that may change `base`, `through`, `n`, `shade`, `leafy`, and these, which start at 0: `vein` (1 on a vein, which stops the light from
   * behind), `wax` (how much of the sky the upper side gives back) and `gone` (above 0.5 there's a hole, for a kind that's `bitten`).
   * It can read `vA`, `vLocal`, `vWorld`, `vColor`, `vVary` (hue, value, phase, age) and `px`, the metres in a pixel.
   * RICH is defined on a real graphics card.
   */
  paint?: string;
  /** 1 for a thin leaf, 0 for bark. */
  leafy?: number;
  /** Multiplies the geometry's own colours in. */
  coloured?: boolean;
  /** Insects have been at it. Only on a real graphics card, because the chip has to draw what's behind as well. */
  bitten?: boolean;
}

/** Where one of them stands. */
export interface Planting {
  at: readonly [number, number, number];
  turn: Quaternion;
  size: number;
  /** -1 to 1: towards yellow, or towards blue. */
  hue: number;
  /** 0.7 to 1.3. */
  value: number;
  /** 0 has just unrolled and 1 is about to fall. Without it, a leaf in its prime. */
  age?: number;
}

/** The finest shapes are only for a real graphics card. Everybody else starts one step down. */
export const levelFor = (detail: 0 | 1 | 2, quality: Quality = 'plain') => (quality === 'rich' ? detail : detail + 1) as Level;

/**
 * The shader tells the upper side of a leaf from the underside by the way its triangles run. This turns every one that runs against its own
 * corners, and gives a direction to a corner that has none because its leaf comes to a point there.
 */
export function mend(geometry: BufferGeometry) {
  const at = geometry.getAttribute('position').array;
  const normal = geometry.getAttribute('normal').array as Float32Array;
  const index = geometry.index!.array;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const [ux, uy, uz] = [at[b] - at[a], at[b + 1] - at[a + 1], at[b + 2] - at[a + 2]];
    const [vx, vy, vz] = [at[c] - at[a], at[c + 1] - at[a + 1], at[c + 2] - at[a + 2]];
    let [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (x * (normal[a] + normal[b] + normal[c]) + y * (normal[a + 1] + normal[b + 1] + normal[c + 1]) + z * (normal[a + 2] + normal[b + 2] + normal[c + 2]) < 0) {
      [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
      [x, y, z] = [-x, -y, -z];
    }
    const long = Math.hypot(x, y, z);
    for (const v of [a, b, c]) if (long > 0 && Math.abs(normal[v]) + Math.abs(normal[v + 1]) + Math.abs(normal[v + 2]) < 1e-3) normal.set([x / long, y / long, z / long], v);
  }
  return geometry;
}

const shapes = new WeakMap<Kind, (BufferGeometry | undefined)[]>();
/** The shape of a kind, made once however many groups of it there are. */
export function shapeOf(kind: Kind, detail: 0 | 1 | 2, quality: Quality = 'plain') {
  const level = levelFor(detail, quality);
  let all = shapes.get(kind);
  if (!all) shapes.set(kind, (all = []));
  if (!all[level]) {
    all[level] = mend(kind.geometry(level));
    all[level].computeBoundingSphere();
  }
  return all[level];
}

/** One draw call for any number of the same plant. */
export function createFoliage(air: Air, kind: Kind, detail: 0 | 1 | 2, plantings: readonly Planting[]) {
  const shape = shapeOf(kind, detail, air.quality);
  const geometry = new InstancedBufferGeometry();
  geometry.index = shape.index;
  for (const name of ['position', 'normal', 'color', 'a']) geometry.setAttribute(name, shape.getAttribute(name));
  geometry.instanceCount = plantings.length;
  const middle = new Vector3();
  plantings.forEach(({ at }) => middle.add(new Vector3(...at)));
  middle.divideScalar(Math.max(1, plantings.length));
  const place = new Float32Array(plantings.length * 4);
  const turn = new Float32Array(plantings.length * 4);
  const vary = new Float32Array(plantings.length * 4);
  let reach = 0;
  const own = shape.boundingSphere!.center.length() + shape.boundingSphere!.radius;
  plantings.forEach(({ at, turn: q, size, hue, value, age = 0.45 }, i) => {
    place.set([at[0] - middle.x, at[1] - middle.y, at[2] - middle.z, size], i * 4);
    turn.set([q.x, q.y, q.z, q.w], i * 4);
    vary.set([hue, value, (i * 0.618034) % 1, age], i * 4);
    reach = Math.max(reach, Math.hypot(at[0] - middle.x, at[1] - middle.y, at[2] - middle.z) + own * size);
  });
  geometry.setAttribute('place', new InstancedBufferAttribute(place, 4));
  geometry.setAttribute('turn', new InstancedBufferAttribute(turn, 4));
  geometry.setAttribute('vary', new InstancedBufferAttribute(vary, 4));
  geometry.boundingSphere = new Sphere(new Vector3(), reach + 0.5);
  const mesh = new Mesh(geometry, foliageMaterial(air, kind));
  mesh.position.copy(middle);
  return mesh;
}

const made = new WeakMap<Air, Map<Kind, ShaderMaterial>>();

/** GLSL that a kind's paint can use. */
const PAINTS = /* glsl */ `
/** A line where x is a whole number, \`wide\` of the way to its neighbour, and never thinner than a pixel. */
float ruled(float x, float wide, float soft) { return smoothstep(wide + soft, wide * 0.4, 0.5 - abs(fract(x) - 0.5)) * (1.0 - smoothstep(0.25, 0.7, soft)); }
/** What an insect ate: round bites out of the edge, and small holes in the skin. k is how far across, 0 to 1, and p is in metres on the leaf. */
float eaten(vec2 p, float k, float much) {
  float edge = noise(p * 30.0 + 5.0) * 0.75 + noise(p * 80.0) * 0.25, hole = noise(p * 52.0 + 31.0);
  return max(smoothstep(-0.05, 0.05, k * 0.5 + edge - 1.3 + 0.1 * much), smoothstep(-0.05, 0.05, hole - 1.03 + 0.1 * much) * step(0.16, k));
}
/** A wash that's laid on in short strokes. */
float stroke(vec2 p) { return noise(p) * 0.65 + noise(p * vec2(2.3, 1.1) + 7.0) * 0.35; }
`;

/** One material for each kind, so nothing is compiled twice. */
function foliageMaterial(air: Air, kind: Kind) {
  let all = made.get(air);
  if (!all) made.set(air, (all = new Map()));
  let material = all.get(kind);
  if (material) return material;
  const rich = air.quality === 'rich';
  const bitten = rich && kind.bitten;
  const rgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return `vec3(${[n >> 16, (n >> 8) & 255, n & 255].map((c) => (c / 255).toFixed(4)).join(', ')})`;
  };
  material = new ShaderMaterial({
    uniforms: air.uniforms,
    defines: rich ? { RICH: 1 } : {},
    side: DoubleSide,
    // The edge of a hole is softened by the same samples that soften every other edge. The page mustn't show through, so the canvas keeps its own alpha.
    ...(bitten && { alphaToCoverage: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }),
    vertexShader: /* glsl */ `${COMMON}
attribute vec4 a, place, turn, vary;
attribute vec3 color;
varying vec4 vA, vVary;
varying vec3 vLocal, vWorld, vNormalW, vColor;
varying float vMist;
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 root = (modelMatrix * vec4(place.xyz, 1.0)).xyz;
  vec3 w = root + turned(turn, position * place.w);
  vec3 push = wind(root, a.z, vary.z) * place.w;
  w += push;
  vA = a;
  vColor = color;
  vLocal = position;
  vWorld = w;
  vNormalW = normalize(turned(turn, normal) + push * 0.5);
  vVary = vary;
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
varying vec4 vA, vVary;
varying vec3 vLocal, vWorld, vNormalW, vColor;
varying float vMist;
${PAINTS}
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  float shade = vA.w, leafy = float(${(kind.leafy ?? 1).toFixed(2)}), vein = 0.0, wax = 0.0, gone = 0.0, px = length(fwidth(vLocal));
  vec3 base = mix(${rgb(kind.colours.shade)}, ${rgb(kind.colours.lit)}, smoothstep(0.1, 0.9, shade));
  vec3 through = ${rgb(kind.colours.through)};
  ${kind.coloured ? 'base *= vColor; through *= vColor;' : ''}
  ${kind.paint ?? ''}
  // Towards yellow in the light, towards blue in the shade.
  vec3 hue = vVary.x > 0.0 ? vec3(1.16, 1.03, 0.72) : vec3(0.8, 0.98, 1.16);
  base = base * mix(vec3(1.0), hue, abs(vVary.x)) * vVary.y;
  through = through * mix(vec3(1.0), hue, abs(vVary.x) * 0.7);
  #ifdef RICH
    // What was bitten heals brown.
    base = mix(base, vec3(0.42, 0.29, 0.17) * (0.5 + 0.5 * shade), smoothstep(0.02, 0.3, gone));
    through = mix(through, vec3(0.5, 0.3, 0.12), smoothstep(0.02, 0.3, gone));
    // A new leaf is thin and pale, and an old one goes yellow from its edge, and then brown.
    float fresh = smoothstep(0.22, 0.0, vVary.w) * leafy, old = smoothstep(0.8, 1.0, vVary.w) * leafy;
    base = mix(base, base * vec3(1.34, 1.2, 0.86) + vec3(0.05, 0.05, 0.0), fresh * 0.6);
    through = mix(through, vec3(0.86, 0.92, 0.42), fresh * 0.45);
    float turning = old * smoothstep(0.25, 0.75, abs(vA.y) * 0.5 + vA.x * 0.25 + noise(vLocal.xy * 24.0 + vVary.z * 50.0) * 0.5);
    base = mix(base, vec3(0.72, 0.62, 0.25) * (0.5 + 0.5 * shade), turning * 0.75);
    through = mix(through, vec3(0.95, 0.74, 0.24), turning * 0.8);
    // Light that comes through from behind is stopped by the veins, and by the next leaf deep inside the plant.
    through *= (1.0 - 0.5 * vein) * (0.45 + 0.55 * smoothstep(0.15, 0.75, shade));
  #else
    through *= 1.0 - 0.3 * vein;
  #endif
  vec3 colour = lit(base, through, n, shade, leafy, vWorld);
  // The upper side is waxed, and the sky lies on it in soft flat patches. Rain breaks them up.
  vec3 look = normalize(vWorld - uEye);
  float sky = reflect(look, n).y, graze = 1.0 - abs(dot(look, n));
  float sheen = (smoothstep(0.3, 0.55, sky) * 0.45 + smoothstep(0.62, 0.9, sky) * 0.55) * (0.3 + 0.7 * graze * graze) * (0.3 + 0.7 * shade) * (gl_FrontFacing ? wax : wax * 0.2);
  #ifdef RICH
    sheen *= 0.62 + 0.7 * smoothstep(0.35, 0.7, noise(vLocal.xy * 21.0 + vVary.z * 9.0));
  #endif
  colour = mix(colour, byHeight(uMist, vWorld.y + 7.0) * 1.04 + 0.05 * (1.0 - uNight), sheen * 0.62);
  gl_FragColor = air(colour, vMist, vWorld);
  ${bitten ? 'gl_FragColor.a = clamp((0.5 - gone) / max(fwidth(gone), 0.001) + 0.5, 0.0, 1.0);\n  if (gl_FragColor.a < 0.02) discard;' : ''}
}`,
  });
  all.set(kind, material);
  return material;
}
