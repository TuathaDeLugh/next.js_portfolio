import { BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Quaternion, ShaderMaterial, Sphere, Vector3 } from 'three';
import type { Planting } from './foliage';
import { type Air, clamp, COMMON, createRandom, LIGHT, mix, type Random, smooth } from './kit';

/** 0 is for right beside the eye, 1 for the middle distance, 2 for far off in the mist. */
export type Detail = 0 | 1 | 2;

export interface TrunkItem {
  x: number;
  z: number;
  /** Thickness at breast height, from the middle to the bark. */
  radius: number;
  height: number;
  turn: number;
  /** 0 to 1: how far the plank buttresses run out. */
  buttress: number;
  /** Metres it drifts sideways for each metre it climbs, towards `turn`. */
  lean?: number;
}

export interface CrownItem {
  /** The middle of its base, where the trunk ends. */
  at: readonly [number, number, number];
  radius: number;
  turn: number;
  /** -1 to 1: towards blue, or towards yellow. */
  hue: number;
  /** 0.7 to 1.3. */
  value: number;
  /** 0 is the broad umbrella of a giant, 1 the round crown of the closed canopy. */
  shape: number;
}

export interface LianaItem {
  from: Vector3;
  to: Vector3;
  /** How far it hangs below a straight line, in metres. */
  sag: number;
  radius: number;
}

const materials = new WeakMap<Air, Map<string, ShaderMaterial>>();
/** One material of each sort, so nothing is compiled twice. */
function shared(air: Air, name: string, make: () => ShaderMaterial) {
  let all = materials.get(air);
  if (!all) materials.set(air, (all = new Map()));
  let material = all.get(name);
  if (!material) all.set(name, (material = make()));
  return material;
}

/** The camera never leaves the shaft in the middle, so what stands nearest to it is drawn first and hides the rest. */
const nearestFirst = <T>(items: readonly T[], x: (item: T) => number, z: (item: T) => number) =>
  [...items].sort((p, q) => Math.hypot(x(p), z(p)) - Math.hypot(x(q), z(q)));

/**
 * Far things fade into exactly what the sky behind them shows, so that they can't be told from it when the mist is full.
 * Without this, a trunk far below the eye would fade into the dark of the forest floor.
 */
const FADE = /* glsl */ `
vec3 behind(vec3 world) {
  vec3 to = world - uEye;
  return uEye + to * min(1.0, 40.0 / length(to));
}
`;

/** Bark, painted. Both go after COMMON in a fragment shader. */
const LIMB = /* glsl */ `
/** The bark high up, where every tree is much alike: smooth, and weathered by the sun. */
vec3 limb(vec3 world) { return mix(vec3(0.44, 0.39, 0.34), vec3(0.66, 0.62, 0.53), noise3(world * vec3(2.6, 0.9, 2.6))); }
`;
const BARK = /* glsl */ `
/**
 * q is the place on the wood in metres, with y along it. kind is 0 for furrowed bark and 1 for smooth pale bark.
 * fine is 1 close by and 0 far off, where small marks would only flicker. dent comes back as 0 in a furrow and 1 on a ridge.
 */
vec3 bark(vec3 q, float kind, float fine, out float dent) {
  float broad = noise3(q * vec3(1.3, 0.32, 1.3) + 7.0);
  float wander = noise3(q * vec3(4.6, 0.5, 4.6));
  float line = abs(wander - 0.5);
  float grain = noise3(q * vec3(17.0, 2.4, 17.0));
  // Furrows run along the lines where slow noise crosses its middle, so they split and meet again.
  float furrow = smoothstep(0.015, 0.11, line + (grain - 0.5) * 0.05);
  dent = mix(1.0, mix(furrow, 0.92 + 0.08 * grain, kind), 0.35 + 0.65 * fine);
  vec3 rough = mix(vec3(0.34, 0.27, 0.25), vec3(0.60, 0.50, 0.43), furrow * 0.75 + broad * 0.25);
  rough *= 0.88 + 0.24 * grain * fine;
  vec3 pale = mix(vec3(0.56, 0.52, 0.45), vec3(0.72, 0.69, 0.60), broad);
  // Old leaf-scar rings, hardly there.
  pale *= 1.0 - 0.08 * fine * smoothstep(0.62, 0.8, noise(vec2(q.y * 5.0, broad * 3.0)));
  vec3 c = mix(rough, pale, kind);
  // Lichen: pale crusts with soft uneven edges, and a few rusty ones.
  float crust = noise3(q * vec3(3.4, 2.1, 3.4) + 31.0) * 0.7 + broad * 0.3 + (grain - 0.5) * 0.2;
  c = mix(c, vec3(0.72, 0.78, 0.68), smoothstep(0.60, 0.70, crust) * (0.25 + 0.5 * kind));
  float rust = noise3(q * vec3(3.9, 2.9, 3.9) + 71.0) + (grain - 0.5) * 0.2;
  c = mix(c, vec3(0.62, 0.46, 0.35), smoothstep(0.70, 0.82, rust) * (0.1 + 0.25 * kind));
  return c;
}
`;

// Trunks -------------------------------------------------------------------------------------------------------------

/** How high the buttresses start and how far they run out on the ground, in metres. */
const finSize = (t: TrunkItem) => ({ high: t.buttress * Math.min(5.6, 2.3 + 2.3 * t.radius), long: t.buttress * (0.9 + 1.75 * t.radius) });

/** The middle of a trunk at height y, and how thick it is there. For planting things on it. The shader below does the same sum. */
export function trunkAt(trunk: TrunkItem, y: number) {
  const { x, z, radius, height, turn, lean = 0 } = trunk;
  const u = clamp(y / height);
  const drift = lean * height * Math.pow(u, 1.5);
  const sway = 6.75 * u * (1 - u) * (1 - u) * (0.22 + 0.4 * radius);
  return {
    at: new Vector3(x + Math.cos(turn) * drift + Math.sin(u * 5.2 + turn * 3) * sway, y, z + Math.sin(turn) * drift + Math.cos(u * 4.1 + turn * 7) * sway),
    radius: radius * (1 - 0.42 * u) * (1 - 0.85 * smooth(0.965, 1, u)) + radius * 0.32 * Math.exp(-Math.max(0, y) / (0.5 + radius)),
  };
}

/** position is (angle, height, how far out along a buttress) and side is which face of the buttress. The trunk's true shape is made in the shader. */
function trunkGeometry(detail: Detail) {
  const place: number[] = [];
  const side: number[] = [];
  const index: number[] = [];
  const sheet = (rows: number, columns: number, corner: (row: number, column: number) => [number, number, number, number]) => {
    const first = side.length;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++) {
        const [angle, height, out, face] = corner(r, c);
        place.push(angle, height, out);
        side.push(face);
        if (!r || !c) continue;
        const q = first + r * columns + c;
        index.push(q - columns - 1, q - 1, q - columns, q - columns, q - 1, q);
      }
  };
  const round = [14, 8, 6][detail];
  const rings = [16, 9, 5][detail];
  // The first ring is under the ground, and they stand closer together low down, where the trunk changes most.
  const level = (r: number) => (r === 0 ? -1 : r === rings - 1 ? 1 : 0.965 * Math.pow((r - 1) / (rings - 3), 1.6));
  sheet(rings, round + 1, (r, c) => [(c / round) * Math.PI * 2, level(r), 0, 9]);
  const levels = [[-0.07, 0, 0.05, 0.13, 0.25, 0.42, 0.66, 1], [-0.07, 0.04, 0.2, 0.48, 1], []][detail];
  const across = detail ? [[0, -1], [1, 0], [0, 1]] : [[0, -1], [0.5, -1], [1, 0], [0.5, 1], [0, 1]];
  if (levels.length)
    for (let f = 0; f < 5; f++) {
      const angle = ((f + 0.28 * Math.sin(f * 2.7)) / 5) * Math.PI * 2;
      sheet(levels.length, across.length, (r, c) => [angle, levels[r], across[c][0], across[c][1]]);
    }
  return { place: new Float32Array(place), side: new Float32Array(side), index };
}

/** Trunks that stand on y = 0. One draw call. */
export function createTrunks(air: Air, items: readonly TrunkItem[], detail: Detail = 0) {
  const shape = trunkGeometry(detail);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(shape.place, 3));
  geometry.setAttribute('side', new BufferAttribute(shape.side, 1));
  geometry.setIndex(shape.index);
  geometry.instanceCount = items.length;
  const size = new Float32Array(items.length * 4);
  const form = new Float32Array(items.length * 4);
  const low = new Vector3(Infinity, 0, Infinity);
  const high = new Vector3(-Infinity, 0, -Infinity);
  nearestFirst(items, (t) => t.x, (t) => t.z).forEach((t, i) => {
    size.set([t.x, t.z, t.radius, t.height], i * 4);
    form.set([t.turn, finSize(t).high, finSize(t).long, t.lean ?? 0], i * 4);
    const out = t.radius * 2 + finSize(t).long + Math.abs(t.lean ?? 0) * t.height + 1;
    low.min(new Vector3(t.x - out, -1, t.z - out));
    high.max(new Vector3(t.x + out, t.height, t.z + out));
  });
  geometry.setAttribute('size', new InstancedBufferAttribute(size, 4));
  geometry.setAttribute('form', new InstancedBufferAttribute(form, 4));
  geometry.boundingSphere = items.length ? new Sphere(low.clone().add(high).multiplyScalar(0.5), low.distanceTo(high) / 2) : new Sphere();
  return new Mesh(geometry, shared(air, 'trunk', () => trunkMaterial(air)));
}

const trunkMaterial = (air: Air) =>
  new ShaderMaterial({
    uniforms: air.uniforms,
    side: DoubleSide,
    vertexShader: /* glsl */ `${COMMON}
attribute float side;
attribute vec4 size, form;
varying vec3 vPlace, vWorld, vNormalW;
varying vec4 vKind;
varying float vMist, vTop;
void main() {
  float R = size.z, tall = size.w, turn = form.x;
  bool fin = side < 5.0;
  float ang = position.x + turn;
  vec2 dir = vec2(cos(ang), sin(ang)), across = vec2(-dir.y, dir.x);
  float luck = fract(sin(position.x * 41.0 + turn * 17.0) * 437.5);
  float finTall = form.y * (0.62 + 0.5 * luck);
  float y = fin ? position.y * finTall : (position.y < 0.0 ? -0.4 : position.y * tall);
  float u = clamp(y / tall, 0.0, 1.0);
  // It slips into the foot of its crown at the top.
  float bole = R * (1.0 - 0.42 * u) * (1.0 - 0.85 * smoothstep(0.965, 1.0, u)) + R * 0.32 * exp(-max(0.0, y) / (0.5 + R));
  vec2 off; vec3 n;
  float hollow = 1.0;
  if (fin) {
    float w = clamp(position.y, 0.0, 1.0);
    // A plank that sweeps down in a hollow curve and runs out along the ground as a root.
    float reach = form.z * (0.72 + 0.5 * fract(luck * 7.3)) * (pow(1.0 - w, 2.1) * 0.7 + 0.3 * exp(-w * 13.0));
    float o = position.z;
    float out1 = bole * 0.8 + o * (bole * 0.2 + reach);
    float thick = mix(bole * 0.42, 0.035 + 0.05 * R, smoothstep(0.0, 0.5, o)) * (1.0 - 0.5 * w);
    float bend = sin(o * 2.6 + luck * 6.0) * 0.16 * reach * o * (1.0 - w);
    off = dir * out1 + across * (side * thick * (1.0 - step(0.99, o)) + bend);
    n = vec3(across * side + dir * (0.25 + 0.5 * step(0.99, o)), 0.0).xzy;
    n.y = 0.25 + 0.6 * step(0.99, o);
    hollow = mix(0.45, 1.0, smoothstep(0.0, 0.75, o)) * mix(0.6, 1.0, smoothstep(0.0, 0.16, w));
  } else {
    float flute = form.y * 0.02 * cos(ang * 5.0 - turn * 5.0) * exp(-max(0.0, y) / (form.y * 1.7 + 0.1));
    float r = bole * (1.0 + 0.055 * sin(ang * 2.0 + u * 4.0) + 0.035 * sin(ang * 3.0 - u * 7.0 + turn) + flute);
    off = dir * r;
    n = vec3(dir.x, 0.0, dir.y);
    hollow = mix(1.0, mix(0.4, 1.0, smoothstep(0.0, 0.9, y / max(form.y, 0.1))), step(0.05, form.y));
  }
  float sway = 6.75 * u * (1.0 - u) * (1.0 - u) * (0.22 + 0.4 * R);
  vec2 axis = vec2(cos(turn), sin(turn)) * form.w * tall * pow(u, 1.5) + vec2(sin(u * 5.2 + turn * 3.0), cos(u * 4.1 + turn * 7.0)) * sway;
  // The trees give a little at the top when a gust goes over, very slowly.
  axis += vec2(0.83, 0.31) * sin(uTime * 0.31 + size.x + size.y) * 0.05 * u * u;
  vec3 root = (modelMatrix * vec4(size.x, 0.0, size.y, 1.0)).xyz;
  vec3 w = root + vec3(off.x + axis.x, y, off.y + axis.y);
  vPlace = vec3(off.x, y, off.y) + vec3(turn * 9.0, 0.0, size.x);
  vWorld = w;
  vNormalW = n;
  vTop = smoothstep(0.72, 0.97, u);
  vKind = vec4(fract(turn * 5.37 + size.x * 0.713), hollow, y, R);
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}${FADE}${LIMB}${BARK}
varying vec3 vPlace, vWorld, vNormalW;
varying vec4 vKind;
varying float vMist, vTop;
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : 1.0);
  float away = distance(vWorld, uEye), fine = 1.0 - smoothstep(9.0, 38.0, away);
  float kind = smoothstep(0.38, 0.62, vKind.x), dent;
  vec3 base = bark(vPlace, kind, fine, dent);
  float y = vKind.z;
  // Brown and violet near the ground, paler and greener towards the light.
  base *= mix(vec3(0.92, 0.80, 0.86), vec3(0.98, 1.02, 0.88), smoothstep(1.0, 26.0, y));
  base = mix(base, limb(vWorld), vTop);
  // Moss climbs from the ground, and higher on the damp side.
  float damp = 0.5 + 0.5 * dot(normalize(n.xz + 0.001), vec2(-0.72, 0.69));
  float patchy = noise3(vPlace * vec3(1.5, 0.55, 1.5) + 3.0) * 0.7 + noise3(vPlace * vec3(5.5, 3.0, 5.5)) * 0.3;
  float moss = smoothstep(0.50, 0.66, patchy + 0.30 * damp - 0.10 + 0.24 * exp(-max(0.0, y) * 0.35) - smoothstep(3.0, 22.0, y) * 0.16 - smoothstep(20.0, 36.0, y) * 0.2);
  vec3 velvet = mix(vec3(0.24, 0.35, 0.20), vec3(0.47, 0.55, 0.24), noise3(vPlace * 9.0) * fine + 0.5 * (1.0 - fine));
  base = mix(base, velvet, moss * 0.86);
  float shade = vKind.y * mix(0.5, 1.0, mix(dent, 1.0, moss));
  // Small turns of the surface, so that light from the side finds the ridges.
  n = normalize(n + vec3(0.0, (dent - 0.5) * 0.25 * fine, 0.0));
  vec3 c = lit(base, base, n, shade, 0.0, vWorld);
  gl_FragColor = air(c, vMist, behind(vWorld));
}`,
  });

// Crowns -------------------------------------------------------------------------------------------------------------

/** A heap of leaves at the end of a branch, in crown radii, made of small uneven clumps. */
interface Lobe {
  at: Vector3;
  wide: number;
  high: number;
  clumps: Clump[];
}
interface Clump {
  at: Vector3;
  size: number;
  /** Its height as a part of its width. */
  flat: number;
  lobe: Lobe;
}

const LOBES = 22;
const LIMBS = 5;
/** Leafy twigs, leaves on each, their length in crown radii, and their width as a part of that. */
const LEAFAGE = [
  { sprays: 360, leaves: 7, long: 0.045, wide: 0.46, lift: 0.55 },
  { sprays: 180, leaves: 5, long: 0.064, wide: 0.46, lift: 0.4 },
  { sprays: 40, leaves: 3, long: 0.11, wide: 0.5, lift: 0.15 },
] as const;
/**
 * The mass of leaves that the single leaves are laid over: clumps in each lobe and how much they're swollen to make up for the rest,
 * corners round a clump, how far from its top each ring lies, in radians, and how small the leaves are that are painted on it.
 * Far away one dab of paint stands for a whole spray.
 */
const MASS = [
  { clumps: 7, swell: 1, around: 5, rings: [0.75, 1.75], small: 1 },
  { clumps: 3, swell: 1.5, around: 5, rings: [0.75, 1.75], small: 1.1 },
  { clumps: 1, swell: 2.1, around: 5, rings: [0.8, 1.75], small: 1 },
] as const;
/** Sides and lengths of the trunk's last stretch, the limbs, their branches and the twigs on those. */
const WOOD = [
  { stem: [7, 4], limb: [6, 6], branch: [4, 3], twig: [3, 1] },
  { stem: [4, 2], limb: [4, 3], branch: [3, 2], twig: [0, 0] },
  { stem: [0, 0], limb: [3, 2], branch: [0, 0], twig: [0, 0] },
] as const;

/** Where the lobes sit: in flat separate tiers for a giant, or all over a dome. */
function lobesOf(round: boolean, random: Random) {
  return Array.from({ length: LOBES }, (_, i): Lobe => {
    let at: Vector3;
    let wide: number;
    let high: number;
    const turn = i * 2.39996 + random.between(-0.25, 0.25);
    if (round) {
      const k = (i + 0.4) / LOBES;
      const fall = Math.acos(1 - 1.28 * k);
      wide = random.between(0.2, 0.3);
      high = wide * random.between(0.5, 0.75);
      const out = 0.72 * Math.sin(fall) * random.between(0.84, 1.08);
      at = new Vector3(Math.cos(turn) * out, 0.36 + 0.42 * Math.cos(fall) + random.between(-0.07, 0.07), Math.sin(turn) * out);
    } else {
      // One on top, six round it, ten outside, and five low ones that hang apart.
      const ring = i < 1 ? 0 : i < 7 ? 1 : i < 17 ? 2 : 3;
      const spin = [0, (i - 1) / 6, (i - 7) / 10 + 0.04, (i - 17) / 5 + 0.11][ring] * Math.PI * 2 + random.between(-0.25, 0.25);
      wide = [0.24, 0.22, 0.18, 0.11][ring] * random.between(0.75, 1.25);
      high = wide * random.between(0.3, 0.5);
      const out = [0.05, 0.39, 0.74, 0.62][ring] * random.between(0.84, 1.1);
      at = new Vector3(Math.cos(spin) * out, [0.85, 0.78, 0.64, 0.47][ring] + random.between(-0.08, 0.06), Math.sin(spin) * out);
    }
    const lobe: Lobe = { at, wide, high, clumps: [] };
    const first = random() * 6;
    for (let c = 0; c < 7; c++) {
      const a = first + c * 2.39996;
      const out = c ? wide * random.between(0.5, 1.02) : wide * 0.1;
      const size = wide * (c ? random.between(0.3, 0.52) : 0.52);
      const middle = new Vector3(at.x + Math.cos(a) * out, at.y + high * (c ? random.between(-0.55, 0.4) : 0.45), at.z + Math.sin(a) * out);
      // Inside the crown's own radius, with room for the leaves.
      const far = Math.hypot(middle.x, middle.z) || 1;
      const k = Math.min(1, (0.95 - size) / far);
      lobe.clumps.push({ at: middle.set(middle.x * k, middle.y, middle.z * k), size, flat: random.between(0.55, 0.8), lobe });
    }
    return lobe;
  });
}

interface Baked {
  position: Float32Array;
  /** The leaf's own direction. */
  normal: Int8Array;
  /** The direction of the lobe it belongs to, and how far across the leaf. */
  bulk: Int8Array;
  /** Its tint (1 is wood), how open to the sky it is, and how freely it moves. On the mass under the leaves: which lobe it is, and a place on it. */
  trait: Uint8Array;
  index: number[];
}

/** One whole crown, one metre in radius. Both shapes have the same number of corners in the same order, so one draw call can hold both. */
function bakeCrown(round: boolean, detail: Detail): Baked {
  const random = createRandom(round ? 91 : 17);
  const lobes = lobesOf(round, random);
  const position: number[] = [];
  const normal: number[] = [];
  const bulk: number[] = [];
  const trait: number[] = [];
  const index: number[] = [];
  const byte = (v: number) => Math.round(clamp(v, -1, 1) * 127);
  const corner = (p: Vector3, n: Vector3, b: Vector3, across: number, tint: number, open: number, flex: number, more = 0) => {
    // Nothing reaches past its own radius.
    const far = Math.hypot(p.x, p.z);
    const k = far > 0.995 ? 0.995 / far : 1;
    position.push(p.x * k, p.y, p.z * k);
    normal.push(byte(n.x), byte(n.y), byte(n.z), 0);
    bulk.push(byte(b.x), byte(b.y), byte(b.z), byte(across));
    trait.push(Math.round(clamp(tint) * 255), Math.round(clamp(open) * 255), Math.round(clamp(flex) * 255), Math.round(clamp(more) * 255));
    return position.length / 3 - 1;
  };
  /** How much of the sky the other lobes leave open above a point. */
  const sky = (p: Vector3, own?: Lobe) => {
    let open = 1;
    for (const l of lobes) {
      if (l === own) continue;
      const near = Math.hypot(p.x - l.at.x, p.z - l.at.z) / (l.wide * 1.1);
      if (near < 1) open *= 1 - 0.72 * (1 - near * near) * smooth(0.02, 0.2, l.at.y - p.y);
    }
    return open;
  };

  /** How open to the light a place on a lobe is: bright on top, dim below and in the folds. */
  const openAt = (p: Vector3, lobe: Lobe, out: Vector3) => {
    const e = (p.y - lobe.at.y) / lobe.high;
    return (0.1 + 0.9 * smooth(-0.95, 0.85, e) * (0.5 + 0.5 * smooth(-0.35, 0.6, out.y))) * sky(p, lobe);
  };
  const up = new Vector3(0, 1, 0);
  const [d, s, n, tip, mid] = [0, 1, 2, 3, 4].map(() => new Vector3());

  // Leaves, the outermost first, so that they hide what lies behind them.
  const { sprays, leaves, long, wide, lift } = LEAFAGE[detail];
  const weights = lobes.map((l) => l.wide * (l.wide + l.high));
  const whole = weights.reduce((sum, w) => sum + w, 0);
  const spots: { at: Vector3; out: Vector3; open: number; far: number }[] = [];
  const all = lobes.flatMap((l) => l.clumps);
  for (let i = 0; i < sprays; i++) {
    let pick = ((i + random()) / sprays) * whole;
    const lobe = lobes[Math.max(0, weights.findIndex((w) => (pick -= w) <= 0))];
    const at = new Vector3();
    const out = new Vector3();
    for (let tries = 0; tries < 12; tries++) {
      const clump = random.pick(lobe.clumps);
      // More of them round the sides, where they make the outline.
      const y = mix(-0.7, 1, random() * (random() < 0.6 ? 0.62 : 1));
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(1 - y * y);
      out.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const depth = clump.size * random.between(0.88, 1.06);
      at.set(clump.at.x + out.x * depth, clump.at.y + out.y * depth * clump.flat, clump.at.z + out.z * depth);
      // Not inside a neighbouring clump, where nobody would see it.
      if (!all.some((o) => o !== clump && Math.hypot(o.at.x - at.x, (o.at.y - at.y) / o.flat, o.at.z - at.z) < o.size * 0.85)) break;
    }
    const side = new Vector3((at.x - lobe.at.x) / lobe.wide, (at.y - lobe.at.y) / lobe.wide, (at.z - lobe.at.z) / lobe.wide).normalize();
    spots.push({ at, open: openAt(at, lobe, out), out: out.multiplyScalar(0.7).add(side).normalize(), far: at.distanceTo(new Vector3(0, 0.35, 0)) });
  }
  spots.sort((p, q) => q.far - p.far);
  for (const { at, out, open } of spots) {
    // A twig that grows out of the lobe, more along it than straight up, with its leaves left and right and one at the end.
    const axis = new Vector3(random.between(-1, 1), random.between(-0.5, 0.5), random.between(-1, 1)).addScaledVector(out, lift).normalize();
    const across = new Vector3().crossVectors(axis, out.clone().addScaledVector(up, 0.35)).normalize();
    const face = new Vector3().crossVectors(across, axis).normalize();
    const tint = random() * 0.9;
    const reach = long * random.between(1.1, 2);
    for (let l = 0; l < leaves; l++) {
      const end = l === leaves - 1;
      const way = l % 2 ? 1 : -1;
      const k = (l + 0.5) / leaves;
      const size = long * random.between(0.78, 1.18);
      const open2 = end ? 0 : random.between(0.65, 1.15);
      d.copy(axis).addScaledVector(across, way * open2).addScaledVector(face, random.between(-0.3, 0.35)).normalize();
      s.crossVectors(d, face).normalize();
      n.crossVectors(s, d).normalize();
      if (n.dot(out) < 0) n.negate();
      const foot = at.clone().addScaledVector(axis, reach * (k - 0.35));
      const half = size * wide * 0.5;
      // The tips hang a little.
      tip.copy(foot).addScaledVector(d, size).addScaledVector(up, -size * random.between(0.05, 0.35));
      const light = open * random.between(0.86, 1.1);
      const nl = n.clone().addScaledVector(s, -0.4).normalize();
      const nr = n.clone().addScaledVector(s, 0.4).normalize();
      if (detail === 0) {
        mid.copy(foot).addScaledVector(d, size * 0.42).addScaledVector(n, -half * 0.3);
        const q = corner(foot, n, out, 0, tint, light * 0.8, 0.1);
        corner(mid.clone().addScaledVector(s, -half), nl, out, -1, tint, light, 0.5);
        corner(tip, n, out, 0, tint, light, 1);
        corner(mid.clone().addScaledVector(s, half), nr, out, 1, tint, light, 0.5);
        index.push(q, q + 1, q + 2, q, q + 2, q + 3);
      } else {
        // Far enough away for one triangle to be a leaf: half of one, pointed at both ends.
        mid.copy(foot).addScaledVector(d, size * 0.42).addScaledVector(s, half * 1.5 * way);
        const q = corner(foot, n, out, 0, tint, light * 0.85, 0.1);
        corner(mid, way < 0 ? nl : nr, out, way, tint, light, 0.5);
        corner(tip, n, out, 0, tint, light, 1);
        index.push(q, q + 1, q + 2);
      }
    }
  }

  // Under the single leaves lies the mass of each clump, uneven, with more leaves painted on it. It closes the crown where it should be thick.
  const { clumps, swell, around, rings, small } = MASS[detail];
  lobes.forEach((lobe, l) => {
    lobe.clumps.slice(0, clumps).forEach(({ at, size, flat }, which) => {
      const first = position.length / 3;
      const start = random() * 6;
      const far = Math.hypot(at.x, at.z);
      const grown = Math.min(size * swell, Math.max(size, 0.97 - far));
      rings.forEach((polar, r) => {
        for (let c = 0; c < around; c++) {
          const a = start + ((c + r * 0.5) / around) * Math.PI * 2;
          const out = new Vector3(Math.cos(a) * Math.sin(polar), Math.cos(polar), Math.sin(a) * Math.sin(polar));
          const reach = grown * random.between(0.86, 1.2);
          const p = new Vector3(at.x + out.x * reach, at.y + out.y * reach * flat, at.z + out.z * reach);
          const open = openAt(p, lobe, out);
          const side = new Vector3((p.x - lobe.at.x) / lobe.wide, (p.y - lobe.at.y) / lobe.wide, (p.z - lobe.at.z) / lobe.wide).normalize();
          out.addScaledVector(side, 0.45).normalize();
          corner(p, out, out, (Math.cos(a) * polar * small) / 2.5, 0.94, open, (l * 7 + which) / 255, 0.5 + (Math.sin(a) * polar * small) / 5);
          const q = first + r * around + c;
          const e = first + r * around + ((c + 1) % around);
          if (!r && c > 1) index.push(first, q - 1, q);
          if (r) index.push(q - around, q, e - around, e - around, q, e);
        }
      });
    });
  });

  // Limbs fork from the top of the trunk, and every branch ends in the lobe it carries.
  const tube = (path: (t: number) => Vector3, thick: (t: number) => number, [sides, lengths]: readonly [number, number]) => {
    const first = position.length / 3;
    for (let r = 0; r <= lengths; r++) {
      const t = r / lengths;
      const at = path(t);
      d.copy(path(Math.min(1, t + 0.05))).sub(path(Math.max(0, t - 0.05))).normalize();
      s.crossVectors(d, Math.abs(d.y) < 0.95 ? up : new Vector3(1, 0, 0)).normalize();
      n.crossVectors(s, d).normalize();
      const open = 0.3 + 0.7 * sky(at);
      for (let c = 0; c <= sides; c++) {
        const a = (c / sides) * Math.PI * 2;
        const way = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a));
        corner(at.clone().addScaledVector(way, thick(t)), way, way, 0, 1, open, 0);
        if (!r || !c) continue;
        const q = first + r * (sides + 1) + c;
        index.push(q - sides - 2, q - 1, q - sides - 1, q - sides - 1, q - 1, q);
      }
    }
  };
  const bow = (a: Vector3, b: Vector3, c: Vector3) => (t: number) => new Vector3().addScaledVector(a, (1 - t) * (1 - t)).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(c, t * t);
  const { stem, limb, branch, twig } = WOOD[detail];
  const top = round ? 0.26 : 0.3;
  // The trunk goes on into the crown for a while, and the limbs leave it one above the other.
  const bole = (t: number) => new Vector3(0.02 * t * Math.sin(t * 5), mix(-0.15, top, t), 0.03 * t * Math.sin(t * 4 + 1));
  if (stem[0]) tube(bole, (t) => mix(0.03, 0.046, smooth(0, 0.16, t)) * mix(1, 0.62, t), stem);
  const limbs = Array.from({ length: LIMBS }, (_, i) => {
    const a = ((i * 2 + random.between(-0.22, 0.22)) / LIMBS) * Math.PI * 2;
    const out = (round ? 0.36 : 0.46) * random.between(0.85, 1.1);
    const end = new Vector3(Math.cos(a) * out, (round ? 0.42 : 0.57) + random.between(-0.07, 0.07), Math.sin(a) * out);
    const from = bole(detail === 2 ? 0.1 : mix(0.42, 0.97, i / (LIMBS - 1)));
    // Low limbs run outward before they rise, as if reaching round the others.
    const bend = new Vector3(end.x * random.between(0.5, 0.7), mix(from.y, end.y, random.between(0.3, 0.5)), end.z * random.between(0.5, 0.7));
    return { end, path: bow(from, bend, end) };
  });
  limbs.forEach(({ path }, i) => tube(path, (t) => mix(0.037 - i * 0.002, 0.015, Math.pow(t, 0.75)), limb));
  if (branch[0])
    for (const lobe of lobes) {
      const gap = (l: (typeof limbs)[number]) => Math.hypot(l.end.x - lobe.at.x, l.end.z - lobe.at.z);
      const near = limbs.reduce((best, l) => (gap(l) < gap(best) ? l : best));
      const from = near.path(lobe.at.y < near.end.y ? random.between(0.45, 0.7) : random.between(0.7, 0.98));
      const to = lobe.at.clone().addScaledVector(up, lobe.high * 0.1);
      const bend = from.clone().lerp(to, 0.5).add(new Vector3(random.between(-0.05, 0.05), -0.04, random.between(-0.05, 0.05)));
      const path = bow(from, bend, to);
      tube(path, (t) => mix(0.015, 0.005, t), branch);
      if (twig[0])
        for (const clump of lobe.clumps) {
          const start = path(random.between(0.45, 0.85));
          tube((t) => start.clone().lerp(clump.at, t), (t) => mix(0.006, 0.002, t), twig);
        }
    }
  return { position: new Float32Array(position), normal: new Int8Array(normal), bulk: new Int8Array(bulk), trait: new Uint8Array(trait), index };
}

const baked = new Map<string, Baked>();
const crownShape = (round: boolean, detail: Detail) => {
  const name = `${round} ${detail}`;
  let shape = baked.get(name);
  if (!shape) baked.set(name, (shape = bakeCrown(round, detail)));
  return shape;
};

/** Whole crowns. One draw call, whatever their shapes. */
export function createCrowns(air: Air, items: readonly CrownItem[], detail: Detail) {
  const geometry = new InstancedBufferGeometry();
  for (const [round, mark] of [[false, ''], [true, 'B']] as const) {
    const shape = crownShape(round, detail);
    geometry.setAttribute(`position${mark}`, new BufferAttribute(shape.position, 3));
    geometry.setAttribute(`normal${mark}`, new BufferAttribute(shape.normal, 4, true));
    geometry.setAttribute(`bulk${mark}`, new BufferAttribute(shape.bulk, 4, true));
    geometry.setAttribute(`trait${mark}`, new BufferAttribute(shape.trait, 4, true));
    geometry.setIndex(shape.index);
  }
  geometry.instanceCount = items.length;
  const place = new Float32Array(items.length * 4);
  const vary = new Float32Array(items.length * 4);
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  nearestFirst(items, (c) => c.at[0], (c) => c.at[2]).forEach((c, i) => {
    place.set([...c.at, c.radius], i * 4);
    vary.set([c.turn, c.hue, c.value, c.shape], i * 4);
    low.min(new Vector3(...c.at).subScalar(c.radius + 1));
    high.max(new Vector3(...c.at).addScalar(c.radius * 1.15 + 1));
  });
  geometry.setAttribute('place', new InstancedBufferAttribute(place, 4));
  geometry.setAttribute('vary', new InstancedBufferAttribute(vary, 4));
  geometry.boundingSphere = items.length ? new Sphere(low.clone().add(high).multiplyScalar(0.5), low.distanceTo(high) / 2) : new Sphere();
  return new Mesh(geometry, shared(air, detail ? 'far crown' : 'crown', () => crownMaterial(air, detail > 0)));
}

/** From further off a crown is painted with one leaf for each dab instead of nine, which nobody can see through the mist. */
const crownMaterial = (air: Air, far: boolean) =>
  new ShaderMaterial({
    uniforms: air.uniforms,
    side: DoubleSide,
    vertexShader: /* glsl */ `${COMMON}
attribute vec4 bulk, trait, bulkB, traitB, normalB, place, vary;
attribute vec3 positionB;
varying vec3 vWorld, vNormalW, vBulk;
varying vec4 vLeaf, vTree;
varying vec3 vMass;
varying float vMist;
void main() {
  bool dome = vary.w > 0.5;
  vec3 p = dome ? positionB : position;
  vec4 n = dome ? normalB : vec4(normal, 0.0);
  vec4 b = dome ? bulkB : bulk;
  vec4 k = dome ? traitB : trait;
  // No two trees alike: some are mirrored, and all are drawn in a little here and there.
  float luck = fract(sin(dot(place.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float flip = luck > 0.5 ? -1.0 : 1.0;
  p.x *= flip; n.x *= flip; b.x *= flip;
  float round2 = atan(p.z, p.x + 1e-5);
  p.xz *= mix(1.0, 0.91 + 0.06 * sin(round2 * 2.0 + luck * 40.0) + 0.03 * sin(round2 * 3.0 + luck * 90.0), smoothstep(0.06, 0.3, length(p.xz)));
  float rim = smoothstep(0.15, 0.7, length(p.xz));
  p.y = p.y * (0.9 + 0.22 * fract(luck * 7.0)) + 0.06 * rim * sin(p.x * 4.2 + luck * 21.0) * cos(p.z * 3.7 + luck * 33.0);
  float cs = cos(vary.x), sn = sin(vary.x);
  mat3 turn = mat3(cs, 0.0, -sn, 0.0, 1.0, 0.0, sn, 0.0, cs);
  vec3 root = (modelMatrix * vec4(place.xyz, 1.0)).xyz;
  vec3 w = root + turn * p * place.w;
  // A gust crosses the crown: the limbs give slowly, and the leaves flutter after it.
  float g = gust(w.xz);
  float free = smoothstep(0.1, 1.0, length(p));
  float beat = k.x * 40.0 + dot(w, vec3(1.7, 0.6, 1.3));
  w += vec3(0.83, -0.2, 0.31) * (g * 0.30 + 0.07 * sin(uTime * 0.5 + root.x)) * free;
  if (k.x < 0.92) w += vec3(sin(uTime * 1.3 + beat), sin(uTime * 1.9 + beat * 1.3) * 0.8, cos(uTime * 1.1 + beat)) * (0.02 + 0.07 * g) * k.z;
  vWorld = w;
  vNormalW = turn * n.xyz;
  vBulk = turn * b.xyz;
  // How far towards the sun it stands in its own crown, -1 to 1.
  vec3 within = turn * (p - vec3(0.0, dome ? 0.4 : 0.62, 0.0)) * vec3(1.1, dome ? 1.7 : 2.6, 1.1);
  vLeaf = vec4(k.x, k.y, b.w, k.z);
  vMass = vec3(b.w * 2.5, k.w * 5.0 - 2.5, floor(k.z * 255.0 + 0.5));
  vTree = vec4(vary.y, vary.z, dot(within, uSun), luck);
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}${FADE}${LIMB}
varying vec3 vWorld, vNormalW, vBulk;
varying vec4 vLeaf, vTree;
varying vec3 vMass;
varying float vMist;
/**
 * Leaves painted on the mass, overlapping like shingles and pointing away from the top of their lobe. q is the place on it.
 * Gives the leaf's own number, how far it is from the edge of the leaf (0 in the gaps), and which half of the leaf this is.
 */
vec3 painted(vec2 q, float which) {
  const float S = 4.4;
  vec2 shift = vec2(which * 7.0, which * 3.0);
  vec2 p = q * S + shift, cell = floor(p);
  vec3 best = vec3(0.0);
  float top = -1.0;
  const int R = ${far ? 0 : 1};
  for (int y = -R; y <= R; y++) for (int x = -R; x <= R; x++) {
    vec2 c = cell + vec2(x, y);
    float h = hash(c + 0.5), g = fract(h * 57.31);
    vec2 middle = c + 0.5 + (vec2(g, fract(h * 91.7)) - 0.5) * 0.6;
    vec2 way = normalize(middle - shift + 0.01);
    float lean = (fract(h * 37.1) - 0.5) * 1.9;
    way = way * cos(lean) + vec2(-way.y, way.x) * sin(lean);
    vec2 to = p - middle;
    float along = dot(to, way) / 1.0, across = dot(to, vec2(-way.y, way.x)) / 0.46;
    float inside = (1.0 - along * along) * (1.0 - 0.3 * along) - abs(across);
    if (inside > 0.0 && h > top) { top = h; best = vec3(g, inside, sign(across)); }
  }
  return best;
}
void main() {
  vec3 leaf = normalize(vNormalW), mass = normalize(vBulk);
  vec3 view = normalize(vWorld - uEye);
  float fine = 1.0 - 0.45 * smoothstep(40.0, 140.0, distance(vWorld, uEye));
  bool inner = vLeaf.x > 0.92;
  if (vLeaf.x > 0.97) {
    vec3 wood = mix(limb(vWorld), vec3(0.42, 0.48, 0.28), smoothstep(0.2, 0.9, leaf.y) * 0.5);
    gl_FragColor = air(lit(wood, wood, leaf, vLeaf.y, 0.0, vWorld), vMist, behind(vWorld));
    return;
  }
  float face = dot(mass, uSun);
  // What the crown itself leaves of the sun on this side of it.
  float reach = smoothstep(-0.75, 0.35, face + vTree.z * 0.55);
  float shade = clamp(vLeaf.y * mix(0.4, 1.06, reach), 0.0, 1.0);
  float tint = vLeaf.x;
  // Laid down like gouache: the shaded mass, then a middle green, then the lights, each in dabs. A leaf is one dab.
  float fold = vLeaf.z;
  if (inner) {
    vec3 stroke = painted(vMass.xy, vMass.z);
    // Towards its outline the mass comes apart into single leaves, so that the sky shows between them.
    ${far ? '' : 'if (stroke.y < 0.62 * (1.0 - smoothstep(0.05, 0.62, abs(dot(mass, view))))) discard;'}
    tint = mix(0.45, stroke.x * 0.9, fine);
    fold = stroke.z * fine;
    leaf = normalize(mass + vec3(stroke.x - 0.5, fold * 0.3, fract(stroke.x * 7.0) - 0.5) * 1.1);
    shade *= mix(0.72, mix(0.3, 1.0, smoothstep(0.0, 0.28, stroke.y)), fine);
  }
  // The crown is modelled as a soft heap first and as leaves second.
  vec3 n = normalize(mass + leaf * 0.5);
  float lay = shade + (tint - 0.45) * 0.5;
  vec3 deep = mix(vec3(0.15, 0.25, 0.25), vec3(0.21, 0.32, 0.28), tint);
  vec3 green = mix(vec3(0.26, 0.37, 0.25), vec3(0.34, 0.42, 0.25), tint);
  vec3 open = mix(vec3(0.43, 0.48, 0.28), vec3(0.57, 0.54, 0.33), tint);
  vec3 base = mix(deep, green, smoothstep(0.18, 0.36, lay));
  base = mix(base, open, smoothstep(0.52, 0.80, lay));
  base *= 0.93 + 0.14 * smoothstep(-0.2, 0.2, fold);
  vec3 through = mix(vec3(0.44, 0.50, 0.17), vec3(0.60, 0.57, 0.24), tint);
  // Only thin outer sprays let light through, and most of all between the eye and the sun.
  float towards = pow(max(0.0, dot(view, uSun)), 2.0);
  float leafy = (inner ? 0.35 : 1.0) * smoothstep(0.25, 0.8, shade) * (0.35 + 0.65 * towards) * (0.4 + 0.6 * vLeaf.w);
  vec3 hue = vTree.x > 0.0 ? vec3(1.18, 1.04, 0.78) : vec3(0.82, 0.97, 1.12);
  base *= mix(vec3(1.0), hue, abs(vTree.x)) * vTree.y;
  // The low sun is warm where it strikes.
  base *= mix(vec3(1.0), vec3(1.22, 1.12, 0.95), smoothstep(0.15, 0.75, dot(n, uSun)) * shade * (1.0 - uNight));
  gl_FragColor = air(lit(base, through, n, shade, leafy, vWorld), vMist, behind(vWorld));
}`,
  });

// Boughs and lianas --------------------------------------------------------------------------------------------------

/** Collects wood that's built where it stands. `grain` is the place on the bark in metres, with y along it. */
function createWood() {
  const position: number[] = [];
  const normal: number[] = [];
  const grain: number[] = [];
  const own: number[] = [];
  const root: number[] = [];
  const index: number[] = [];
  const corner = (p: Vector3, n: Vector3, g: readonly [number, number, number], traits: readonly [number, number, number, number], r: Vector3) => {
    position.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    grain.push(...g);
    own.push(...traits);
    root.push(r.x, r.y, r.z);
    return position.length / 3 - 1;
  };
  const d = new Vector3();
  const u = new Vector3();
  const v = new Vector3();
  const last = new Vector3();
  return {
    corner,
    index,
    /** A round or flattened stem along `path`. `thick` gives its half widths and may lift the bark at an angle. */
    tube(path: readonly Vector3[], sides: number, root: Vector3, thick: (t: number, angle: number) => readonly [number, number], traits: (t: number, angle: number) => readonly [number, number, number, number], seed: number) {
      const first = position.length / 3;
      let along = 0;
      path.forEach((at, i) => {
        d.copy(path[Math.min(path.length - 1, i + 1)]).sub(path[Math.max(0, i - 1)]).normalize();
        // The frame is carried along the stem, so that it never spins.
        if (!i) u.crossVectors(d, Math.abs(d.y) < 0.9 ? v.set(0, 1, 0) : v.set(1, 0, 0));
        else along += at.distanceTo(last);
        u.addScaledVector(d, -u.dot(d)).normalize();
        v.crossVectors(u, d).normalize();
        last.copy(at);
        const t = i / (path.length - 1);
        for (let c = 0; c <= sides; c++) {
          const a = (c / sides) * Math.PI * 2;
          const [x, y] = [Math.cos(a), Math.sin(a)];
          const [wide, high] = thick(t, c === sides ? 0 : a);
          const p = new Vector3().addScaledVector(u, x * wide).addScaledVector(v, y * high);
          const n = new Vector3().addScaledVector(u, x / Math.max(wide, 1e-4)).addScaledVector(v, y / Math.max(high, 1e-4)).normalize();
          corner(p.add(at), n, [x * wide + seed * 3.1, along + seed * 11, y * high + seed * 1.7], traits(t, a), root);
          if (!i || !c) continue;
          const q = first + i * (sides + 1) + c;
          index.push(q - sides - 2, q - 1, q - sides - 1, q - sides - 1, q - 1, q);
        }
      });
    },
    build(air: Air) {
      const geometry = new BufferGeometry();
      const all = { position, normal, grain, root };
      for (const [name, list] of Object.entries(all)) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), 3));
      geometry.setAttribute('own', new BufferAttribute(new Float32Array(own), 4));
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      geometry.boundingSphere!.radius += 0.6;
      return new Mesh(geometry, shared(air, 'wood', () => woodMaterial(air)));
    },
  };
}

const woodMaterial = (air: Air) =>
  new ShaderMaterial({
    uniforms: air.uniforms,
    side: DoubleSide,
    vertexShader: /* glsl */ `${COMMON}
attribute vec3 grain, root;
// Its sort (0 furrowed bark, 1 smooth bark, 2 moss), how open to the light, how freely it moves, and how mossy it is.
attribute vec4 own;
varying vec3 vGrain, vWorld, vNormalW;
varying vec4 vOwn;
varying float vMist;
void main() {
  vec3 w = (modelMatrix * vec4(position, 1.0)).xyz, r = (modelMatrix * vec4(root, 1.0)).xyz;
  float g = gust(r.xz), beat = r.x * 1.7 + r.z * 2.3;
  // Long things swing slowly. Moss trembles at its tips.
  vec3 swing = vec3(sin(uTime * 0.37 + beat), 0.0, cos(uTime * 0.29 + beat * 1.3)) * (0.10 + 0.22 * g);
  swing += vec3(0.83, 0.0, 0.31) * g * 0.25;
  if (own.x > 1.5) swing = swing * 0.35 + vec3(sin(uTime * 1.1 + position.x * 5.0), 0.1, cos(uTime * 0.9 + position.z * 5.0)) * (0.02 + 0.06 * g);
  w += swing * own.z;
  vGrain = grain;
  vWorld = w;
  vNormalW = mat3(modelMatrix) * normal;
  vOwn = own;
  vMist = mistFor(r, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}${FADE}${BARK}
varying vec3 vGrain, vWorld, vNormalW;
varying vec4 vOwn;
varying float vMist;
void main() {
  vec3 n = normalize(vNormalW);
  float fine = 1.0 - smoothstep(8.0, 30.0, distance(vWorld, uEye));
  float speck = noise3(vGrain * 11.0);
  vec3 velvet = mix(vec3(0.20, 0.31, 0.19), vec3(0.50, 0.57, 0.24), 0.5 + (speck - 0.5) * (0.4 + 0.9 * fine));
  vec3 c;
  if (vOwn.x > 1.5) {
    // A wisp of moss: grey-green, paler towards its tip.
    n *= gl_FrontFacing ? 1.0 : -1.0;
    vec3 wisp = mix(velvet, vec3(0.52, 0.57, 0.40), vOwn.w);
    c = lit(wisp, vec3(0.62, 0.66, 0.30), n, vOwn.y, 0.8, vWorld);
  } else {
    float dent;
    vec3 base = bark(vGrain, clamp(vOwn.x, 0.0, 1.0), fine, dent);
    float patchy = noise3(vGrain * vec3(2.6, 1.1, 2.6)) * 0.65 + noise3(vGrain * vec3(8.0, 5.0, 8.0)) * 0.35;
    float moss = smoothstep(0.42, 0.62, patchy * 0.75 + n.y * 0.42 * vOwn.w + 0.34 * vOwn.w - 0.16);
    base = mix(base, velvet, moss * 0.92);
    n = normalize(n + vec3(0.0, (mix(dent, speck, moss) - 0.5) * 0.35 * fine, 0.0));
    c = lit(base, base, n, vOwn.y * mix(0.55, 1.0, mix(dent, 0.75 + 0.5 * speck, moss)), 0.0, vWorld);
  }
  gl_FragColor = air(c, vMist, behind(vWorld));
}`,
  });

export interface BoughOptions {
  /** 0 to 1: how much moss lies along the top. */
  moss?: number;
  /** Wisps of moss hanging below, for each metre. */
  wisps?: number;
  /** Its thickness at the end, as a part of `radius`. */
  end?: number;
  seed?: number;
}

/** A point on a bough, the way it runs there, and how thick it is. */
const boughCurve = (points: readonly Vector3[]) => new CatmullRomCurve3([...points], false, 'centripetal');

/** A great limb along a curve, mossy on top, with wisps hanging below. Built in the coordinates of its points. One draw call. */
export function createBough(air: Air, points: readonly Vector3[], radius: number, { moss = 0.8, wisps = 9, end = 0.3, seed = 5 }: BoughOptions = {}) {
  const random = createRandom(seed);
  const wood = createWood();
  const curve = boughCurve(points);
  const long = curve.getLength();
  const steps = Math.round(clamp(long / (radius * 1.1), 10, 44));
  const root = curve.getPointAt(0.5);
  const path = Array.from({ length: steps + 1 }, (_, i) => {
    const at = curve.getPointAt(i / steps);
    // Never quite straight.
    const k = radius * 0.16 * smooth(0, 2, i) * smooth(0, 2, steps - i);
    return at.add(new Vector3(random.between(-k, k), random.between(-k, k), random.between(-k, k)));
  });
  const thickAt = (t: number) => radius * mix(1, end, Math.pow(t, 0.8)) * (1 + 0.5 * Math.exp(-t * 16));
  const sides = 12;
  const lumps = Array.from({ length: 24 }, () => random.between(-1, 1));
  wood.tube(
    path,
    sides,
    root,
    (t, a) => {
      // Cushions of moss swell the upper side.
      const lump = lumps[Math.floor(t * 17 + a * 3.7) % 24];
      const top = Math.max(0, Math.sin(a)) * moss;
      const r = thickAt(t) * (1 + 0.05 * lump + 0.05 * Math.sin(a * 2 + t * 9));
      return [r, r + top * radius * (0.1 + 0.1 * lump)];
    },
    (_, a) => [0.25, 0.62 + 0.38 * smooth(-0.9, 0.4, Math.sin(a)), 0, moss],
    seed,
  );
  const [d, side, down] = [new Vector3(), new Vector3(), new Vector3(0, -1, 0)];
  /** A thin curved blade of moss, from a place on the bark. */
  const blade = (at: Vector3, way: Vector3, flat: Vector3, size: number, wide: number, drop: number, age: number) => {
    const n = new Vector3().crossVectors(way, flat).normalize();
    const rows = [0, 0.4, 0.75, 1].map((t) => {
      const p = at.clone().addScaledVector(way, size * t).addScaledVector(down, drop * t * t);
      const half = wide * (t === 1 ? 0 : 1 - t * 0.55);
      const traits = [2, 0.55 + 0.45 * t, t * Math.min(1, size * 1.6), age * t] as const;
      const grain = [p.x, p.y, p.z] as const;
      if (!half) return [wood.corner(p, n, grain, traits, root)];
      return [-1, 1].map((s) => wood.corner(p.clone().addScaledVector(flat, s * half), n, grain, traits, root));
    });
    for (let r = 1; r < rows.length; r++) {
      const [a, b] = rows[r - 1];
      const [e, f] = rows[r];
      wood.index.push(a, b, e);
      if (f !== undefined) wood.index.push(b, f, e);
    }
  };
  let t = 0.02;
  while (t < 0.98 && wisps) {
    // They hang in clumps, with bare bark between.
    const clump = Math.round(random.between(3, 9));
    const size = random.between(0.35, 1) * (0.25 + radius * 1.4);
    for (let i = 0; i < clump; i++) {
      const k = clamp(t + random.between(-0.18, 0.18) / long);
      curve.getTangentAt(k, d);
      side.crossVectors(d, down).normalize();
      const a = random.between(-1.1, 1.1);
      const r = thickAt(k) * 0.93;
      const at = curve.getPointAt(k).addScaledVector(down, Math.cos(a) * r).addScaledVector(side, Math.sin(a) * r);
      const way = new Vector3().copy(down).addScaledVector(side, Math.sin(a) * 0.25 + random.between(-0.1, 0.1)).addScaledVector(d, random.between(-0.15, 0.15)).normalize();
      const flat = d.clone().applyAxisAngle(down, random.between(-0.8, 0.8));
      blade(at, way, flat, size * random.between(0.4, 1), random.between(0.008, 0.02), 0, 1);
    }
    t += clump / wisps / long;
  }
  // A short fringe of moss softens the outline on top.
  for (let i = 0; i < long * 16 * moss; i++) {
    const k = random();
    curve.getTangentAt(k, d);
    side.crossVectors(d, down).normalize();
    const a = random.between(-1.7, 1.7);
    const r = thickAt(k) * (0.98 + 0.12 * moss * Math.max(0, Math.cos(a)));
    const out = new Vector3().addScaledVector(down, -Math.cos(a)).addScaledVector(side, Math.sin(a));
    const at = curve.getPointAt(k).addScaledVector(out, r);
    const way = out.clone().addScaledVector(d, random.between(-0.7, 0.7)).addScaledVector(side, random.between(-0.4, 0.4)).normalize();
    blade(at, way, d.clone().applyAxisAngle(out, random() * 3), random.between(0.04, 0.11), random.between(0.008, 0.016), random.between(0, 0.05), 0.25);
  }
  return wood.build(air);
}

/** Places along and round a bough for leafy twigs, which grow outward and up with their faces to the light. `radius` and `end` are the bough's own. */
export function twigs(random: Random, points: readonly Vector3[], count: number, radius = 0.2, end = 0.3): Planting[] {
  const curve = boughCurve(points);
  const up = new Vector3(0, 1, 0);
  return Array.from({ length: count }, (_, i) => {
    // Few near the trunk, more towards the end, where the light is.
    const t = clamp(mix(0.12, 1, Math.pow((i + random()) / count, 0.75)), 0, 0.995);
    const d = curve.getTangentAt(t);
    const side = new Vector3().crossVectors(d, up).normalize();
    const over = new Vector3().crossVectors(side, d).normalize();
    // Left and right in turn, seldom straight up, never down.
    const a = (i % 2 ? 1 : -1) * random.between(0.35, 1.75);
    const out = new Vector3().addScaledVector(over, Math.cos(a)).addScaledVector(side, Math.sin(a));
    const at = curve.getPointAt(t).addScaledVector(out, radius * mix(1, end, Math.pow(t, 0.8)) * 0.85);
    const way = out.clone().addScaledVector(d, mix(0.35, 1.5, t) * random.between(0.7, 1.2)).addScaledVector(up, 0.45).normalize();
    const face = up.clone().addScaledVector(out, 0.25).addScaledVector(way, -way.dot(up) - 0.25 * way.dot(out)).normalize();
    const across = new Vector3().crossVectors(way, face).normalize();
    face.crossVectors(across, way);
    return {
      at: [at.x, at.y, at.z],
      turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across, way, face)),
      size: random.between(0.7, 1.15),
      hue: random.between(-0.5, 0.7),
      value: random.between(0.82, 1.15),
    };
  });
}

/** Lianas that hang from one place to another. Some are plain, some are two stems wound round each other, some are flat and wavy like a ladder. One draw call. */
export function createLianas(air: Air, items: readonly LianaItem[]) {
  const wood = createWood();
  items.forEach(({ from, to, sag, radius }, i) => {
    const random = createRandom(i * 97 + 13);
    const long = from.distanceTo(to) + sag;
    const sort = i % 5 === 1 ? 'wound' : i % 5 === 3 ? 'ladder' : 'plain';
    const steps = Math.round(clamp(long / (sort === 'plain' ? 0.9 : 0.5), 10, sort === 'plain' ? 24 : 40));
    const bends = Array.from({ length: 4 }, () => random.between(-1, 1));
    const wander = Math.min(0.28, long * 0.018);
    const root = from.clone().lerp(to, 0.5);
    const middle = (t: number) => {
      const held = Math.sin(Math.PI * t);
      const p = from.clone().lerp(to, t);
      p.y -= sag * 4 * t * (1 - t);
      p.x += held * wander * (bends[0] * Math.sin(t * 7 + bends[1] * 3) + 0.4 * Math.sin(t * 17 + bends[2] * 5));
      p.z += held * wander * (bends[2] * Math.sin(t * 6 + bends[3] * 3) + 0.4 * Math.cos(t * 15 + bends[1] * 5));
      return p;
    };
    const flex = Math.min(1.4, long * 0.09);
    const traits = (t: number) => [i % 3 === 0 ? 0 : 0.7, 0.9, Math.sin(Math.PI * t) * flex, 0.35 + 0.25 * bends[3]] as const;
    const line = (way: (t: number) => Vector3) => Array.from({ length: steps + 1 }, (_, s) => way(s / steps));
    if (sort === 'wound')
      for (const half of [0, Math.PI]) {
        const turns = long * 0.55;
        wood.tube(line((t) => middle(t).add(new Vector3(Math.cos(t * turns * 6.283 + half), 0, Math.sin(t * turns * 6.283 + half)).multiplyScalar(radius * 0.72))), 5, root, () => [radius * (half ? 0.62 : 0.74), radius * (half ? 0.62 : 0.74)], traits, i + half);
      }
    else if (sort === 'ladder') {
      // Its flat stem waves from side to side, as Bauhinia's does.
      const axis = new Vector3(bends[0], 0, bends[1] + 0.01).normalize();
      wood.tube(line((t) => middle(t).addScaledVector(axis, Math.sin(t * long * 7.5) * radius * 0.9)), 6, root, () => [radius * 1.5, radius * 0.45], traits, i);
    } else wood.tube(line(middle), 6, root, (t) => { const r = radius * (1 + 0.1 * Math.sin(t * long * 3)); return [r, r]; }, traits, i);
  });
  return wood.build(air);
}
