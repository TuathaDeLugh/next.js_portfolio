import { type BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Quaternion, ShaderMaterial, Sphere, Vector3 } from 'three';
import { type Air, COMMON, LIGHT } from './kit';

/** A kind of plant, or a part of one that's planted on its own, such as a single frond. */
export interface Kind {
  /**
   * Built with createMould(). It grows from the origin along +y, with its face towards +z, one metre being one metre.
   * `a` is (how far along, how far across, how freely it moves, how open to the light). detail 0 is for right beside the eye, 1 for a few metres off, 2 for the distance.
   */
  geometry(detail: 0 | 1 | 2): BufferGeometry;
  /** In plain light, in a hollow, and with the light behind it. */
  colours: { lit: string; shade: string; through: string };
  /** GLSL that may change `base`, `through`, `n`, `shade` and `leafy`. It can read `vA`, `vLocal`, `vWorld`, `vColor` and `vVary` (hue, value, phase). */
  paint?: string;
  /** 1 for a thin leaf, 0 for bark. */
  leafy?: number;
  /** Multiplies the geometry's own colours in. */
  coloured?: boolean;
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
}

const shapes = new WeakMap<Kind, (BufferGeometry | undefined)[]>();
/** The shape of a kind, made once however many groups of it there are. */
export function shapeOf(kind: Kind, detail: 0 | 1 | 2) {
  let all = shapes.get(kind);
  if (!all) shapes.set(kind, (all = []));
  if (!all[detail]) {
    all[detail] = kind.geometry(detail);
    all[detail].computeBoundingSphere();
  }
  return all[detail];
}

/** One draw call for any number of the same plant. */
export function createFoliage(air: Air, kind: Kind, detail: 0 | 1 | 2, plantings: readonly Planting[]) {
  const shape = shapeOf(kind, detail);
  const geometry = new InstancedBufferGeometry();
  geometry.index = shape.index;
  for (const name of ['position', 'normal', 'color', 'a']) geometry.setAttribute(name, shape.getAttribute(name));
  geometry.instanceCount = plantings.length;
  const middle = new Vector3();
  plantings.forEach(({ at }) => middle.add(new Vector3(...at)));
  middle.divideScalar(Math.max(1, plantings.length));
  const place = new Float32Array(plantings.length * 4);
  const turn = new Float32Array(plantings.length * 4);
  const vary = new Float32Array(plantings.length * 3);
  let reach = 0;
  const own = shape.boundingSphere!.center.length() + shape.boundingSphere!.radius;
  plantings.forEach(({ at, turn: q, size, hue, value }, i) => {
    place.set([at[0] - middle.x, at[1] - middle.y, at[2] - middle.z, size], i * 4);
    turn.set([q.x, q.y, q.z, q.w], i * 4);
    vary.set([hue, value, (i * 0.618034) % 1], i * 3);
    reach = Math.max(reach, Math.hypot(at[0] - middle.x, at[1] - middle.y, at[2] - middle.z) + own * size);
  });
  geometry.setAttribute('place', new InstancedBufferAttribute(place, 4));
  geometry.setAttribute('turn', new InstancedBufferAttribute(turn, 4));
  geometry.setAttribute('vary', new InstancedBufferAttribute(vary, 3));
  geometry.boundingSphere = new Sphere(new Vector3(), reach + 0.5);
  const mesh = new Mesh(geometry, foliageMaterial(air, kind));
  mesh.position.copy(middle);
  return mesh;
}

const made = new WeakMap<Air, Map<Kind, ShaderMaterial>>();

/** One material for each kind, so nothing is compiled twice. */
function foliageMaterial(air: Air, kind: Kind) {
  let all = made.get(air);
  if (!all) made.set(air, (all = new Map()));
  let material = all.get(kind);
  if (material) return material;
  const rgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return `vec3(${[n >> 16, (n >> 8) & 255, n & 255].map((c) => (c / 255).toFixed(4)).join(', ')})`;
  };
  material = new ShaderMaterial({
    uniforms: air.uniforms,
    side: DoubleSide,
    vertexShader: /* glsl */ `${COMMON}
attribute vec4 a, place, turn;
attribute vec3 vary, color;
varying vec4 vA;
varying vec3 vLocal, vWorld, vNormalW, vVary, vColor;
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
varying vec4 vA;
varying vec3 vLocal, vWorld, vNormalW, vVary, vColor;
varying float vMist;
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  float shade = vA.w, leafy = float(${(kind.leafy ?? 1).toFixed(2)});
  vec3 base = mix(${rgb(kind.colours.shade)}, ${rgb(kind.colours.lit)}, smoothstep(0.1, 0.9, shade));
  vec3 through = ${rgb(kind.colours.through)};
  ${kind.coloured ? 'base *= vColor; through *= vColor;' : ''}
  ${kind.paint ?? ''}
  // Towards yellow in the light, towards blue in the shade.
  vec3 hue = vVary.x > 0.0 ? vec3(1.16, 1.03, 0.72) : vec3(0.8, 0.98, 1.16);
  base = base * mix(vec3(1.0), hue, abs(vVary.x)) * vVary.y;
  through = through * mix(vec3(1.0), hue, abs(vVary.x) * 0.7);
  gl_FragColor = air(lit(base, through, n, shade, leafy, vWorld), vMist, vWorld);
}`,
  });
  all.set(kind, material);
  return material;
}
