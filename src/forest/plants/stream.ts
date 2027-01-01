import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';
import { type Air, clamp, COMMON, LIGHT, mix, type Part, smooth } from '../kit';
import { GIANT } from '../places';

/** A shallow creek that wanders between the trees. It lies still in two pools: under the jaguar's branch, and in front of the fallen giant. */
export const WATER = -0.13;
/** Its middle, and half its width: x, z, metres. */
const COURSE = [
  [-31, -3.4, 1.1], [-25, -2.2, 1.2], [-17.5, -1.5, 1.15], [-13, -1.6, 1.45], [-9.4, -1.2, 1.95], [-5.6, 0.5, 1.15], [-2.3, 1.5, 0.8], [0.8, 3.6, 1.05], [4.2, 4.9, 1.62], [8.2, 3.7, 1.0], [12.4, 1.3, 0.85], [18, 1.4, 1.1], [25, 3.4, 1.3], [31, 4, 1.2],
] as const;

/** The course in short straight pieces, rounded at the bends. */
const LINE = (() => {
  const all: [number, number, number][] = [];
  const pick = (i: number) => COURSE[clamp(i, 0, COURSE.length - 1)];
  for (let i = 0; i < COURSE.length - 1; i++)
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const [p, q, r, s] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
      all.push([0, 1, 2].map((c) => 0.5 * (2 * q[c] + (r[c] - p[c]) * t + (2 * p[c] - 5 * q[c] + 4 * r[c] - s[c]) * t * t + (3 * q[c] - p[c] - 3 * r[c] + s[c]) * t * t * t)) as [number, number, number]);
    }
  all.push([...COURSE[COURSE.length - 1]] as [number, number, number]);
  return all;
})();

/** How far a place is from the middle of the creek, in parts of half its width: below 1 is in its bed. Far away it's just a large number. */
export function bedAt(x: number, z: number) {
  let best = 99;
  for (let i = 1; i < LINE.length; i++) {
    const [ax, az, aw] = LINE[i - 1];
    const [bx, bz, bw] = LINE[i];
    if (Math.min(Math.abs(x - ax), Math.abs(x - bx)) > 6 || Math.min(Math.abs(z - az), Math.abs(z - bz)) > 6) continue;
    const [dx, dz] = [bx - ax, bz - az];
    const k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    best = Math.min(best, Math.hypot(x - ax - dx * k, z - az - dz * k) / mix(aw, bw, k));
  }
  // The banks are never as even as a ditch.
  return best > 90 ? best : best + 0.13 * Math.sin(x * 1.9 + z * 0.7) + 0.1 * Math.sin(z * 2.7 - x * 1.1) + 0.05 * Math.sin(x * 6.1 + z * 5.3);
}

/** The land with the creek cut into it. */
export function carve(high: number, x: number, z: number) {
  const off = bedAt(x, z);
  if (off > 2.6) return high;
  // A bank all along, so that the water never ends in the air, then a step down, and a bed that's deepest in the middle.
  const bank = mix(Math.max(high, WATER + 0.1), high, smooth(1.7, 2.6, off));
  const bed = WATER - 0.07 - 0.24 * smooth(0.95, 0.15, off);
  return mix(bed, bank, smooth(0.78, 1.32, off));
}

/** The water itself, with the trees and the sky upside down in it. `trunks` are the ones that can be seen in it, and `ground` is how high the land is. */
export function createStream(air: Air, trunks: readonly { x: number; z: number; radius: number }[], ground: (x: number, z: number) => number): Part {
  const rich = air.quality === 'rich';
  const position: number[] = [];
  const deep: number[] = [];
  const index: number[] = [];
  const across = rich ? 12 : 4;
  LINE.forEach(([x, z, w], i) => {
    const [p, q] = [LINE[Math.max(0, i - 1)], LINE[Math.min(LINE.length - 1, i + 1)]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, nz] = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
    for (let c = 0; c <= across; c++) {
      const k = ((c / across) * 2 - 1) * 1.75 * w;
      const at = [x + nx * k, z + nz * k];
      position.push(at[0], WATER, at[1]);
      deep.push(WATER - ground(at[0], at[1]));
      if (i && c) {
        const here = i * (across + 1) + c;
        index.push(here - across - 2, here - across - 1, here - 1, here - across - 1, here, here - 1);
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('deep', new BufferAttribute(new Float32Array(deep), 1));
  geometry.setIndex(index);
  const MANY = rich ? 20 : 6;
  const near = [...trunks].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, MANY);
  const uTrunks = { value: Array.from({ length: MANY }, (_, i) => (near[i] ? new Vector4(near[i].x, near[i].z, near[i].radius * 1.1, i) : new Vector4(1e4, 1e4, 0.01, 0))) };
  const material = new ShaderMaterial({
    uniforms: { ...air.uniforms, uTrunks, uLog: { value: new Vector3(GIANT.x, GIANT.y, GIANT.z) } },
    defines: rich ? { RICH: 1 } : {},
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `${COMMON}
attribute float deep;
varying float vDeep;
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vDeep = deep;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
uniform vec4 uTrunks[${MANY}];
uniform vec3 uLog;
varying float vDeep;
varying vec3 vWorld;
const vec2 LOG = vec2(${(-Math.sin(GIANT.yaw)).toFixed(4)}, ${(-Math.cos(GIANT.yaw)).toFixed(4)});
/** What somebody would see who looked from the water along dir: trunks that stand in the mist, leaves far overhead, and gaps of sky. */
vec3 mirrored(vec3 from, vec3 dir) {
  float up = clamp(dir.y, 0.02, 1.0);
  vec2 flat_ = normalize(dir.xz);
  // Where the look meets the leaves, twelve metres up.
  vec2 roof = dir.xz / (up + 0.18) * 2.2;
  float leaves = noise(roof * 1.1 + from.xz * 0.16) * 0.6 + noise(roof * 2.9 + 9.0) * 0.4;
  vec3 far = byHeight(uMist, 1.5 + up * 11.0), high = byHeight(uMist, 30.0) * (1.75 - 0.8 * uNight), dark = byHeight(uMist, 4.0) * vec3(0.34, 0.46, 0.36);
  vec3 c = mix(far, mix(dark, high, smoothstep(0.47, 0.6, leaves)), smoothstep(0.16, 0.5, up));
  // The undergrowth on the far bank is a ragged dark edge.
  float round = atan(flat_.y, flat_.x) * 7.0;
  float hedge = 0.05 + 0.16 * noise(vec2(round, 3.0)) + 0.06 * noise(vec2(round * 4.3, 7.0));
  c = mix(c, far * vec3(0.5, 0.6, 0.5), smoothstep(hedge + 0.025, hedge - 0.025, dir.y) * 0.75);
  float nearest = 60.0;
  for (int i = 0; i < ${MANY}; i++) {
    vec2 to = uTrunks[i].xy - from.xz;
    float along = dot(to, flat_), beside = abs(to.x * flat_.y - to.y * flat_.x);
    float r = uTrunks[i].z, hit = smoothstep(r + 0.05, r - 0.05, beside) * step(0.0, along) * step(along, nearest);
    float mist = 1.0 - exp(-max(0.0, along - 2.0) * uThick * 1.3);
    vec3 wood = far * 0.3 + vec3(0.05, 0.04, 0.02);
    wood *= 0.8 + 0.4 * smoothstep(-r, r, to.x * flat_.y - to.y * flat_.x);
    c = mix(c, mix(wood, far, mist), hit);
    nearest = mix(nearest, along, step(0.5, hit));
  }
  // The cut end of the fallen giant, with its rings.
  vec3 rel = uLog - from;
  float ahead = dot(rel.xz, LOG) / max(0.02, dot(dir.xz, LOG));
  vec3 at = from + dir * ahead - uLog;
  float off = length(vec2(at.y, dot(at.xz, vec2(-LOG.y, LOG.x))));
  float face = smoothstep(2.3, 2.2, off) * step(0.0, ahead) * step(0.02, dot(dir.xz, LOG)) * step(dot(from.xz, LOG), dot(uLog.xz, LOG));
  vec3 cut = mix(vec3(0.62, 0.3, 0.13), vec3(0.3, 0.25, 0.17), smoothstep(0.9, 1.1, off));
  cut = mix(cut, vec3(0.17, 0.11, 0.08), smoothstep(2.02, 2.1, off)) * (0.85 + 0.15 * sin(off * 19.0)) * (1.0 - 0.6 * uNight);
  return mix(c, cut, face);
}
void main() {
  vec3 look = normalize(vWorld - uEye);
  float away = distance(vWorld, uEye), px = length(fwidth(vWorld.xz));
  // The water creeps along, and the light trembles on it. Far off the ripples are too small to see.
  vec2 p = vWorld.xz, drift = vec2(-0.05, 0.03) * uTime;
  float calm = smoothstep(0.06, 0.012, px);
  vec2 slope = vec2(noise(p * 2.3 + drift * 2.0) - 0.5, noise(p * 2.3 + 41.0 - drift * 2.0) - 0.5) * 0.05;
  slope += (vec2(noise(p * 9.0 + drift * 7.0), noise(p * 9.0 + 17.0 + drift * 6.0)) - 0.5) * 0.035 * calm;
  #ifdef RICH
    // Now and then a drop falls from the leaves, and a ring runs out.
    for (int i = 0; i < 2; i++) {
      vec2 cell = floor(p / 1.9 + float(i) * 0.5), mid = (cell + 0.5 - float(i) * 0.5) * 1.9;
      float chance = hash(cell + float(i) * 7.0), beat = fract(uTime * 0.13 + chance * 5.0);
      vec2 to = p - mid - (vec2(hash(cell + 3.0), hash(cell + 8.0)) - 0.5) * 0.8;
      float off = length(to), ring = beat * 2.4;
      slope += to / max(off, 0.01) * sin((off - ring) * 60.0) * exp(-pow((off - ring) * 9.0, 2.0)) * (1.0 - beat) * (1.0 - beat) * 0.16 * step(0.45, chance) * calm;
    }
  #endif
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  vec3 back = reflect(look, n);
  back.y = abs(back.y);
  vec3 seen = mirrored(vWorld, back);
  float bare = pow(1.0 - clamp(-look.y, 0.0, 1.0), 2.4);
  float mirror = 0.36 + 0.64 * bare;
  // Water that has steeped in leaves is as brown as tea.
  float depth = max(0.0, vDeep), steeped = 1.0 - exp(-depth * 5.5);
  vec3 tea = vec3(0.13, 0.1, 0.062) * (0.55 + 0.9 * dapple(vWorld)) * (1.0 - 0.55 * uNight);
  float cover = clamp(mirror + steeped * (1.0 - mirror), 0.0, 1.0);
  vec3 colour = mix(tea, seen, mirror / max(cover, 0.01));
  // A thin bright line where the water holds on to the bank.
  float shore = smoothstep(0.035, 0.012, vDeep) * smoothstep(0.0, 0.008, vDeep);
  colour += byHeight(uMist, 8.0) * shore * 0.25;
  float mist = mistFor(vWorld, vWorld);
  gl_FragColor = air(colour, max(mist, smoothstep(24.0, 30.0, length(p))), vWorld);
  gl_FragColor.a = cover * smoothstep(0.0, 0.02, vDeep);
}`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = 1;
  return {
    group: mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
