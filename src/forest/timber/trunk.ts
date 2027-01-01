import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3 } from 'three';
import { type Air, clamp, COMMON, LIGHT } from '../kit';
import type { Detail, TrunkItem } from '../trees';
import { BARK, FADE } from './bark';
import { createCrowns } from './crown';
import { shared } from './material';
import { TAPER } from './measure';
import { BARK_TILE } from './pictures';

/** How high the buttresses start and how far they run out on the ground, in metres. */
const finSize = (t: TrunkItem) => ({ high: t.buttress * Math.min(6.4, 2.4 + 2.7 * t.radius), long: t.buttress * (0.9 + 1.75 * t.radius) });
/** Furrowed bark is 0, smooth bark 1. */
export const barkOf = (turn: number, x: number) => {
  const chance = (((turn * 5.37 + x * 0.713) % 1) + 1) % 1;
  return clamp((chance - 0.42) / 0.16);
};

/** The middle of a trunk at height y, and how thick it is there. For planting things on it. The shader below does the same sum. */
export function trunkAt(trunk: TrunkItem, y: number) {
  const { x, z, radius, height, turn, lean = 0 } = trunk;
  const u = clamp(y / height);
  const drift = lean * height * Math.pow(u, 1.5);
  const sway = 6.75 * u * (1 - u) * (1 - u) * (0.22 + 0.4 * radius);
  return {
    at: new Vector3(x + Math.cos(turn) * drift + Math.sin(u * 5.2 + turn * 3) * sway, y, z + Math.sin(turn) * drift + Math.cos(u * 4.1 + turn * 7) * sway),
    radius: radius * (1 - (1 - TAPER) * u) + radius * 0.32 * Math.exp(-Math.max(0, y) / (0.5 + radius)) + (0.03 + 0.25 * radius) * Math.exp(-Math.max(0, y) * 5),
  };
}

/** From the middle of a buttress to the hollow beside it, in radians. Close to the middle they stand closer, because a plank is thin. */
const FIFTH = Math.PI / 5;
const ANGLES = {
  plain: [[0, 0.07, 0.24, FIFTH], [0, 0.17, FIFTH], [0, FIFTH]],
  rich: [[0, 0.02, 0.055, 0.11, 0.19, 0.3, 0.45, FIFTH], [0, 0.07, 0.22, 0.42, FIFTH], [0, 0.16, FIFTH]],
} as const;
/** Rings below and above the top of the buttresses. */
const RINGS = { plain: [[5, 5], [3, 3], [1, 2]], rich: [[14, 22], [7, 11], [3, 5]] } as const;

/** position is (which buttress, the angle from its middle, and the height: 0 to 1 is the foot and 1 to 2 the rest). The trunk's true shape is made in the shader. */
function trunkGeometry(rich: boolean, detail: Detail) {
  const half = ANGLES[rich ? 'rich' : 'plain'][detail];
  const angles = [...[...half].reverse().slice(0, -1).map((a) => -a), ...half];
  const [low, high] = RINGS[rich ? 'rich' : 'plain'][detail];
  // The first ring is under the ground, and the last one closes the top.
  const levels = [-1, ...Array.from({ length: low }, (_, i) => Math.pow(i / low, 1.35)), ...Array.from({ length: high + 1 }, (_, i) => 1 + Math.pow(i / high, 1.25)), 3];
  const place: number[] = [];
  const index: number[] = [];
  for (let f = 0; f < 5; f++)
    levels.forEach((level, r) =>
      angles.forEach((a, c) => {
        place.push(f, a, level);
        if (!r || !c) return;
        const q = place.length / 3 - 1;
        const under = q - angles.length;
        index.push(under - 1, q - 1, under, under, q - 1, q);
      }),
    );
  return { place: new Float32Array(place), index };
}

/** Trunks that stand on y = 0. One draw call, and a few more where a trunk has to bring a crown of its own. */
export function createTrunks(air: Air, items: readonly TrunkItem[], detail: Detail = 0) {
  const shape = trunkGeometry(air.quality === 'rich', detail);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(shape.place, 3));
  geometry.setIndex(shape.index);
  geometry.instanceCount = items.length;
  const size = new Float32Array(items.length * 4);
  const form = new Float32Array(items.length * 4);
  const low = new Vector3(Infinity, 0, Infinity);
  const high = new Vector3(-Infinity, 0, -Infinity);
  // The camera never leaves the shaft in the middle, so what stands nearest to it is drawn first and hides the rest.
  const sorted = [...items].sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z));
  sorted.forEach((t, i) => {
    size.set([t.x, t.z, t.radius, t.height], i * 4);
    form.set([t.turn, finSize(t).high, finSize(t).long, t.lean ?? 0], i * 4);
    const out = t.radius * 2 + finSize(t).long + Math.abs(t.lean ?? 0) * t.height + 1;
    low.min(new Vector3(t.x - out, -1.3, t.z - out));
    high.max(new Vector3(t.x + out, t.height, t.z + out));
  });
  geometry.setAttribute('size', new InstancedBufferAttribute(size, 4));
  geometry.setAttribute('form', new InstancedBufferAttribute(form, 4));
  geometry.boundingSphere = items.length ? new Sphere(low.clone().add(high).multiplyScalar(0.5), low.distanceTo(high) / 2) : new Sphere();
  const mesh = new Mesh(geometry, shared(air, 'trunk', () => trunkShaders));
  // A tree that nobody has given a top grows a small crown of its own. Palms have no buttresses and carry their fronds there.
  const bare = sorted.filter((t) => t.buttress > 0 && !t.topped);
  if (bare.length) mesh.add(createCrowns(air, bare.map((t) => youngCrown(t)), detail));
  return mesh;
}

/** The sparse crown of a young tree that hasn't reached the light. */
export function youngCrown(t: TrunkItem, radius = 1.5 + t.radius * 3) {
  const { at, radius: thick } = trunkAt(t, t.height);
  const chance = (((t.turn * 3.7) % 1) + 1) % 1;
  return { at: [at.x, at.y, at.z] as const, radius, turn: t.turn * 2.3, hue: chance * 0.8 - 0.35, value: 0.9 + 0.2 * chance, shape: chance > 0.5 ? 1 : 0, young: true, stem: thick, bark: barkOf(t.turn, t.x), tall: 1.15 + 0.5 * chance };
}

const trunkShaders = {
  vertexShader: /* glsl */ `${COMMON}
attribute vec4 size, form;
varying vec3 vWorld, vRest, vNormalW;
varying vec2 vUv;
varying vec4 vKind;
varying float vMist;
float R, tall, turn;
/** How far a buttress stands out of the trunk here. */
float ridge;
/** Which way this is from the middle of the trunk, in radians. */
float bearing;
/** A place on the bark: th is the way round, from 0 to 2 pi and on, and a the angle from the middle of the nearest buttress. */
vec3 skinAt(float th, float a, float y) {
  float u = clamp(y / tall, 0.0, 1.0), up = max(0.0, y);
  float bole = R * (1.0 - ${(1 - TAPER).toFixed(2)} * u) + R * 0.32 * exp(-up / (0.5 + R)) + (0.03 + 0.25 * R) * exp(-up * 5.0);
  float luck = fract(sin(floor(th / 1.25663706 + 0.5) * 41.0 + turn * 17.0) * 437.5);
  float finTall = max(0.05, form.y * (0.62 + 0.5 * luck)), h = clamp(y / finTall, 0.0, 1.0);
  // A plank that sweeps down in a hollow curve, and runs out along the ground as a root.
  float reach = form.z * (0.72 + 0.5 * fract(luck * 7.3)) * (pow(1.0 - h, 2.2) * 0.72 + 0.28 * exp(-h * 12.0) * (1.0 - h)) * step(y, finTall) + 1e-3;
  float thick = (0.035 + 0.055 * R) * (1.0 + 0.8 * h);
  float room = max(0.0, thick / max(sin(abs(a)), 0.004) - bole * 0.55);
  float fin = reach * (1.0 - exp(-1.7 * room / reach));
  // It widens softly into the trunk, so there's no seam.
  fin = max(fin, reach * 0.5 * exp(-a * a * 9.0)) + reach * 0.10 * exp(-a * a * 5.0);
  ridge = fin;
  float ang = th + 0.16 * sin(th * 2.0 + turn * 3.0) + turn;
  ang += sin(luck * 9.0 + fin) * 0.16 * fin * fin / (1.0 + fin * fin);
  bearing = ang;
  float calm = 1.0 - smoothstep(0.86, 0.995, u);
  float r = bole * (1.0 + calm * (0.055 * sin(ang * 2.0 + u * 4.0) + 0.035 * sin(ang * 3.0 - u * 7.0 + turn)));
#ifdef RICH
  // Knees, burls and old wounds.
  r += bole * calm * (noise3(vec3(cos(ang), y * 0.55 / (0.3 + R), sin(ang)) * 2.1 + turn * 5.0) - 0.5) * 0.17;
#endif
  r += fin;
  float sway = 6.75 * u * (1.0 - u) * (1.0 - u) * (0.22 + 0.4 * R);
  vec2 axis = vec2(cos(turn), sin(turn)) * form.w * tall * pow(u, 1.5) + vec2(sin(u * 5.2 + turn * 3.0), cos(u * 4.1 + turn * 7.0)) * sway;
  return vec3(cos(ang) * r + axis.x, y, sin(ang) * r + axis.y);
}
void main() {
  R = size.z; tall = size.w; turn = form.x;
  float knee = max(form.y * 1.15, tall * 0.05);
  float y = position.z < 0.0 ? -1.3 : position.z <= 1.0 ? position.z * knee : mix(knee, tall, min(position.z, 2.0) - 1.0);
  float a = position.y, th = position.x * 1.25663706 + a, u = clamp(y / tall, 0.0, 1.0);
  const float D = 0.02;
  float s = a > 0.0 ? -D : D;
  vec3 p = skinAt(th + s, a + s, y), q = skinAt(th, a, y + 0.08);
  vec3 here = skinAt(th, a, y);
  float out_ = ridge, round_ = bearing;
  vec3 around = normalize((p - here) * sign(s)), upward = normalize(q - here);
  vec3 n = normalize(cross(upward, around));
  // The edge of a plank faces outward.
  n = normalize(mix(n, vec3(cos(th + turn), 0.25, sin(th + turn)), (1.0 - smoothstep(0.0, 0.02, abs(a))) * smoothstep(0.05, 0.3, out_)));
  vec3 root = (modelMatrix * vec4(size.x, 0.0, size.y, 1.0)).xyz;
  if (position.z > 2.5) {
    // The top is closed, for whoever looks down on it.
    vec3 other = skinAt(th + 3.14159, a, y);
    here = mix(here, other, 0.5);
  }
  vec3 w = root + here;
  vRest = w;
  // The trees give a little at the top when a gust goes over, very slowly.
  w.xz += vec2(0.83, 0.31) * sin(uTime * 0.31 + (size.x + size.y) * 0.05) * 0.05 * u * u;
  float tiles = max(1.0, floor(6.2832 * R / ${BARK_TILE[0].toFixed(3)} + 0.5));
  vUv = vec2(round_ / 6.2831853 * tiles + sign(a) * -out_ / ${BARK_TILE[0].toFixed(3)}, y / ${BARK_TILE[1].toFixed(3)} + turn);
  vWorld = w;
  vNormalW = n;
  // The hollows between the buttresses are dark.
  float foot = step(0.05, form.y) * (1.0 - smoothstep(0.0, 1.0, y / max(form.y, 0.1)));
  float hollow = mix(1.0, mix(0.38, 1.0, smoothstep(0.0, 0.5, out_ / max(0.1, form.z))), foot);
  vKind = vec4(fract(turn * 5.37 + size.x * 0.713), hollow, y, smoothstep(0.5, 0.97, u));
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
  fragmentShader: /* glsl */ `${COMMON}${LIGHT}${FADE}${BARK}
varying vec3 vWorld, vRest, vNormalW;
varying vec2 vUv;
varying vec4 vKind;
varying float vMist;
void main() {
  vec3 n = normalize(vNormalW), along = normalize(vec3(0.0, 1.0, 0.0) - n * n.y);
  float y = vKind.z;
  // Moss climbs from the ground, and higher on the damp side.
  float wet = 0.5 + 0.5 * dot(normalize(n.xz + 0.001), vec2(-0.72, 0.69));
  float damp = 0.72 * wet + 0.5 * exp(-max(0.0, y) * 0.35) - smoothstep(3.0, 22.0, y) * 0.22 - smoothstep(20.0, 36.0, y) * 0.16;
  Wood w = barkAt(vUv, n, normalize(cross(n, along)), along, smoothstep(0.42, 0.58, vKind.x), vKind.w, damp, vKind.y, vRest);
  gl_FragColor = air(litWood(w, vWorld), vMist, behind(vWorld));
}`,
};
