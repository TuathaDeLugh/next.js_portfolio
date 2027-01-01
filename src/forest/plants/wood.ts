import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';
import { type Air, COMMON, LIGHT } from '../kit';

/** What a stem is: the green one of a climber, a bare grey root or branch, the hairy trunk of a tree fern, or a strand of moss. */
export type Sort = 'vine' | 'root' | 'fibre' | 'moss';
const SORTS: Sort[] = ['vine', 'root', 'fibre', 'moss'];

/** A stem that isn't planted over and over, because it holds on to one particular tree. */
export interface Stem {
  /** It runs smoothly through these. */
  path: readonly Vector3[];
  /** How thick it is at the start and at the end. */
  from: number;
  to: number;
  sort: Sort;
  /** Pieces between two points of the path. */
  pieces?: number;
  sides?: number;
  /** How open to the light it is, 0 to 1, and how freely it moves in the middle. */
  open?: number;
  flex?: number;
  /** How flat it is: 1 is round. */
  flat?: number;
}

/** All the stems of one corner of the forest, in one draw call. */
export function createStems(air: Air, stems: readonly Stem[]) {
  const rich = air.quality === 'rich';
  const [position, normal, grain, own, root]: number[][] = [[], [], [], [], []];
  const index: number[] = [];
  const [p, d, u, v, n, w, foot] = Array.from({ length: 7 }, () => new Vector3());
  stems.forEach(({ path, from, to, sort, pieces = rich ? 4 : 1, sides = rich ? 7 : 3, open = 0.6, flex = 0, flat = 1 }, which) => {
    const many = (path.length - 1) * pieces;
    const first = position.length / 3;
    const at = (k: number, into: Vector3) => {
      const i = Math.min(path.length - 2, Math.floor(k * (path.length - 1)));
      const t = k * (path.length - 1) - i;
      const [a, b, c, e] = [path[Math.max(0, i - 1)], path[i], path[i + 1], path[Math.min(path.length - 1, i + 2)]];
      for (const x of ['x', 'y', 'z'] as const) into[x] = 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - e[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + e[x]) * t * t * t);
      return into;
    };
    at(0.5, foot);
    let long = 0;
    const last = at(0, new Vector3());
    for (let i = 0; i <= many; i++) {
      const k = i / many;
      at(k, p);
      long += p.distanceTo(last);
      last.copy(p);
      d.copy(at(Math.min(1, k + 0.02), w)).sub(at(Math.max(0, k - 0.02), n)).normalize();
      // The same side is carried along, so that it never twists.
      if (!i) u.crossVectors(d, Math.abs(d.y) < 0.9 ? w.set(0, 1, 0) : w.set(1, 0, 0));
      u.addScaledVector(d, -u.dot(d)).normalize();
      v.crossVectors(d, u);
      const joint = sort === 'vine' ? 1 + 0.22 * Math.max(0, Math.cos(long * 26)) ** 6 : 1 + 0.1 * Math.sin(long * 9 + which);
      const r = (from + (to - from) * k) * joint;
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const lump = rich && sort !== 'vine' ? 1 + 0.13 * Math.sin(a * 3 + long * 3 + which) : 1;
        n.set(0, 0, 0).addScaledVector(u, Math.cos(a)).addScaledVector(v, Math.sin(a) * flat);
        position.push(p.x + n.x * r * lump, p.y + n.y * r * lump, p.z + n.z * r * lump);
        n.set(0, 0, 0).addScaledVector(u, Math.cos(a) * flat).addScaledVector(v, Math.sin(a)).normalize();
        normal.push(n.x, n.y, n.z);
        grain.push(Math.cos(a), long + which * 3.7, Math.sin(a));
        own.push(SORTS.indexOf(sort), open, flex * Math.sin(Math.PI * k), which % 7);
        root.push(foot.x, foot.y, foot.z);
        if (i) {
          const q = first + i * sides;
          const next = (s + 1) % sides;
          index.push(q - sides + s, q - sides + next, q + next, q - sides + s, q + next, q + s);
        }
      }
    }
  });
  const geometry = new BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['grain', grain, 3], ['own', own, 4], ['root', root, 3]] as const) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 0.4;
  return new Mesh(geometry, stemMaterial(air));
}

const made = new WeakMap<Air, ShaderMaterial>();
function stemMaterial(air: Air) {
  let material = made.get(air);
  if (material) return material;
  material = new ShaderMaterial({
    uniforms: air.uniforms,
    defines: air.quality === 'rich' ? { RICH: 1 } : {},
    side: DoubleSide,
    vertexShader: /* glsl */ `${COMMON}
attribute vec3 grain, root;
attribute vec4 own;
varying vec3 vGrain, vWorld, vNormalW;
varying vec4 vOwn;
varying float vMist;
void main() {
  vec3 w = position, r = root;
  w += wind(r, own.z, own.w * 0.14);
  vGrain = grain;
  vOwn = own;
  vWorld = w;
  vNormalW = normal;
  vMist = mistFor(r, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
varying vec3 vGrain, vWorld, vNormalW;
varying vec4 vOwn;
varying float vMist;
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  float shade = vOwn.y, px = length(fwidth(vWorld)), seen = smoothstep(0.02, 0.004, px);
  float vine = step(vOwn.x, 0.5), fibre = step(1.5, vOwn.x) * step(vOwn.x, 2.5), moss = step(2.5, vOwn.x);
  float run = noise3(vGrain * vec3(1.3, 2.2, 1.3) + vOwn.w * 5.0), fine = mix(0.5, noise3(vGrain * vec3(5.0, 9.0, 5.0)), seen);
  vec3 base = mix(vec3(0.5, 0.42, 0.34), vec3(0.72, 0.64, 0.52), run * 0.7 + fine * 0.3);
  base = mix(base, mix(vec3(0.3, 0.38, 0.2), vec3(0.5, 0.56, 0.3), run) * (0.9 + 0.25 * fine), vine);
  // The scars of old leaves, one at every joint.
  base *= 1.0 - 0.35 * vine * smoothstep(0.86, 0.97, cos(vGrain.y * 26.0)) * seen;
  // The trunk of a tree fern is a mat of dark roots, with the feet of old fronds standing out of it.
  float scales = mix(0.5, noise(vec2(atan(vGrain.z, vGrain.x) * 3.0, vGrain.y * 7.0)), 0.9), hair = mix(0.5, noise(vec2(atan(vGrain.z, vGrain.x) * 16.0, vGrain.y * 9.0)), seen);
  base = mix(base, mix(vec3(0.17, 0.12, 0.1), vec3(0.48, 0.34, 0.24), scales * 0.6 + hair * 0.5), fibre);
  base = mix(base, mix(vec3(0.36, 0.46, 0.26), vec3(0.66, 0.72, 0.38), run), moss);
  // Moss and lichen where the rain stays.
  float grown = smoothstep(0.5, 0.66, noise3(vWorld * vec3(3.1, 2.0, 3.1)) * 0.6 + n.y * 0.22 + 0.2 * fine) * (1.0 - vine * 0.7) * (1.0 - moss);
  base = mix(base, mix(vec3(0.34, 0.42, 0.24), vec3(0.66, 0.7, 0.36), fine), grown * 0.8);
  base = mix(base, vec3(0.74, 0.78, 0.68), smoothstep(0.64, 0.7, noise3(vWorld * 4.3 + 20.0)) * (1.0 - vine) * (1.0 - moss) * (1.0 - fibre) * 0.5);
  n = normalize(n + (vec3(fine, run, 1.0 - fine) - 0.5) * 0.5 * seen);
  gl_FragColor = air(lit(base * (0.55 + 0.45 * shade), base * vec3(1.2, 1.3, 0.7), n, shade, 0.5 * moss, vWorld), vMist, vWorld);
}`,
  });
  made.set(air, material);
  return material;
}
