import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, type Texture, Vector2, Vector3, Vector4 } from 'three';
import { type Air, clamp, COMMON, createRandom, type Frame, LIGHT, mix, type Part, type Random, smooth } from './kit';
import { PRINT } from './places';

/**
 * One great leaf of a wild banana. It arrives rolled up like a cigar, leans over, and uncurls until it lies open round a picture.
 *
 * The leaf is drawn in its own measures first: `x` runs along the midrib towards the tip, `t` runs across it from -1 (the margin
 * that is rolled up inside) to 1 (the margin that comes loose first), both measured from the middle of the picture. Then it is rolled,
 * leaned and hung, all in the vertex shader. The same sums are written out here in plain code, for the stalk and for the tests.
 */
const TILT = (10 * Math.PI) / 180;
const LEAN = (56 * Math.PI) / 180;
const BASE = -2.62;
const TIP = 2.98;
const LONG = TIP - BASE;
/** Leaf that lies perfectly still and flat round the picture. */
const STILL = 0.07;
/** Where the stalk comes out of the plant. x is for a stalk from the right. */
const PLANT = { x: 3.9, y: -2.6, z: -1.9 } as const;
/** Shared with the shader, where they are typed out again. */
const ROLL = { middle: 0.14, slope: 0.05, from: 0.05, lag: 0.3, last: 0.62, loose: 5 } as const;

export interface Outline {
  /** Half the picture's width and height. */
  wide: number;
  high: number;
  /** Half the leaf's width where it is widest. */
  half: number;
  /** In the picture's plane: along the midrib to the tip, and across it to the margin that comes loose first. */
  along: readonly [number, number];
  across: readonly [number, number];
  way: 1 | -1;
}

export function outlineOf(aspect: number, way: 1 | -1): Outline {
  const wide = PRINT.wide / 2;
  const high = wide / aspect;
  return {
    wide,
    high,
    half: mix(1.5, 1.66, clamp((high - 0.73) / 0.34)),
    along: [-way * Math.cos(TILT), -Math.sin(TILT)],
    across: [-way * Math.sin(TILT), Math.cos(TILT)],
    way,
  };
}
/** Half the leaf's width where the side vein `q` (0 at the stalk, 1 at the tip) reaches the margin. */
export const widthAt = (half: number, q: number) => half * Math.pow(1 - Math.pow(1 - clamp(q / 0.17), 2.4), 0.62) * (1 - Math.pow(clamp((q - 0.5) / 0.5), 2));
/** Side veins leave the midrib nearly square and bend towards the tip. */
export const veinAt = (half: number, q: number, t: number) => BASE + q * LONG + widthAt(half, q) * (0.08 + 0.3 * q * q) * t * t;
/** From the leaf's own measures to the picture's plane. */
export const flat = (o: Outline, x: number, v: number): [number, number] => [o.along[0] * x + o.across[0] * v, o.along[1] * x + o.across[1] * v];
/** Metres outside the part that lies still. */
export const beyond = (o: Outline, x: number, v: number) => {
  const [a, b] = flat(o, x, v);
  return Math.hypot(Math.max(0, Math.abs(a) - o.wide - STILL), Math.max(0, Math.abs(b) - o.high - STILL));
};

/** How tightly it is curled at `t`, in radians for the whole half of the leaf. The loose margin opens first and the rolled one last. */
export function curl(t: number, q: number, open: number) {
  const from = ROLL.from + (ROLL.lag * (1 - t)) / 2 - 0.05 * q;
  const p = smooth(from, from + ROLL.last, open);
  return ((1.6 / (ROLL.middle + ROLL.slope * t)) * (1 - p)) / (1 + ROLL.loose * p);
}
const ARCS = 14;
/** How long the stalk is, in the leaf's own measures. */
const STALK = 4;
/** The rolled leaf cut across: how far across and how far forward a point is, and which way it is turned there. */
export function section(t: number, q: number, half: number, open: number): [number, number, number] {
  const step = t / ARCS;
  let [across, forward, angle] = [0, 0, 0];
  for (let i = 0; i < ARCS; i++) {
    const turn = curl((i + 0.5) * step, q, open) * step;
    const chord = (half * step * Math.sin(turn / 2 + 1e-5)) / (turn / 2 + 1e-5);
    across += Math.cos(angle + turn / 2) * chord;
    forward += Math.sin(angle + turn / 2) * chord;
    angle += turn;
  }
  return [across, forward, angle];
}

/** How far the margins have relaxed: they hang a little too far at first, and settle. */
export const settle = (open: number) => smooth(0.45, 0.92, open) + 0.2 * Math.sin(Math.PI * smooth(0.76, 1, open));
/** Where the whole blade stands while it leans over into place. */
export function stance(o: Outline, open: number) {
  const gone = smooth(0.02, 0.78, open);
  const lean = LEAN * (1 - gone) - 0.03 * Math.sin(Math.PI * smooth(0.7, 1, open));
  // Towards the tip's side and up, whichever side the stalk is on.
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  const turn = ([x, y]: readonly [number, number]): [number, number] => [x * c + o.way * y * s, y * c - o.way * x * s];
  const along = turn(o.along);
  const across = turn(o.across);
  const foot = flat(o, BASE, 0);
  const back = 1 - smooth(0.46, 0.9, open);
  const low = 1 - smooth(0, 0.8, open);
  return {
    along,
    across,
    /** The middle of the picture. */
    middle: [foot[0] + o.way * 0.3 * low - along[0] * BASE, foot[1] - 0.7 * low - along[1] * BASE, -0.9 * back] as [number, number, number],
    /** The tip comes after the rest. */
    drag: 0.75 * Math.sin(Math.PI * gone) * (1 - smooth(0.6, 1, open)),
  };
}
/** How far an open leaf hangs back at a point, without its strips. */
const hang = (d: number) => (d * d) / (d + 0.35);

/** Where a point of the smooth leaf is, without the small strips and the wind. Only for the tests and the stalk: the shader does this by itself. */
export function poseOf(o: Outline, q: number, t: number, open: number): [number, number, number] {
  const x = veinAt(o.half, q, t);
  const v = widthAt(o.half, q);
  const at = stance(o, open);
  const [across, forward, angle] = section(t, q, v, open);
  const loose = settle(open) * Math.pow(1 - Math.min(1, Math.abs(curl(t, q, open)) / 3), 2);
  const f = hang(beyond(o, x, v * t)) * loose;
  const u = (x - BASE) / LONG;
  const a = across - Math.sin(angle) * -0.72 * f + at.drag * u * u;
  const z = forward + Math.cos(angle) * -0.72 * f;
  return [at.middle[0] + at.along[0] * x + at.across[0] * a, at.middle[1] + at.along[1] * x + at.across[1] * a - 0.4 * f, at.middle[2] + z];
}

/** The four corners of the curve that the stalk follows. It bends so that it always meets the blade. */
export function stalkOf(o: Outline, open: number): [number, number, number][] {
  const foot = poseOf(o, 0, 0, open);
  const ahead = poseOf(o, 0.02, 0, open).map((n, i) => n - foot[i]);
  const long = Math.hypot(...ahead) || 1;
  return [[o.way * PLANT.x, PLANT.y, PLANT.z], [o.way * (PLANT.x + 0.1), mix(-0.9, 0.3, open), PLANT.z + 0.05], [foot[0] - (ahead[0] / long) * 0.95, foot[1] - (ahead[1] / long) * 0.95, foot[2] - (ahead[2] / long) * 0.95], foot];
}

const CELL = 0.2;
const cellAt = (x: number, y: number) => Math.round(x / CELL) * 1000 + Math.round(y / CELL);
/** How far back and forward any bit of a leaf comes between rolled and open, for each small square of the picture's plane. */
let passes: Map<number, [number, number]> | null = null;
function findPasses() {
  const found = new Map<number, [number, number]>();
  // The squarest picture has the broadest leaf, and a leaf from the left is the same one in a mirror.
  const o = outlineOf(1.41, 1);
  const mark = (x: number, y: number, z: number) => {
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1]) {
        const cell = cellAt(x + i * CELL, y + j * CELL);
        const was = found.get(cell);
        if (!was) found.set(cell, [z, z]);
        else if (z < was[0]) was[0] = z;
        else if (z > was[1]) was[1] = z;
      }
  };
  for (let k = 0; k <= 24; k++) {
    for (let i = 0; i <= 24; i++) for (let j = -7; j <= 7; j++) mark(...poseOf(o, i / 24, j / 7, k / 24));
    const [a, b, c, d] = stalkOf(o, k / 24);
    for (let i = 0; i <= 20; i++) {
      const [t, u] = [i / 20, 1 - i / 20];
      const at = (n: number) => a[n] * u * u * u + b[n] * 3 * u * u * t + c[n] * 3 * u * t * t + d[n] * t * t * t;
      mark(at(0), at(1), at(2));
    }
  }
  return found;
}
/** Whether a leaf or its stalk passes through this point on its way from rolled to open, give or take `room` metres. With `before`, standing in front of it counts too. Measured from the middle of the picture, which faces +z. */
export function sweeps(way: 1 | -1, x: number, y: number, z: number, room = 0.1, before = false) {
  if (Math.abs(x) > 6 || Math.abs(y) > 6 || Math.abs(z) > 3) return false;
  const pass = (passes ??= findPasses()).get(cellAt(x * way, y));
  return !!pass && z > pass[0] - room && (before || z < pass[1] + room);
}

/** What both shaders know about a leaf, and how it's painted. */
const PAINT = /* glsl */ `
/** Metres along the midrib where this side vein begins, how far across (-1 to 1), half the width there, and how close to a tear (1 on its edge). */
varying vec4 vLeaf;
/** How tightly it is curled, how young it is, 1 for a stalk, and how open to the light it is. */
varying vec4 vState;
varying vec3 vWorld, vNormalW, vAlongW;
varying float vMist;
/** A wave that fades out before it gets finer than the screen. */
float wave(float x, float width) { return sin(x * 6.2832) * smoothstep(0.55, 0.16, width); }
#ifdef RICH
/** Cells between the finest veins, each crossed by short rungs at heights of its own. x is the veins, y the rungs. */
vec2 cells(float m, float metres, float px) {
  float lane = m * 54.0;
  float vein = smoothstep(0.30, 0.48, abs(fract(lane) - 0.5)) * smoothstep(0.55, 0.2, px * 54.0);
  float rung = metres * 46.0 + hash(vec2(floor(lane), 1.0)) * 7.0;
  float gone = step(0.25, hash(vec2(floor(lane), floor(rung))));
  return vec2(vein, smoothstep(0.34, 0.48, abs(fract(rung) - 0.5)) * gone * smoothstep(0.55, 0.2, max(px, fwidth(metres)) * 46.0));
}
#endif
vec3 leafColour(vec3 n, bool front, float mild, out vec3 normal) {
  float m = vLeaf.x, side = sign(vLeaf.y), off = abs(vLeaf.y), metres = off * vLeaf.z;
  float curled = vState.x, young = max(0.0, vState.y), shade = vState.w, withered = max(0.0, -vState.y);
  vec3 along = normalize(vAlongW);
  float px = fwidth(m);
  // Gentle folds between the strong side veins, and fine veins on top of them.
  float folds = veins(m, side, off);
  float fold = wave(folds, px * 5.2) * (0.25 + 1.1 * noise(vec2(m * 0.8, side * 6.0)));
  float fine = wave(m * 27.0 + 0.8 * noise(vec2(m * 9.0, side)), px * 27.0);
  float streak = noise(vec2(m * 30.0, off * 1.2 + side * 11.0)) - 0.5;
  streak *= smoothstep(0.6, 0.15, px * 34.0);
  float patches = noise(vec2(m * 1.1 + side * 5.0, off * 1.7 + 3.0));
  float near = smoothstep(0.0, 0.3, off);
  float tilt = (fold * 0.125 + fine * 0.035) * near * mild;
  #ifdef RICH
  tilt = (-wave(folds + 0.25, px * 5.2) * 0.2 + fine * 0.04) * near * mild;
  #endif
  normal = normalize(n + along * tilt);

  vec3 base = mix(vec3(0.20, 0.42, 0.25), vec3(0.40, 0.58, 0.22), smoothstep(0.2, 0.85, patches * 0.75 + 0.25 * off));
  vec3 through = mix(vec3(0.52, 0.66, 0.20), vec3(0.82, 0.80, 0.30), smoothstep(0.25, 0.9, patches));
  float tone = 1.0 + (streak * 0.15 + fine * 0.06 + fold * 0.07) * mild;
  // The strong side veins: thin pale lines, each with a darker hollow beside it.
  float rib = abs(fract(folds + 0.25) - 0.5) * 2.0;
  float line = smoothstep(1.0 - 0.05 - px * 8.0, 1.0, rib) * smoothstep(0.5, 0.15, px * 5.2) * near * (1.0 - 0.5 * off) * mild;
  float beside = smoothstep(0.6, 0.97, rib) * (1.0 - line) * mild;
  base = mix(base * tone * (1.0 - 0.12 * beside), vec3(0.62, 0.72, 0.38), line * 0.45);
  through = mix(through * tone * (1.0 - 0.16 * beside), vec3(0.93, 0.93, 0.55), line * 0.5);
  #ifdef RICH
  // Against the light you see every cell.
  vec2 cell = cells(m, metres, px) * near * mild;
  through *= 1.0 - 0.17 * cell.x - 0.07 * cell.y * (1.0 - cell.x);
  base *= 1.0 - 0.06 * cell.x - 0.015 * cell.y;
  // The brush went along the veins, in strokes that end somewhere.
  float stroke = noise(vec2(m * 7.5 + side * 3.0, off * 2.3 + 11.0)), dab = noise(vec2(m * 15.0 + 3.0, off * 4.1 + side * 7.0));
  base = mix(base, base * vec3(1.22, 1.14, 0.86), smoothstep(0.56, 0.62, stroke) * 0.5 * mild);
  base = mix(base, base * vec3(0.72, 0.82, 0.92), smoothstep(0.60, 0.66, dab) * 0.5 * mild);
  through = mix(through, through * vec3(1.07, 1.05, 0.8), smoothstep(0.56, 0.62, stroke) * 0.6 * mild);
  // Where something has lived on it: short streaks along the veins, brown in the middle and yellow round it.
  vec2 spot = vec2(m * 6.0, metres * 2.2 + side * 9.0), sid = floor(spot);
  vec3 dice = vec3(hash(sid), hash(sid + 5.3), hash(sid + 11.9));
  spot = (fract(spot) - 0.25 - 0.5 * dice.xy) * vec2(1.0, 1.9);
  float sick = length(spot) * (1.0 + 0.8 * (dab - 0.5)) - 0.16 * dice.z * step(0.86, dice.x);
  float whole = smoothstep(0.55, 1.0, mild), sore = smoothstep(0.02, -0.02, sick) * whole, yellowing = smoothstep(0.16, 0.0, sick) * whole * step(0.86, dice.x);
  base = mix(mix(base, vec3(0.70, 0.66, 0.24), yellowing * 0.55), vec3(0.40, 0.26, 0.15), sore * 0.85);
  through = mix(mix(through, vec3(0.95, 0.82, 0.30), yellowing * 0.6), vec3(0.42, 0.24, 0.10), sore * 0.85);
  #endif
  // Paler and bluer underneath.
  if (!front) base = mix(base, vec3(0.55, 0.68, 0.46), 0.6);
  // A young leaf is pale and yellow all over.
  base = mix(base, vec3(0.80, 0.85, 0.47) * (1.0 + streak * 0.3 + fine * 0.05 + 0.25 * (patches - 0.5)), young * 0.85);
  through = mix(through, vec3(0.90, 0.93, 0.50), young * 0.7);
  // Towards the midrib it goes pale, and the midrib itself is paler still.
  float thick = 0.055 * (1.0 - 0.6 * smoothstep(0.0, 5.5, m)) + 0.008;
  float core = 1.0 - smoothstep(thick * 0.75, thick * 1.25, metres + 0.004 * streak);
  float halo = 1.0 - smoothstep(0.0, 0.3, metres);
  base = mix(base, vec3(0.66, 0.74, 0.36), halo * halo * 0.55);
  base = mix(base, vec3(0.90, 0.91, 0.62), core);
  through = mix(through, vec3(0.92, 0.90, 0.55), core);
  #ifdef RICH
  // Its groove, painted on where it lies flat.
  base *= 1.0 - 0.40 * smoothstep(0.30, 0.08, metres / thick);
  base = mix(base, vec3(0.95, 0.95, 0.72), smoothstep(0.16, 0.0, abs(metres / thick - 0.48)) * core * 0.5);
  #endif
  // Dry edges: a thin line all along the margin, and brown tongues that run in between the veins.
  float ragged = noise(vec2(m * 21.0, side * 4.0)) * 0.6 + noise(vec2(m * 60.0, side * 9.0)) * 0.4;
  float dryness = smoothstep(0.56, 0.8, noise(vec2(m * 1.35 + 2.0, side * 13.0 + 1.0)));
  float reach = 0.001 + 0.013 * noise(vec2(m * 3.1, side * 2.0 + 20.0)) + 0.17 * dryness * ragged * ragged;
  float dry = smoothstep(reach + 0.014, reach - 0.006, vLeaf.z - metres);
  dry = max(dry, smoothstep(0.8, 0.97, vLeaf.w + 0.16 * (ragged - 0.5)) * 0.9) * (1.0 - young * 0.8);
  float yellowed = smoothstep(reach + 0.16, reach, vLeaf.z - metres) * dryness * (1.0 - young);
  base = mix(base, vec3(0.74, 0.68, 0.24), yellowed * 0.7);
  through = mix(through, vec3(0.95, 0.80, 0.28), yellowed * 0.8);
  vec3 brown = mix(vec3(0.42, 0.27, 0.15), vec3(0.66, 0.47, 0.26), ragged);
  #ifdef RICH
  // Oldest and greyest at the very edge, and darkest where it's still spreading.
  float since = clamp((reach - vLeaf.z + metres) / max(reach, 0.02), 0.0, 1.0);
  brown = mix(brown * vec3(0.72, 0.62, 0.55), mix(brown, vec3(0.70, 0.60, 0.44), smoothstep(0.3, 0.9, since) * 0.7), smoothstep(0.05, 0.3, since));
  brown *= 0.86 + 0.28 * smoothstep(0.3, 0.7, noise(vec2(m * 42.0, off * 6.0)));
  #endif
  base = mix(base, brown, dry);
  through = mix(through, brown * vec3(1.1, 0.85, 0.6), dry);

  // A leaf that died long ago hangs there like brown paper.
  base = mix(base, mix(vec3(0.34, 0.23, 0.15), vec3(0.66, 0.50, 0.31), clamp(ragged + streak * 0.8, 0.0, 1.0)) * (1.0 - 0.3 * beside), withered);
  through = mix(through, vec3(0.62, 0.40, 0.20), withered);

  float leafy = (1.0 - 0.45 * core) * (1.0 - 0.6 * curled) * (1.0 - 0.6 * withered);
  // A stalk is round and solid, with long fibres and a few dark flecks.
  if (vState.z > 0.5) {
    float fibre = noise(vec2(vLeaf.y * 16.0, m * 1.4));
    base = mix(vec3(0.46, 0.56, 0.24), vec3(0.74, 0.77, 0.43), fibre);
    float pale = smoothstep(-0.9, 0.3, m) * (1.0 - young);
    base = mix(base, vec3(0.90, 0.91, 0.62) * (0.92 + 0.16 * fibre), pale * 0.85);
    float old = smoothstep(0.35, 0.0, m + 3.4 + 0.5 * fibre);
    base = mix(base, mix(vec3(0.33, 0.24, 0.17), vec3(0.58, 0.43, 0.25), fibre), old * 0.85);
    base = mix(base, vec3(0.34, 0.25, 0.2), smoothstep(0.66, 0.8, noise(vec2(vLeaf.y * 3.0, m * 4.0))) * smoothstep(0.0, -1.0, m) * 0.5);
    #ifdef RICH
    // The groove along its front, and its two pale shoulders.
    float across = abs(vLeaf.y + 0.5) * step(vLeaf.z, 1.0) + step(1.0, vLeaf.z);
    base *= 1.0 - 0.42 * smoothstep(0.10, 0.02, across);
    base = mix(base, vec3(0.95, 0.95, 0.70), smoothstep(0.06, 0.0, abs(across - 0.16)) * 0.4);
    #endif
    leafy = 0.2 + 0.3 * pale;
    through = base;
    normal = n;
  }
  // Inside the roll it is dark.
  if (front) shade *= 1.0 - 0.72 * curled;
  vec3 c = lit(base, through, normal, shade, leafy, vWorld);
  // The wax on a leaf throws back the sky.
  vec3 look = reflect(normalize(vWorld - uEye), normal);
  float shine = smoothstep(0.1, 0.95, look.y + 0.25 * streak) * (front ? 1.0 : 0.45) * (1.0 - dry) * (1.0 - withered) * shade;
  c = mix(c, byHeight(uMist, vWorld.y + 9.0) * 1.05, shine * shine * 0.4);
  return c;
}
`;

/** Where the strong side veins are, for the relief as well as for the paint. */
const VEINS = /* glsl */ `
float veins(float m, float side, float off) { return m * 5.2 + 0.42 * sin(m * 1.9 + side * 1.3) + 0.2 * sin(m * 5.3 + side * 4.0) + 0.1 * off; }
`;

/** Everything that puts a point of the leaf where it belongs. */
const BEND = /* glsl */ `${COMMON}${VEINS}
attribute vec4 leaf, own;
uniform float uOpen, uSettle, uDrag, uWay, uLate;
uniform vec2 uBox, uShiver;
uniform vec4 uFlat;
uniform vec3 uMiddle, uAlong, uAcross;
uniform vec3 uStalk[4];
varying vec4 vLeaf, vState;
varying vec3 vWorld, vNormalW, vAlongW;
varying vec2 vPicture;
varying float vMist, vFace, vSquare;
const float BASE = ${BASE.toFixed(3)}, LONG = ${LONG.toFixed(3)};

// curl, section, beyond: the same sums as in leaf.ts.
float curl(float t, float q) {
  float from = ${ROLL.from.toFixed(3)} + ${ROLL.lag.toFixed(3)} * (1.0 - t) * 0.5 - 0.05 * q;
  float p = smoothstep(from, from + ${ROLL.last.toFixed(3)}, uOpen);
  return 1.6 / (${ROLL.middle.toFixed(3)} + ${ROLL.slope.toFixed(3)} * t) * (1.0 - p) / (1.0 + ${ROLL.loose.toFixed(3)} * p);
}
vec3 section(float t, float q, float wide) {
  float dt = t / ${ARCS}.0;
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${ARCS}; i++) {
    float turn = curl((float(i) + 0.5) * dt, q) * dt;
    float half_ = turn * 0.5 + 1e-5;
    float chord = wide * dt * sin(half_) / half_;
    c += vec3(cos(c.z + turn * 0.5) * chord, sin(c.z + turn * 0.5) * chord, turn);
  }
  return c;
}
float beyond(vec2 r) {
  vec2 p = uFlat.xy * r.x + uFlat.zw * r.y;
  return length(max(abs(p) - uBox - ${STILL.toFixed(3)}, 0.0));
}
/** How far the open leaf comes forward at r: it hangs back at the margins, in waves, and every strip between two tears hangs its own way. */
float relief(vec2 r, float t, float q) {
  float d = beyond(r);
  float free = smoothstep(0.0, 0.3, d);
  float z = -0.72 * d * d / (d + 0.35);
  float off = abs(t);
  float m = q * LONG;
  z += free * off * off * (0.045 * sin(m * 6.1 + t * 2.0) + 0.02 * sin(m * 15.0 - t));
  // The edges are the last to hear that the leaf is moving.
  z += uLate * 1.5 * free * off * off;
  if (leaf.w < 0.0) return z;
  #ifdef RICH
  // Every strong vein stands up at the back and lies in a hollow at the front. The margin has dried, and curls.
  z += free * 0.011 * sin(veins(m, sign(t), off) * 6.2832) * smoothstep(0.05, 0.3, off);
  float rim = smoothstep(0.84, 1.0, off);
  z += free * rim * rim * (0.045 * sin(m * 4.3 + sign(t) * 2.0) + 0.03 * sin(m * 11.0) - 0.02);
  #endif
  float e = max(0.0, off - leaf.w) * leaf.y;
  z += free * own.x * e * e / (e + 0.12);
  z += free * off * uShiver.y * sin(uShiver.x + m * 2.3 + t * 2.0 + own.z * 4.0);
  return z;
}
/** A point of the blade: where it is, which way it faces, which way the midrib runs there, how curled it is, and how far the wind moves it. */
void onBlade(float x, float t, float q, out vec3 p, out vec3 n, out vec3 toward, out vec3 along, out float curled, out float loose, out float d) {
  vec3 face = vec3(0.0, 0.0, 1.0), s = vec3(leaf.y * t, 0.0, 0.0);
  float u = (x - BASE) / LONG;
  curled = 0.0;
  if (uOpen < 1.0) {
    s = section(t, q, leaf.y);
    curled = curl(t, q);
  }
  toward = face * cos(s.z) - uAcross * sin(s.z);
  vec3 over = uAcross * cos(s.z) + face * sin(s.z);
  loose = 1.0 - min(1.0, curled / 3.0);
  loose *= loose * uSettle;
  vec2 r = vec2(x, leaf.y * t);
  float z = relief(r, t, q) * loose;
  d = beyond(r);
  p = uMiddle + uAlong * x + uAcross * (s.x + uDrag * u * u) + face * s.y + toward * z;
  float e = max(0.0, abs(t) - leaf.w) * leaf.y;
  p.y -= loose * (0.4 * d * d / (d + 0.35) + smoothstep(0.0, 0.3, d) * own.y * e * e);
  // Which way it faces, measured a hand's breadth further along and across.
  float dx = (relief(r + vec2(0.05, 0.0), t, q + 0.05 / LONG) * loose - z) / 0.05;
  float dv = (relief(r + vec2(0.0, 0.03), t + 0.03 / max(leaf.y, 0.05), q) * loose - z) / 0.03;
  n = toward - uAlong * dx - over * dv;
  along = uAlong + toward * dx;
}
`;

const BLADE_VERTEX = /* glsl */ `${BEND}
void main() {
  bool stem = leaf.w < 0.0;
  // The edges of a tear draw apart as the leaf opens.
  float t = leaf.x, q = leaf.z, x = position.x + (stem ? 0.0 : position.y * smoothstep(0.3, 0.9, uOpen));
  vec3 face = vec3(0.0, 0.0, 1.0);
  vec3 p, n, along = uAlong;
  float curled = 0.0, flex = 0.0;
  if (x < BASE) {
    // The stalk: one smooth bow from the plant to the blade.
    float k = clamp(1.0 - (BASE - x) / ${STALK.toFixed(1)}, 0.0, 1.0), j = 1.0 - k;
    p = uStalk[0] * j * j * j + uStalk[1] * 3.0 * j * j * k + uStalk[2] * 3.0 * j * k * k + uStalk[3] * k * k * k;
    along = normalize((uStalk[1] - uStalk[0]) * j * j + (uStalk[2] - uStalk[1]) * 2.0 * j * k + (uStalk[3] - uStalk[2]) * k * k);
    vec3 across = normalize(cross(face, along)) * -uWay;
    vec3 front = normalize(cross(along, across)) * -uWay;
    p += across * position.y + front * position.z;
    n = across * normal.y + front * normal.z;
    flex = 0.22 * k * j;
  } else {
    float loose, d, u = (x - BASE) / LONG;
    vec3 toward;
    onBlade(x, t, q, p, n, toward, along, curled, loose, d);
    if (stem) {
      float thin = mix(0.3, 1.0, smoothstep(0.3, 0.8, uOpen));
      vec3 front = normalize(n);
      p += (uAcross * position.y + front * position.z) * thin;
      n = uAcross * normal.y + front * normal.z;
      curled = 0.0;
    } else {
      flex = 0.55 * smoothstep(0.0, 1.1, d) * loose * (0.5 + 0.5 * abs(t));
    }
    flex += 0.3 * u * u * (1.0 - uOpen);
  }
  vec3 root = modelMatrix[3].xyz;
  vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
  vec3 push = wind(mix(root, w, 0.7), flex, own.z + q * 0.35);
  w += push;
  vLeaf = vec4(stem ? x - BASE : q * LONG, t, leaf.y, own.w);
  if (stem) vLeaf.y = own.x;
  vState = vec4(smoothstep(0.0, 6.0, curled), 1.0 - smoothstep(0.15, 0.95, uOpen), stem ? 1.0 : 0.0, 1.0);
  vPicture = uFlat.xy * x + uFlat.zw * leaf.y * t;
  vWorld = w;
  vNormalW = mat3(modelMatrix) * normalize(n) + push * 0.6;
  vAlongW = mat3(modelMatrix) * along;
  vFace = dot(normalize(vNormalW), modelMatrix[2].xyz);
  vSquare = dot(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), normalize(modelMatrix[2].xyz));
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

/** Drops of water. Each sits on a strip of its own, and runs down it a little while the leaf opens. */
const DROP_VERTEX = /* glsl */ `${BEND}
attribute vec2 drop;
varying vec3 vAt;
varying float vBack;
void main() {
  float run = 1.0 - smoothstep(0.62, 1.0, uOpen), t = leaf.x + drop.y * run, q = leaf.z;
  float x = BASE + q * LONG + leaf.y * (0.08 + 0.3 * q * q) * t * t;
  vec3 p, n, toward, along;
  float curled, loose, d;
  onBlade(x, t, q, p, n, toward, along, curled, loose, d);
  vec3 root = modelMatrix[3].xyz;
  vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
  w += wind(mix(root, w, 0.7), 0.55 * smoothstep(0.0, 1.1, d) * loose * (0.5 + 0.5 * abs(t)), own.z + q * 0.35);
  n = normalize(mat3(modelMatrix) * n);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), n)), up = cross(n, right);
  // It's as round as a bead, heavier below, and longer while it runs.
  float size = drop.x * smoothstep(0.4, 0.62, uOpen);
  vec3 at = position;
  at.y *= at.y < 0.0 ? 1.18 : 1.0 + 0.9 * sin(3.14 * run) * step(0.01, abs(drop.y));
  w += (right * at.x + up * at.y + n * (at.z * 0.72 - 0.03)) * size;
  vAt = position;
  vWorld = w;
  vNormalW = right * normal.x + up * normal.y + n * normal.z;
  vBack = smoothstep(0.0, 0.9, -dot(n, uSun));
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const DROP_FRAGMENT = /* glsl */ `${COMMON}${LIGHT}
varying vec3 vWorld, vNormalW, vAt;
varying float vMist, vBack;
void main() {
  // A drop is a lens: the light from above gathers at its foot, and its top is dark.
  float r = length(vAt.xy), low = smoothstep(0.55, -0.75, vAt.y);
  vec3 green = mix(vec3(0.20, 0.36, 0.13), vec3(0.62, 0.78, 0.30), low);
  vec3 c = lit(green, green * 1.5, normalize(vNormalW), 0.9, 0.0, vWorld) + byHeight(uBeam, vWorld.y) * green * vBack * low * 0.5;
  c *= mix(1.0, 0.5, smoothstep(0.78, 0.97, r) * (1.0 - 0.7 * low));
  vec3 sky = byHeight(uMist, vWorld.y + 9.0) * 1.2;
  vec2 glint = (vAt.xy - vec2(0.30, 0.42)) * mat2(0.8, 0.6, -0.6, 0.8);
  c = mix(c, sky + 0.25 * (1.0 - uNight), smoothstep(1.15, 0.8, length(glint / vec2(0.26, 0.15))) * 0.95);
  c = mix(c, sky, smoothstep(0.10, 0.02, abs(r - 0.74)) * smoothstep(-0.45, -0.75, vAt.y) * 0.55);
  gl_FragColor = air(c, vMist, vWorld);
}`;

const BLADE_FRAGMENT = /* glsl */ `${COMMON}${LIGHT}${VEINS}${PAINT}
uniform sampler2D uPrint;
uniform float uShown, uOpen;
uniform vec2 uBox;
varying vec2 vPicture;
varying float vFace, vSquare;
void main() {
  bool front = gl_FrontFacing;
  vec2 corner = abs(vPicture) - uBox + 0.03;
  float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - 0.03;
  // The leaf is smooth and pale where the picture will lie.
  #ifdef RICH
  float bed = vState.z > 0.5 ? 0.0 : smoothstep(0.16, -0.06, edge);
  #else
  float bed = vState.z > 0.5 ? 0.0 : smoothstep(0.02, -0.12, edge);
  #endif
  vec3 n;
  vec3 c = leafColour(normalize(vNormalW) * (front ? 1.0 : -1.0), front, 1.0 - 0.7 * bed, n);
  float mist = vMist, whole = 0.0;
  vec3 shot = texture2D(uPrint, vPicture / uBox * 0.5 + 0.5).rgb;
  if (front && vState.z < 0.5) {
    float width = max(fwidth(edge), 1e-5);
    float inside = (1.0 - smoothstep(-width * 0.5, width * 0.5, edge)) * uShown;
    // In the roll it takes the light of the leaf, and lying flat it shows its own colours.
    float light = mix(0.3, 1.0, smoothstep(-0.3, 1.0, vFace)) * (1.0 - 0.6 * vState.x);
    c = mix(c, shot * light, inside);
    keeps = inside;
    mist *= mix(1.0, smoothstep(9.0, 17.0, distance(uEye, vWorld)), inside);
    // Seen straight from the front, the picture is what the page is about, so the calm behind the words stays off it.
    whole = inside * smoothstep(0.97, 0.995, vSquare) * smoothstep(13.0, 9.0, distance(uEye, vWorld)) * (1.0 - uVeil);
  }
  gl_FragColor = air(c, mist, vWorld);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, c, whole);
}`;

const KIN_VERTEX = /* glsl */ `${COMMON}
attribute vec4 leaf, own;
attribute vec3 side;
varying vec4 vLeaf, vState;
varying vec3 vWorld, vNormalW, vAlongW;
varying float vMist;
void main() {
  vec3 root = modelMatrix[3].xyz;
  vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 push = wind(mix(root, w, 0.7), own.x, own.y);
  w += push;
  vLeaf = leaf;
  vState = vec4(0.0, own.z, step(0.5, own.w), 0.85);
  vWorld = w;
  vNormalW = mat3(modelMatrix) * normal + push * 0.5;
  vAlongW = mat3(modelMatrix) * side;
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const KIN_FRAGMENT = /* glsl */ `${COMMON}${LIGHT}${VEINS}${PAINT}
void main() {
  vec3 n;
  vec3 c = leafColour(normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0), gl_FrontFacing, 1.0, n);
  gl_FragColor = air(c, vMist, vWorld);
}`;

type Four = readonly [number, number, number, number];
/** Collects corners that carry numbers of their own. */
function createSheet() {
  const lists = { position: [] as number[], normal: [] as number[], leaf: [] as number[], own: [] as number[], side: [] as number[] };
  const index: number[] = [];
  return {
    corner(position: readonly number[], normal: readonly number[], leaf: Four, own: Four, side: readonly number[] = [1, 0, 0]) {
      lists.position.push(...position);
      lists.normal.push(...normal);
      lists.leaf.push(...leaf);
      lists.own.push(...own);
      lists.side.push(...side);
      return lists.position.length / 3 - 1;
    },
    /** `over` turns it round, for a leaf that grows the other way. */
    face(a: number, b: number, c: number, d: number, over: boolean) {
      if (over) index.push(a, c, b, a, d, c);
      else index.push(a, b, c, a, c, d);
    },
    build(reach: number) {
      const geometry = new BufferGeometry();
      for (const [name, list] of Object.entries(lists)) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), list.length / (lists.position.length / 3)));
      geometry.setIndex(index);
      geometry.boundingSphere = new Sphere(new Vector3(), reach);
      return geometry;
    },
  };
}

interface Strip {
  /** Columns of the grid it reaches from and to, and how far in from the margin it's torn on each of those sides (1: not at all). */
  from: number;
  to: number;
  cutFrom: number;
  cutTo: number;
  /** How far it hangs back from the blade, how far it sags, and its own beat in the wind. */
  back: number;
  sag: number;
  beat: number;
}
/** Tears one half of a leaf into strips. `deepest` says how close to the midrib a tear may come at a column. */
function tear(random: Random, columns: number, count: number, deepest: (column: number) => number, rows: readonly number[], swing: number): Strip[] {
  const cuts: { at: number; to: number }[] = [];
  for (let i = 0; i < count; i++) {
    const at = Math.round(columns * clamp((i + 0.5 + random.between(-0.42, 0.42)) / count, 0.07, 0.94));
    if (cuts.length && at - cuts[cuts.length - 1].at < 2) continue;
    const limit = deepest(at);
    // Most tears are short, and a few run nearly to the midrib.
    const want = mix(1, limit, random() < 0.45 ? random.between(0.85, 1) : random.between(0.3, 0.7));
    const to = rows.find((r) => r >= want) ?? 1;
    if (to < 0.97) cuts.push({ at, to });
  }
  const ends = [{ at: 0, to: 1 }, ...cuts, { at: columns, to: 1 }];
  return ends.slice(1).map((end, i) => ({
    from: ends[i].at,
    to: end.at,
    cutFrom: ends[i].to,
    cutTo: end.to,
    back: (i % 2 ? random.between(-1.1, -0.45) : random.between(-0.35, 0.35)) * swing,
    sag: random.between(0.05, 0.55) * swing,
    beat: random() * 3,
  }));
}

const ROWS = (count: number) => Array.from({ length: count + 1 }, (_, i) => Math.pow(i / count, 0.92));
/** Columns stand closer together at both ends, where the outline turns. */
const COLUMNS = (count: number) => Array.from({ length: count + 1 }, (_, i) => mix(i / count, 0.5 - 0.5 * Math.cos((Math.PI * i) / count), 0.5) * 0.998 + 0.001);

/** A drop's place on the blade: its strip, its size, and how far it runs. */
interface Drop {
  leaf: Four;
  own: Four;
  size: number;
  run: number;
}

function createBlade(o: Outline, random: Random, rich: boolean) {
  const sheet = createSheet();
  const over = o.way < 0;
  // Enough columns for the relief of the side veins, where that can be drawn.
  const q = COLUMNS(rich ? 190 : 64);
  const drops: Drop[] = [];
  // The drops have dice of their own, so that the same leaf has the same tears with and without them.
  const chance = createRandom(Math.round(o.high * 1000) + o.way);
  for (const half of [1, -1]) {
    const rows = ROWS(rich ? (half > 0 ? 24 : 28) : half > 0 ? 16 : 20);
    const deepest = (c: number) => {
      // Walk in from the margin until the still part of the leaf comes near.
      let t = 1;
      while (t > 0.16 && beyond(o, veinAt(o.half, q[c], t), widthAt(o.half, q[c]) * t * half) > 0.13) t -= 0.02;
      return t;
    };
    const strips = tear(random, q.length - 1, half > 0 ? 7 : 8, deepest, rows, 1);
    // Corners up to a tear belong to both strips beside it.
    const shared = new Map<string, number>();
    const scallop = random() * 9;
    const notch = rich ? 64 / 190 : 1;
    for (const strip of strips) {
      const many = rich ? Math.round((strip.to - strip.from) / 5) : 0;
      for (let i = 0; i < many; i++) {
        const c = Math.round(mix(strip.from + 2, strip.to - 2, chance()));
        const wide = widthAt(o.half, q[c]);
        const clear = (t: number) => beyond(o, veinAt(o.half, q[c], Math.abs(t)), wide * t);
        const t = half * chance.between(0.12, 0.96);
        // It came from higher up, but never over the picture.
        let run = 0;
        while (run < 0.26 && clear(t + run + 0.03) > 0.09 && Math.sign(t + run + 0.03) === half && Math.abs(t + run + 0.03) < 0.97) run += 0.03;
        if (strip.to - strip.from < 5 || clear(t) < 0.09) continue;
        const along = (c - strip.from) / (strip.to - strip.from);
        drops.push({ leaf: [t, wide, q[c], mix(strip.cutFrom, strip.cutTo, along)], own: [strip.back, strip.sag, strip.beat, 0], size: chance.between(0.011, 0.03) * (chance() < 0.25 ? 1.35 : 1), run: chance() < 0.45 ? run : 0 });
      }
      const grid: number[][] = [];
      for (let c = strip.from; c <= strip.to; c++) {
        const along = (c - strip.from) / (strip.to - strip.from);
        const hinge = mix(strip.cutFrom, strip.cutTo, along);
        const line: number[] = [];
        rows.forEach((t, r) => {
          const left = c === strip.from && t > strip.cutFrom;
          const right = c === strip.to && t > strip.cutTo;
          const key = `${c},${r}`;
          const old = left || right ? undefined : shared.get(key);
          if (old !== undefined) return line.push(old);
          // The margin is never quite even, and the edges of a tear shrink away from each other.
          const width = widthAt(o.half, q[c]) * (1 + 0.012 * Math.sin(c * notch * 1.7 + scallop) + 0.008 * Math.sin(c * notch * 4.1 + scallop) + (rich ? 0.006 * Math.sin(c * 2.3 + scallop) * Math.sin(c * 0.71) : 0));
          const gap = left ? (t - strip.cutFrom) * 0.055 : right ? -(t - strip.cutTo) * 0.075 : 0;
          const corner = sheet.corner(
            [veinAt(o.half, q[c], t), gap, 0],
            [0, 0, 1],
            [t * half, width, q[c], hinge],
            [strip.back, strip.sag, strip.beat, (left && strip.cutFrom < 1) || (right && strip.cutTo < 1) ? 1 : 0],
          );
          if (!left && !right) shared.set(key, corner);
          line.push(corner);
        });
        grid.push(line);
      }
      for (let c = 1; c < grid.length; c++) for (let r = 1; r < rows.length; r++) sheet.face(grid[c - 1][r - 1], grid[c][r - 1], grid[c][r], grid[c - 1][r], over !== half > 0);
    }
  }
  // The stalk and the midrib are one tube. Under the picture the midrib stands out at the back alone.
  const sides = rich ? 18 : 6;
  const tube = (x: number, thick: number, behind: number, groove: number) =>
    Array.from({ length: sides + 1 }, (_, s) => {
      const a = (s / sides) * Math.PI * 2;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      // Rain runs down the stalk in a groove along the front.
      const deep = d > 0 ? groove * Math.exp(-((c / 0.42) ** 2)) : 0;
      const n = new Vector3(0, c - 2.4 * deep * c, d).normalize();
      return sheet.corner([x, c * thick, d * thick * 0.8 * (1 - deep) - behind], [0, n.y, n.z], [0, 0.3, (x - BASE) / LONG, -1], [(s / sides) * 2 - 1, 0, 0, 0]);
    });
  let last: number[] | null = null;
  const [before, after] = rich ? [34, 70] : [18, 26];
  const stations = [...Array.from({ length: before }, (_, i) => BASE - STALK * (1 - i / before)), ...Array.from({ length: after + 1 }, (_, i) => BASE + (i / after) * LONG * 0.985)];
  for (const x of stations) {
    const u = (x - BASE) / LONG;
    const thick = u < 0 ? mix(0.066, 0.13, Math.pow(-(x - BASE) / STALK, 1.8)) : mix(0.066, 0.006, Math.pow(u, 0.75));
    const free = smooth(0, 0.14, Math.abs(flat(o, x, 0)[0]) - o.wide);
    const ring = tube(x, thick, u < 0 ? thick * 0.35 : mix(thick * 0.8 + (rich ? 0.018 : 0.01), thick * (rich ? 0.1 : 0.35), free), rich ? 0.62 * (u < 0 ? 1 : free) : 0);
    if (last) for (let s = 0; s < sides; s++) sheet.face(last[s], last[s + 1], ring[s + 1], ring[s], !over);
    last = ring;
  }
  return { geometry: sheet.build(5.2), drops };
}

/** The drops of one leaf: a dome for each, on its own place. */
function createDrops(drops: readonly Drop[]) {
  const geometry = new InstancedBufferGeometry();
  const [rings, sides] = [5, 12];
  const at: number[] = [0, 0, 1];
  const index: number[] = [];
  for (let r = 1; r <= rings; r++)
    for (let s = 0; s < sides; s++) {
      const [up, round] = [((r / rings) * Math.PI) / 2, (s / sides) * Math.PI * 2];
      at.push(Math.sin(up) * Math.cos(round), Math.sin(up) * Math.sin(round), Math.cos(up));
      const [a, b] = [1 + (r - 1) * sides + s, 1 + (r - 1) * sides + ((s + 1) % sides)];
      if (r === 1) index.push(0, a, b);
      else index.push(a - sides, a, b, a - sides, b, b - sides);
    }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('leaf', new InstancedBufferAttribute(new Float32Array(drops.flatMap((d) => d.leaf)), 4));
  geometry.setAttribute('own', new InstancedBufferAttribute(new Float32Array(drops.flatMap((d) => d.own)), 4));
  geometry.setAttribute('drop', new InstancedBufferAttribute(new Float32Array(drops.flatMap((d) => [d.size, d.run])), 2));
  geometry.setIndex(index);
  geometry.instanceCount = drops.length;
  geometry.boundingSphere = new Sphere(new Vector3(), 5.2);
  return geometry;
}

/** A curve through the air, from a to d. */
const bow = (p: readonly Vector3[], k: number, into: Vector3) => {
  const j = 1 - k;
  return into
    .set(0, 0, 0)
    .addScaledVector(p[0], j * j * j)
    .addScaledVector(p[1], 3 * j * j * k)
    .addScaledVector(p[2], 3 * j * k * k)
    .addScaledVector(p[3], k * k * k);
};

/** The plant that the leaf grows from: two older leaves behind it, the next one still rolled, and the sheaths that hold them together. */
function createKin(way: 1 | -1, random: Random, rich: boolean) {
  const sheet = createSheet();
  const over = way < 0;
  const at = (x: number, y: number, z: number) => new Vector3(way * x, y, z);

  const older = (spine: Vector3[], stalk: number, half: number, toward: Vector3, droop: number, age: number, withered = 0) => {
    const columns = rich ? 84 : 26;
    const rows = ROWS(rich ? 12 : 6);
    const q = COLUMNS(columns);
    const long = spine[0].distanceTo(spine[1]) * 0.5 + spine[1].distanceTo(spine[2]) * 0.5 + spine[2].distanceTo(spine[3]) * 0.5 + spine[0].distanceTo(spine[3]) * 0.5;
    const blade = long * (1 - stalk);
    const [p, along, across, face] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    const place = (k: number, v: number, into: Vector3) => {
      bow(spine, clamp(k + 0.01), along).sub(bow(spine, clamp(k - 0.01), p)).normalize();
      across.crossVectors(along, toward).normalize();
      face.crossVectors(across, along).normalize();
      bow(spine, clamp(k), into);
      // Raised beside the midrib like a shallow V, then falling away to the margins.
      return into.addScaledVector(across, v * 0.94).addScaledVector(face, Math.abs(v) * 0.18 - droop * v * v);
    };
    for (const half2 of [1, -1]) {
      const strips = tear(random, columns, 6, () => 0.2, rows, age);
      for (const strip of strips) {
        const grid: number[][] = [];
        for (let c = strip.from; c <= strip.to; c++) {
          const f = (c - strip.from) / (strip.to - strip.from);
          const hinge = mix(strip.cutFrom, strip.cutTo, f);
          const width = widthAt(half, q[c]);
          const put = (t: number, shift: number, into: Vector3) => {
            const gap = c === strip.from ? Math.max(0, t - strip.cutFrom) * 0.03 : c === strip.to ? -Math.max(0, t - strip.cutTo) * 0.045 : 0;
            const k = stalk + (1 - stalk) * ((veinAt(half, q[c], t) - BASE) / LONG + gap + shift);
            place(k, t * width * half2, into);
            const e = Math.max(0, t - hinge) * width;
            into.addScaledVector(face, strip.back * e * 0.7 + 0.03 * t * t * Math.sin(q[c] * 30 + t) + (rich ? 0.009 * Math.sin(q[c] * 180) * smooth(0, 0.3, t) + (withered ? 0.16 * t * t * Math.sin(q[c] * 21 + half2) : 0) : 0));
            into.y -= e * (0.25 + strip.sag);
            return into;
          };
          const [a, b, d] = [new Vector3(), new Vector3(), new Vector3()];
          grid.push(
            rows.map((t) => {
              put(t, 0, a);
              put(Math.min(t, 0.94) + 0.06, 0, b).sub(put(Math.min(t, 0.94), 0, d));
              const side = put(t, 0.02, d).sub(a).normalize().toArray();
              const normal = new Vector3(...side).cross(b).multiplyScalar(-half2 * way);
              if (normal.lengthSq() < 1e-10) normal.copy(face);
              normal.normalize();
              const torn = (c === strip.from && t > strip.cutFrom) || (c === strip.to && t > strip.cutTo);
              return sheet.corner(a.toArray(), normal.toArray(), [q[c] * blade + random() * 1e-4, t * half2 || half2 * 1e-3, width, torn ? 1 : 0], [0.25 * q[c] + 0.3 * t, strip.beat + q[c] * 0.4, withered ? -1 : 0.12, 0], side);
            }),
          );
        }
        for (let c = 1; c < grid.length; c++) for (let r = 1; r < rows.length; r++) sheet.face(grid[c - 1][r - 1], grid[c][r - 1], grid[c][r], grid[c - 1][r], over !== half2 > 0);
      }
    }
  };
  /** A round stem. `m` is what its paint goes by: far below 0 is old and brown. */
  const stem = (spine: Vector3[], few: number, facets: number, thick: (k: number) => number, paint: (k: number) => number, flex: number, young: number, kind: number) => {
    const [steps, sides] = rich ? [few * 2, facets * 3] : [few, facets];
    const [a, b, along, u, v] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    let last: number[] | null = null;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      along.copy(bow(spine, clamp(k + 0.01), a)).sub(bow(spine, clamp(k - 0.01), b)).normalize();
      u.crossVectors(along, v.set(0, 0, 1)).normalize();
      v.crossVectors(u, along).normalize();
      bow(spine, k, a);
      const r = thick(k);
      const ring = Array.from({ length: sides + 1 }, (_, s) => {
        const w = (s / sides) * Math.PI * 2;
        const n = [0, 1, 2].map((d) => u.getComponent(d) * Math.cos(w) + v.getComponent(d) * Math.sin(w));
        return sheet.corner([a.x + n[0] * r, a.y + n[1] * r, a.z + n[2] * r], n, [paint(k), (s / sides) * 2 - 1, 9, 0], [flex * k, 0.3, young, kind], along.toArray());
      });
      if (last) for (let s = 0; s < sides; s++) sheet.face(last[s], last[s + 1], ring[s + 1], ring[s], true);
      last = ring;
    }
  };

  // One that stands up behind and arches over, and an old one that hangs below.
  const high = [at(3.95, -2.7, -2.05), at(4.5, 0.3, -2.5), at(3.9, 2.9, -2.6), at(1.5, 2.5, -1.9)];
  older(high, 0.3, 0.5, at(0.2, 1, 0.9), 0.55, 0.9);
  stem(high, 14, 5, (k) => mix(0.09, 0.008, Math.pow(k, 0.6)), (k) => k * 3 - 2, 0, 0, 1);
  const low = [at(3.95, -2.7, -1.9), at(4.0, -1.0, -1.7), at(3.0, -0.9, -1.5), at(1.5, -2.9, -1.3)];
  older(low, 0.3, 0.42, at(0.3, 0.8, 0.9), 0.7, 1.3);
  stem(low, 14, 5, (k) => mix(0.085, 0.008, Math.pow(k, 0.6)), (k) => k * 3 - 2, 0, 0, 1);
  // The next leaf, still a tight spike.
  stem([at(4.0, -2.7, -2.1), at(4.3, -1, -2.3), at(4.7, 0.6, -2.4), at(4.75, 1.9, -2.4)], 12, 6, (k) => 0.07 * Math.pow(1 - Math.pow(k, 2.6), 0.7) + 0.02 * (1 - k), (k) => k * 2.4 + 0.5, 0.25, 1, 1);
  // The sheaths, wrapped round one another.
  stem([at(3.92, -4.0, -2.0), at(3.9, -3.5, -2.0), at(3.93, -2.9, -1.98), at(3.95, -2.2, -1.95)], 6, 9, (k) => mix(0.24, 0.13, k), (k) => mix(-3.6, -2.4, k), 0, 0, 1);
  if (rich) {
    // A dead leaf that never fell, folded down along the stem, and the dry ends of older sheaths.
    const dead = [at(3.9, -2.5, -2.15), at(4.9, -1.7, -2.3), at(5.0, -3.4, -2.2), at(4.6, -5.4, -2.3)];
    older(dead, 0.2, 0.3, at(0.5, 0.3, 0.9), 2.2, 2, 1);
    stem(dead, 8, 4, (k) => mix(0.05, 0.008, k), () => -4, 0, 0, 1);
    for (const [x, z, high] of [[3.78, -1.86, -2.45], [4.06, -1.9, -2.7], [3.94, -2.14, -2.2]] as const)
      stem([at(x, -4, z), at(x, -3.5, z), at(x + (x - 3.93) * 0.3, mix(-3.2, high, 0.5), z), at(x + (x - 3.93) * 1.3, high, z + 0.02)], 6, 4, (k) => 0.13 * (1 - k ** 3) + 0.004, (k) => -3.1 - k, 0, 0, 1);
  }
  return sheet.build(6.5);
}

const definesFor = (air: Air): Record<string, number> => (air.quality === 'rich' ? { RICH: 1 } : {});

/** One material for the plants behind, however many leaves there are. */
const shared = new WeakMap<Air, { material: ShaderMaterial; users: number }>();
function kinMaterial(air: Air) {
  let one = shared.get(air);
  if (!one) shared.set(air, (one = { users: 0, material: new ShaderMaterial({ uniforms: air.uniforms, defines: definesFor(air), side: DoubleSide, vertexShader: KIN_VERTEX, fragmentShader: KIN_FRAGMENT }) }));
  one.users++;
  return one;
}

export interface Leaf extends Part {
  /** 0 is rolled up tight, 1 is open. */
  open(amount: number): void;
  print(texture: Texture | null): void;
  /** How far the picture has come up out of the leaf, 0 to 1. */
  picture(shown: number): void;
  shake(): void;
}

/** The origin is the middle of the picture, which faces +z. `way` is the side the stalk comes from: 1 is the right. */
export function createLeaf(air: Air, { aspect, way, seed }: { aspect: number; way: 1 | -1; seed: number }): Leaf {
  const random = createRandom(seed);
  const o = outlineOf(aspect, way);
  const own = {
    uOpen: { value: 0 },
    uSettle: { value: 0 },
    uDrag: { value: 0 },
    uWay: { value: way },
    uBox: { value: new Vector2(o.wide, o.high) },
    uFlat: { value: new Vector4(...o.along, ...o.across) },
    uMiddle: { value: new Vector3() },
    uAlong: { value: new Vector3() },
    uAcross: { value: new Vector3() },
    uStalk: { value: [0, 1, 2, 3].map(() => new Vector3()) },
    uShiver: { value: new Vector2() },
    uLate: { value: 0 },
    uPrint: { value: null as Texture | null },
    uShown: { value: 0 },
  };
  const rich = air.quality === 'rich';
  const uniforms = { ...air.uniforms, ...own };
  const material = new ShaderMaterial({ uniforms, defines: definesFor(air), side: DoubleSide, vertexShader: BLADE_VERTEX, fragmentShader: BLADE_FRAGMENT });
  const { geometry, drops } = createBlade(o, random, rich);
  const blade = new Mesh(geometry, material);
  const kin = kinMaterial(air);
  const plant = new Mesh(createKin(way, random, rich), kin.material);
  const group = new Group();
  group.add(blade, plant);
  const water = drops.length ? new Mesh(createDrops(drops), new ShaderMaterial({ uniforms, defines: definesFor(air), vertexShader: DROP_VERTEX, fragmentShader: DROP_FRAGMENT })) : null;
  if (water) group.add(water);

  let going = 0;
  const open = (amount: number) => {
    const k = clamp(amount);
    going = k;
    const now = stance(o, k);
    own.uOpen.value = k;
    own.uSettle.value = settle(k);
    own.uDrag.value = now.drag;
    own.uMiddle.value.set(...now.middle);
    own.uAlong.value.set(now.along[0], now.along[1], 0);
    own.uAcross.value.set(now.across[0], now.across[1], 0);
    stalkOf(o, k).forEach((corner, i) => own.uStalk.value[i].set(...corner));
  };
  open(0);

  let shown = 0;
  /** Seconds since somebody shook it. */
  let since = Infinity;
  /** How far the edges think it has opened, and how fast that changes. */
  let heard = 0;
  let speed = 0;
  const ink = () => void (own.uShown.value = own.uPrint.value ? shown : 0);
  return {
    group,
    open,
    print(texture) {
      own.uPrint.value = texture;
      ink();
    },
    picture(k) {
      shown = clamp(k);
      ink();
    },
    shake() {
      since = 0;
    },
    step({ dt }: Frame) {
      if (!dt || heard !== going || speed) {
        if (dt) {
          // A loose spring: it comes after, goes a little too far, and comes to rest.
          const steps = Math.ceil(Math.min(dt, 0.1) / 0.02);
          const h = Math.min(dt, 0.1) / steps;
          for (let i = 0; i < steps; i++) {
            speed += (34 * (going - heard) - 4.6 * speed) * h;
            heard += speed * h;
          }
        }
        if (!dt || (Math.abs(going - heard) < 1e-4 && Math.abs(speed) < 1e-3)) [heard, speed] = [going, 0];
        own.uLate.value = clamp(going - heard, -0.12, 0.2);
      }
      if (since > 6) return;
      since += dt;
      own.uShiver.value.set(since * 23, since > 6 ? 0 : 0.16 * Math.min(1, since * 7) * Math.exp(-since * 1.9));
    },
    dispose() {
      water?.geometry.dispose();
      water?.material.dispose();
      blade.geometry.dispose();
      plant.geometry.dispose();
      material.dispose();
      if (--kin.users) return;
      kin.material.dispose();
      shared.delete(air);
    },
  };
}
