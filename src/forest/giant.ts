import { BufferAttribute, Color, DoubleSide, Group, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';
import { type Air, clamp, COMMON, createMould, createRandom, type Frame, LIGHT, mix, type Part, type Random, smooth } from './kit';
import { createAnts, growCushion, growFern, growMushroom, growSeedling, growShelf, hangMoss, leaveSplinters, seatBeetle, weepResin } from './log-life';
import { hills } from './patch';

/** The middle of the tree, and the bark round it, in metres. */
const PITH = 0.055;
const BARK = 0.22;
/** A year that has only just begun still gets a sliver you can see. */
const SLIVER = 0.045;
/** How quickly the light follows, per second. */
const STIFF = 2.8;
/** Which way the labels for the years go: up and to the left. */
const LABELS = (140 / 180) * Math.PI;

export interface Ring {
  year: number;
  /** Where it begins and ends, in metres from the pith. */
  inner: number;
  outer: number;
  /** How much of the year has grown: 1 once its winter has drawn the dark line. */
  done: number;
}

/** One ring for each calendar year between two dates, as thick as the part of the year that's in between, give or take a good or a bad summer. */
export function createRings({ from, to }: { from: number; to: number }, pith: number, wood: number) {
  const years: { year: number; start: number; end: number; grown: number }[] = [];
  for (let year = Math.floor(from + 1e-6); year < to - 1e-6; year++) {
    const [start, end] = [Math.max(from, year), Math.min(to, year + 1)];
    years.push({ year, start, end, grown: (end - start) * createRandom(year * 7 + 3).between(0.84, 1.18) });
  }
  // What's left after the slivers is shared out between the rest.
  const room = wood - pith;
  const all = years.reduce((sum, y) => sum + y.grown, 0);
  const thin = years.filter((y) => (y.grown / all) * room < SLIVER);
  const rest = years.filter((y) => !thin.includes(y)).reduce((sum, y) => sum + y.grown, 0);
  let at = pith;
  const rings = years.map(({ year, start, end, grown }, i): Ring & { start: number; end: number } => {
    const inner = at;
    at += thin.includes(years[i]) && rest ? SLIVER : (grown / (rest || all)) * (room - (rest ? thin.length * SLIVER : 0));
    return { year, inner, outer: i === years.length - 1 ? wood : at, done: end - year, start, end };
  });
  return {
    rings: rings as readonly Ring[],
    /** How far from the pith the tree had grown by then. */
    radiusAt(year: number) {
      if (year <= from) return pith;
      for (const r of rings) if (year <= r.end) return mix(r.inner, r.outer, clamp((year - r.start) / (r.end - r.start)));
      return wood;
    },
  };
}

/**
 * Trees are never round. Times round, how far, where, and how it drifts from ring to ring.
 * The first one puts the pith off centre, since a tree on a slope grows more on one side.
 */
const WAVES = [
  [1, 0.095, 2.3, 0.25],
  [2, 0.04, 0.5, 0.9],
  [3, 0.019, 3.5, -1.3],
  [5, 0.012, 0.6, 1.9],
  [8, 0.008, 0.4, 3.1],
] as const;
/** Where the trunk folds in on itself: the way, how wide and how deep. */
const FOLDS = [
  [-0.62, 0.2, 0.1],
  [3.75, 0.2, 0.05],
] as const;

/** How much further out than a circle the wood is, where `f` is 0 at the pith and 1 under the bark. */
export function bulge(angle: number, f: number) {
  let k = 0;
  for (const [times, far, where, drift] of WAVES) k += far * Math.pow(f, 0.2 + times * 0.1) * Math.cos(times * angle - where - drift * (1 - f));
  for (const [where, wide, deep] of FOLDS) {
    const off = Math.atan2(Math.sin(angle - where), Math.cos(angle - where)) / wide;
    k -= deep * f * f * f * Math.exp(-off * off);
  }
  return 1 + k;
}

/** Drying cracks: which way (in turns), where they gape, where they close (0 at the pith, 1 at the bark) and half their width in metres. */
const CRACKS = [
  [0.135, 1.02, 0.47, 0.03],
  [-0.3, 1.02, 0.66, 0.02],
  [0.46, 0, 0.3, 0.013],
  [-0.07, 0, 0.44, 0.017],
  [-0.21, 0, 0.21, 0.01],
  [0.27, 0, 0.17, 0.009],
] as const;

const float = (n: number) => n.toFixed(4);

function createWood(air: Air, wood: number, rings: readonly Ring[], uniforms: Record<string, { value: unknown }>, jobs: number) {
  return new ShaderMaterial({
    uniforms: { ...air.uniforms, ...uniforms },
    vertexShader: /* glsl */ `${COMMON}
attribute vec4 a;
varying vec3 vAt, vWorld, vNormalW, vRight, vUp;
varying float vMist, vLee;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vAt = a.xyz;
  vWorld = w.xyz;
  vNormalW = mat3(modelMatrix) * normal;
  vRight = normalize(modelMatrix[0].xyz);
  vUp = normalize(modelMatrix[1].xyz);
  // How far this side of the rim stands between the wood and the light.
  vLee = a.w * dot(normalize(vRight * a.x + vUp * a.y + 1e-5), uSun);
  vMist = mistFor(modelMatrix[3].xyz, w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
${air.quality === 'rich' ? '#define RICH' : ''}
#define RINGS ${rings.length}
#define JOBS ${jobs}
uniform float uRings[RINGS + 1];
uniform float uLast, uRest;
/** Where a job's light begins, how far it has come, how strong it is and how bright its front is. */
uniform vec4 uJobs[JOBS];
varying vec3 vAt, vWorld, vNormalW, vRight, vUp;
varying float vMist, vLee;

/** Noise that meets itself again after n steps across, for going round the trunk. */
float around(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float l = mod(i.x, n), r = mod(i.x + 1.0, n);
  return mix(mix(hash(vec2(l, i.y)), hash(vec2(r, i.y)), f.x), mix(hash(vec2(l, i.y + 1.0)), hash(vec2(r, i.y + 1.0)), f.x), f.y);
}
/** How far inside a crack: x is the dark of it, y its lit lip. */
vec2 crack(float turn, float far, float g, float px, vec4 c) {
  float along = clamp((g - c.y) / (c.z - c.y), 0.0, 1.0);
  float off = (fract(turn - c.x + 0.5) - 0.5) * 6.2832 * far;
  off += (sin(far * 8.0 + c.x * 50.0) * 0.016 + sin(far * 21.0 + c.x * 90.0) * 0.007 + sin(far * 57.0) * 0.003) * smoothstep(0.0, 0.3, far);
  float wide = c.w * sqrt(1.0 - along) * (0.72 + 0.28 * sin(far * 31.0 + c.x * 70.0));
  float inside = smoothstep(px, -px, abs(off) - wide) * step(along, 0.999);
  float lip = smoothstep(0.012 + px, 0.0, abs(off + wide + 0.006)) * (1.0 - along) * (1.0 - inside);
  return vec2(inside, lip);
}

void main() {
  float turn = atan(vAt.y, vAt.x) / 6.2832;
  float far = length(vAt.xy);
  float f = vAt.z;
  // Metres in one pixel, so that nothing finer than that is ever drawn.
  float px = max(length(dFdx(vAt.xy)), length(dFdy(vAt.xy)));

  // Rays run straight out from the pith, and split in two as they go.
  float level = log2(max(far, 0.04) * 150.0);
  float k = exp2(floor(level));
  float ray = mix(around(vec2(turn * k, far * 2.3 + k), k), around(vec2(turn * k * 2.0, far * 2.3 + k * 2.0), k * 2.0), smoothstep(0.2, 0.8, fract(level)));
  float flame = around(vec2(turn * 18.0, far * 1.5), 18.0);

  // The rings, which waver a little more than the trunk itself.
  float g = f + ((around(vec2(turn * 34.0, f * 4.0), 34.0) - 0.5) * 0.022 + (around(vec2(turn * 128.0, f * 9.0), 128.0) - 0.5) * 0.006) * smoothstep(0.0, 0.2, f) * smoothstep(1.02, 0.94, f);
  float inner = uRings[0], outer = uRings[1], line = 0.0, last = 0.0, year = 0.0;
  float swell = 0.5 + 0.3 * sin(turn * 31.416 + 1.0) + 0.2 * sin(turn * 69.115);
  for (int i = 1; i <= RINGS; i++) {
    float d = (uRings[i] - g) * ${float(wood)};
    float wide = mix(0.035, 0.085, fract(swell + float(i) * 0.37));
    // It darkens slowly on the way to winter, and spring begins all at once.
    float l = d > 0.0 ? pow(1.0 - clamp(d / wide, 0.0, 1.0), 2.2) : 1.0 - smoothstep(0.0, px * 1.5 + 0.005, -d);
    if (i == RINGS) l *= step(0.999, uLast);
    line = max(line, l);
    if (i < RINGS && d < 0.0) { inner = uRings[i]; outer = uRings[i + 1]; year = float(i); last = i + 1 == RINGS ? 1.0 : 0.0; }
  }
  float t = clamp((g - inner) / (outer - inner), 0.0, 1.0) * mix(1.0, uLast, last);

  // Dark red heart, pale sapwood. The border between them follows no ring.
  float border = 0.66 + (around(vec2(turn * 6.0, 5.3), 6.0) - 0.5) * 0.3 + (around(vec2(turn * 26.0, f * 5.0), 26.0) - 0.5) * 0.1 + (ray - 0.5) * 0.07;
  float heart = 1.0 - smoothstep(border - 0.09, border + 0.05, g);
  // No two summers are the same colour.
  float summer = fract(year * 0.37 + 0.2);
  vec3 early = mix(vec3(0.95, 0.74, 0.52), mix(vec3(0.84, 0.50, 0.32), vec3(0.80, 0.53, 0.33), summer), heart);
  vec3 late = mix(vec3(0.66, 0.38, 0.21), vec3(0.45, 0.18, 0.12), heart);
  vec3 dark = mix(vec3(0.30, 0.14, 0.08), vec3(0.17, 0.06, 0.045), heart);
  vec3 base = mix(early, late, 0.1 * t + 0.9 * smoothstep(0.35 - 0.2 * summer, 1.0, t + (flame - 0.5) * 0.25));
  base = mix(base, vec3(0.60, 0.25, 0.17), heart * smoothstep(0.52, 0.85, flame) * 0.45);
  base = mix(base, vec3(0.93, 0.68, 0.36), (1.0 - heart) * smoothstep(0.5, 0.9, flame) * 0.35);

  #ifdef RICH
  // Within a year, dozens of fine lines, one for every wet spell. They're pale and close, so the dark line of a winter is never mistaken for one of them.
  float spell = g * 66.0 + 1.5 * around(vec2(turn * 40.0, g * 22.0), 40.0) + 5.0 * around(vec2(turn * 9.0, g * 4.0), 9.0);
  float fine = pow(fract(spell), 2.2) * smoothstep(1.0, 0.9, fract(spell)), kept = hash(vec2(floor(spell), 3.0));
  fine *= (0.25 + 0.75 * kept) * smoothstep(0.016, 0.006, px) * (1.0 - line);
  float finer = smoothstep(0.35, 0.5, abs(fract(spell * 4.0) - 0.5)) * smoothstep(0.004, 0.0016, px) * (1.0 - line);
  base *= mix(vec3(1.0), vec3(0.70, 0.60, 0.53), fine * 0.8 + finer * 0.25);
  // Short splits from drying, each along a ray, widest in the middle.
  float lots = exp2(floor(level) - 1.0);
  vec2 dry = vec2(turn * lots, far * 2.6 + hash(vec2(mod(floor(turn * lots), lots), lots + 2.0)) * 9.0);
  float some = hash(vec2(mod(floor(dry.x), lots), floor(dry.y) + 0.3)), reach = smoothstep(0.02, 0.5, fract(dry.y)) * smoothstep(0.98, 0.5, fract(dry.y));
  float gape = abs(fract(dry.x) - 0.3 - 0.4 * fract(some * 9.1) + 0.05 * (noise(vec2(far * 24.0, some * 30.0)) - 0.5)) * 6.2832 * far / lots;
  float hairline = smoothstep(px * 0.9, 0.0, gape - 0.016 * reach * (some - 0.74)) * step(0.8, some) * smoothstep(0.02, 0.2, reach) * smoothstep(0.1, 0.25, far);
  // The saw came through in wide arcs, and left a step where it was turned.
  float arc = length(vAt.xy - vec2(-3.9, 3.4)), bite = noise(vec2(arc * 31.0, 2.0)) - 0.5, turned = noise(vec2(arc * 7.0, 9.0));
  bite *= smoothstep(0.014, 0.006, px) * (0.35 + 0.65 * smoothstep(0.35, 0.7, noise(vAt.xy * 1.3 + 3.0)));
  base *= 1.0 + bite * 0.17 + (smoothstep(0.48, 0.5, turned) - smoothstep(0.5, 0.56, turned)) * 0.07;
  #endif

  // The year that has only begun is fresh and pale.
  float fresh = last * step(uLast, 0.999);
  base = mix(base, vec3(1.0, 0.86, 0.60), fresh * 0.7);

  // Brush and saw.
  vec2 q = mat2(0.94, 0.34, -0.34, 0.94) * vAt.xy;
  float cut = q.y + 0.045 * q.x * q.x;
  float stroke = noise(vec2(q.x * 1.1, cut * 17.0));
  float scratch = noise(vec2(q.x * 1.9 + 4.0, cut * 62.0)) * smoothstep(0.012, 0.005, px);
  float blot = noise(vAt.xy * 1.6 + 7.0);
  base *= 0.84 + 0.16 * stroke + 0.16 * scratch + 0.16 * (blot - 0.3);
  base = mix(base, base * vec3(0.86, 0.84, 1.05), smoothstep(0.5, 0.8, noise(vAt.xy * 2.7 + 31.0)) * 0.6);
  base *= 1.0 + (ray - 0.5) * 0.20;

  // Fine dashes along the rays, pale and dark, each in a little field of its own.
  float many = exp2(floor(level) + 1.0);
  vec2 field = vec2(turn * many, far * 5.5 + hash(vec2(mod(floor(turn * many), many), many)) * 7.0);
  float pick = hash(vec2(mod(floor(field.x), many), floor(field.y) + 0.7));
  float dash = abs(fract(field.x) - 0.3 - 0.4 * fract(pick * 7.3)) * 6.2832 * far / many;
  dash = smoothstep(0.0035 + px * 0.6, 0.0035 - px * 0.6, dash) * smoothstep(0.0, 0.3, fract(field.y)) * smoothstep(1.0, 0.5, fract(field.y)) * smoothstep(0.08, 0.2, far);
  base = mix(base, pick > 0.55 ? early * 1.18 : late * 0.75, dash * smoothstep(0.12, 0.4, abs(pick - 0.55)) * 0.55 * (1.0 - line));

  // Pores, most of them in spring wood.
  vec2 cell = vAt.xy / 0.03;
  vec2 id = floor(cell);
  float h = hash(id + 3.1);
  vec2 spot = (fract(cell) - 0.5 - (vec2(hash(id), hash(id + 9.7)) - 0.5) * 0.78) * 0.03;
  vec2 away = vAt.xy / max(far, 0.01);
  spot = vec2(dot(spot, away) * 0.55, dot(spot, vec2(-away.y, away.x)));
  float big = 0.0018 + 0.0038 * fract(h * 31.0);
  float pore = smoothstep(big + px * 0.5, big - px * 0.5, length(spot)) * step(0.52 + 0.4 * t, h) * smoothstep(0.006, 0.003, px);
  base = mix(base, dark, pore * 0.5);

  base = mix(base, dark, line * (0.72 + 0.28 * swell));
  float pith = smoothstep(${float(PITH)}, ${float(PITH * 0.6)}, far + (flame - 0.5) * 0.03);
  base = mix(base, vec3(0.30, 0.15, 0.09), pith * 0.9);
  base = mix(base, vec3(0.62, 0.40, 0.24), smoothstep(${float(PITH * 0.45)}, ${float(PITH * 0.25)}, far) * 0.8);

  // Damp and green where it lies on the ground, and under the moss at the top.
  #ifdef RICH
  base = mix(base, dark, hairline * (0.45 + 0.4 * smoothstep(0.85, 1.0, some)));
  #endif
  float low = smoothstep(-0.9, -2.1, vAt.y + (blot - 0.5) * 1.1 + (ray - 0.5) * 0.3);
  base = mix(base, base * vec3(0.55, 0.60, 0.46), low * 0.8);
  float green = smoothstep(0.52, 0.75, noise(vAt.xy * 5.0) * 0.5 + smoothstep(0.80, 1.0, f) * 0.45 * (0.35 + abs(away.y)));
  base = mix(base, vec3(0.42, 0.43, 0.20), green * 0.35);

  vec2 split = vec2(0.0);
  ${CRACKS.map((c) => `split = max(split, crack(turn, far, g, px, vec4(${c.map(float).join(', ')})));`).join('\n  ')}
  base = mix(base, vec3(0.95, 0.72, 0.46), split.y * 0.45);

  vec3 n = normalize(vNormalW);
  n = normalize(n + (vUp * 0.94 + vRight * 0.34) * ((stroke - 0.5) * 0.35 + (scratch - 0.5) * 0.25) + (vRight * -away.y + vUp * away.x) * (ray - 0.5) * 0.12);
  #ifdef RICH
  n = normalize(n + (vRight * -0.66 + vUp * 0.75) * bite * 0.5 + (vRight * away.x + vUp * away.y) * (fine - 0.25) * 0.14);
  #endif
  // The bark stands proud and keeps the light off the wood beside it.
  float shade = mix(1.0, 0.35, smoothstep(1.0 - 0.05 - 0.07 * max(0.0, vLee), 1.0, f));
  shade = mix(shade, 1.0, fresh * 0.6);
  vec3 plain = lit(base * vec3(1.24, 1.12, 1.12), base, n, shade, 0.0, vWorld);

  // The light that soaks outwards, further along some rays than others.
  float soak = (ray - 0.5) * 0.10 + (flame - 0.5) * 0.10;
  float pass = 0.86 + 0.28 * ray;
  #ifdef RICH
  // It runs in the wood itself: quickly along the pale fibres, slowly through the dense ones, and every line of growth holds some of it back.
  float fingers = around(vec2(turn * k * 3.0, far * 1.3 + 4.0), k * 3.0);
  soak += (fingers - 0.5) * 0.17;
  pass = clamp(0.62 + 0.85 * (ray - 0.5) + 0.75 * (fingers - 0.5) + 0.42 * (1.0 - t) - 0.5 * fine + 0.5 * dash * step(0.55, pick), 0.16, 1.7);
  #endif
  float warm = uRest * 0.62, glint = 0.0, front = 0.0;
  for (int i = 0; i < JOBS; i++) {
    vec4 j = uJobs[i];
    float s = g + soak * (0.25 + 0.75 * j.w);
    warm += j.z * smoothstep(j.x - 0.03, j.x + 0.03, g) * (1.0 - smoothstep(j.y - 0.05, j.y + 0.03, s));
    float a = (g - j.x) * 17.0, b = (g - j.y) * 17.0;
    glint += j.z * (exp(-a * a) + exp(-b * b));
    b = (s - j.y) * 9.0;
    front += j.w * exp(-b * b * (b > 0.0 ? 3.0 : 1.0));
  }
  warm *= 1.0 + 0.05 * sin(uTime * 0.7 - f * 5.0);
  vec3 amber = base * base * vec3(0.30, 0.22, 0.14) + base * vec3(0.42, 0.25, 0.11);
  plain += amber * warm * (0.62 + 0.38 * shade) * pass;
  #ifdef RICH
  // Where the vessels are open, it shines out of them, and it glows deep in the splits.
  plain += vec3(1.0, 0.56, 0.20) * warm * (pore * 0.16 + hairline * 0.13);
  #endif
  plain += vec3(1.0, 0.70, 0.34) * (front * 0.20 * (0.5 + ray) + line * (1.0 - line) * 4.0 * glint * 0.16);
  // Bright wood stays wood: it never burns out.
  plain = min(plain, 0.6 + (plain - 0.6) * 0.45);
  plain = mix(plain, vec3(0.055, 0.030, 0.022) * (1.0 + warm) + vec3(0.16, 0.055, 0.012) * warm * float(${air.quality === 'rich' ? 1 : 0}), split.x * 0.94);
  gl_FragColor = air(plain, vMist, vWorld);
}`,
  });
}

/** The bark and everything that grows on it, in one go. `skin` is -1 for bark, and for the rest how thin it is: 0 for a mushroom, 1 for a fern. */
function createHide(air: Air, uniforms: Record<string, { value: unknown }>) {
  return new ShaderMaterial({
    uniforms: { ...air.uniforms, ...uniforms },
    side: DoubleSide,
    vertexShader: /* glsl */ `${COMMON}
attribute vec4 a;
attribute vec3 color;
attribute float skin;
varying vec4 vA;
varying vec3 vColor, vLocal, vWorld, vNormalW;
varying float vSkin, vMist;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec3 push = skin > 0.0 ? wind(w.xyz, a.z, position.x * 0.4) * 0.35 : vec3(0.0);
  // The far end of the log is much deeper in the mist than the near one.
  vMist = mistFor(skin < 0.0 ? w.xyz : (modelMatrix * vec4(0.0, 0.0, position.z, 1.0)).xyz, w.xyz);
  w.xyz += push;
  vA = a;
  vColor = color;
  vSkin = skin;
  vLocal = position;
  vWorld = w.xyz;
  // The cut through the bark catches the light as one band, whatever lumps it has.
  float cut = step(skin, -0.5) * step(a.y, 0.01) * (1.0 - smoothstep(0.75, 1.0, a.z));
  vNormalW = mat3(modelMatrix) * mix(normal, vec3(0.0, 0.0, 1.0), cut * 0.7) + push * 0.6;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
${air.quality === 'rich' ? '#define RICH' : ''}
uniform float uRim;
varying vec4 vA;
varying vec3 vColor, vLocal, vWorld, vNormalW;
varying float vSkin, vMist;
float around(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float l = mod(i.x, n), r = mod(i.x + 1.0, n);
  return mix(mix(hash(vec2(l, i.y)), hash(vec2(r, i.y)), f.x), mix(hash(vec2(l, i.y + 1.0)), hash(vec2(r, i.y + 1.0)), f.x), f.y);
}
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 base = vColor, through = vColor * 1.5;
  float shade = vA.w, leafy = vSkin, warm = 0.0;
  float clear = 1.0 - smoothstep(0.01, 0.06, fwidth(vA.y));
  if (vSkin < -0.5) {
    leafy = 0.0;
    float s = vA.y, cut = (1.0 - smoothstep(0.86, 1.0, vA.z)) * step(s, 0.03);
    float grain = around(vec2(vA.x * 110.0, s * 1.6), 110.0);
    float fine = mix(0.5, around(vec2(vA.x * 420.0, s * 4.0 + vA.z * 2.0), 420.0), clear);
    // Long crumbs along the side.
    float crumb = mix(0.5, around(vec2(vA.x * 300.0, s * 7.0 + 3.0), 300.0) * 0.6 + noise3(vLocal.yzx * vec3(23.0, 11.0, 19.0) + vLocal.x * 7.0) * 0.4, clear);
    float plate = mix(0.5, around(vec2(vA.x * 64.0, s * 5.0), 64.0), clear);
    float deep = clamp(vA.w + (grain - 0.5) * 0.45 + (crumb - 0.5) * 0.35, 0.0, 1.0);
    // Long plates with dark splits between them, broken across here and there.
    base = mix(vec3(0.15, 0.10, 0.085), vec3(0.34, 0.25, 0.19), smoothstep(0.25, 0.38, deep));
    base = mix(base, vec3(0.49, 0.39, 0.30), smoothstep(0.52, 0.66, deep));
    base = mix(base, vec3(0.45, 0.28, 0.20), smoothstep(0.58, 0.7, grain) * 0.4);
    base *= 0.84 + 0.32 * fine;
    base *= 1.0 - 0.5 * smoothstep(0.07, 0.02, abs(plate - 0.5)) * clear * smoothstep(0.3, 0.7, deep);
    // The cut through the bark: red and damp inside, corky outside, with pale flames of bast.
    float bast = smoothstep(0.52, 0.66, around(vec2(vA.x * 230.0, 2.0 + vA.z * 0.8), 230.0)) * smoothstep(0.55, 0.15, vA.z);
    vec3 meat = mix(vec3(0.58, 0.27, 0.17), vec3(0.50, 0.32, 0.21), smoothstep(0.25, 0.50, vA.z + (grain - 0.5) * 0.35));
    float fibre = around(vec2(vA.x * 360.0, vA.z * 6.0 + 1.0), 360.0);
    meat = mix(meat, vec3(0.66, 0.47, 0.32), smoothstep(0.55, 0.72, fibre) * smoothstep(0.2, 0.5, vA.z) * 0.55);
    meat = mix(meat, vec3(0.30, 0.18, 0.12), smoothstep(0.38, 0.22, fibre) * 0.55);
    meat = mix(meat, vec3(0.78, 0.50, 0.32), bast * 0.6) * (0.82 + 0.36 * fine);
    // The splits come in from outside and close on the way.
    meat *= 1.0 - 0.8 * smoothstep(0.03, -0.05, vA.w + (crumb - 0.5) * 0.3 - (vA.z - 0.28) * 0.78);
    meat *= mix(0.4, 1.0, smoothstep(0.0, 0.09, vA.z));
    #ifdef RICH
    // Bark is laid down in thin sheets, one for every few years. They show as wavy lines round the cut.
    float leaf_ = vA.z * 13.0 + 2.2 * around(vec2(vA.x * 90.0, vA.z * 3.0), 90.0) + 0.7 * grain;
    float sheets = smoothstep(0.34, 0.48, abs(fract(leaf_) - 0.5)) * smoothstep(0.25, 0.45, vA.z) * clear * smoothstep(0.25, 0.6, fine * 0.6 + plate * 0.5);
    meat = mix(meat, meat * vec3(0.50, 0.42, 0.38), sheets * (0.2 + 0.6 * hash(vec2(floor(leaf_), 5.0))));
    meat = mix(meat, vec3(0.80, 0.58, 0.40), smoothstep(0.12, 0.0, abs(fract(leaf_) - 0.5)) * smoothstep(0.35, 0.6, vA.z) * clear * 0.35);
    #endif
    base = mix(base, meat, cut);
    // Lichen in round patches, each with a paler edge.
    float spot = noise3(vLocal * 3.1) * 0.75 + crumb * 0.25;
    float lichen = smoothstep(0.60, 0.63, spot) * smoothstep(0.2, 0.5, deep) * (1.0 - cut);
    base = mix(base, mix(vec3(0.62, 0.64, 0.50), vec3(0.45, 0.50, 0.40), smoothstep(0.64, 0.70, spot)) * (0.85 + 0.3 * crumb), lichen * 0.75);
    // Moss lies on top and hangs down in ragged tongues.
    vec2 up = vec2(vLocal.x, vLocal.y - vLocal.z * 0.018);
    float high = up.y / (length(up) + 0.01);
    float where = noise3(vec3(vLocal.xy * 2.6, vLocal.z * 1.3) + 5.0);
    float moss = smoothstep(0.52, 0.60, high * 0.62 + (where - 0.5) * 1.1 + (crumb - 0.5) * 0.45 - cut * 0.10);
    float fur = mix(0.5, noise3(vLocal.yzx * 38.0 + vLocal * 13.0) * 0.55 + noise3(vLocal * 83.0 - vLocal.zxy * 31.0) * 0.45, clear);
    vec3 green = mix(vec3(0.13, 0.21, 0.10), vec3(0.40, 0.51, 0.24), smoothstep(0.2, 0.85, fur * 0.75 + where * 0.3));
    base = mix(base, green, moss * 0.95);
    shade = mix(mix(0.35, 1.0, max(deep, cut * 0.9)), 1.0, moss * 0.5);
    n = normalize(n + vec3(0.0, 1.0, 0.0) * (fine - 0.5) * 0.5 + (fur - 0.5) * 0.9 * moss);
    // Wet and dark along the ground.
    base *= mix(0.5, 1.0, smoothstep(-2.1, -1.2, vLocal.y));
    warm = uRim * cut * (1.0 - vA.z) * 0.8;
  } else if (vSkin > 0.5) {
    base *= 1.0 - 0.25 * smoothstep(0.25, 0.0, abs(vA.y));
  } else if (vSkin > 0.15) {
    // Cushions of moss.
    float fur = noise3(vLocal.yzx * 38.0 + vLocal * 13.0) * 0.55 + noise3(vLocal * 83.0 - vLocal.zxy * 31.0) * 0.45;
    base *= 0.45 + 1.0 * fur * shade;
    n = normalize(n + (fur - 0.5) * 0.9);
  }
  #ifdef RICH
  float wet = step(0.05, vSkin) * step(vSkin, 0.15);
  #endif
  // Little blue gets down here, so warm colours have to hold their own.
  base *= mix(vec3(1.18, 1.0, 0.86), vec3(1.0), clamp(vSkin, 0.0, 1.0));
  vec3 c = lit(base * 1.35, through, n, shade, leafy, vWorld);
  c += base * vec3(0.50, 0.40, 0.26) * warm;
  #ifdef RICH
  // Resin and beetles have one small hard light on them, and resin lets the light through.
  vec3 look = normalize(uEye - vWorld);
  c += (vec3(0.95, 0.93, 0.80) * smoothstep(0.90, 0.965, dot(n, normalize(look + vec3(-0.25, 0.75, 0.1)))) * 0.62 + base * (1.0 - abs(dot(n, look))) * 0.5) * wet;
  #endif
  gl_FragColor = air(c, vMist, vWorld);
}`,
  });
}

type V3 = [number, number, number];

/** A mould that can also lay a sheet of rows, and remembers how thin everything is. */
function createHideMould() {
  const mould = createMould();
  const skins: number[] = [];
  const self = {
    mould,
    /** Everything added since the last call is this thin. */
    skin(k: number) {
      while (skins.length < mould.corners) skins.push(k);
    },
    /** Rows of points. Seen from outside, each row runs anticlockwise round the one before it. `round` closes each row into a ring. */
    sheet(rows: readonly (readonly V3[])[], look: (row: number, k: number) => { paint?: string; own: [number, number, number, number] }, round = false) {
      const first = mould.corners;
      const wide = rows[0].length;
      const at = (r: number, k: number) => rows[clamp(r, 0, rows.length - 1)][round ? (k + wide - 1) % (wide - 1) : clamp(k, 0, wide - 1)];
      const [u, v] = [new Vector3(), new Vector3()];
      rows.forEach((row, r) =>
        row.forEach((p, k) => {
          const [l, m, b, t] = [at(r, k - 1), at(r, k + 1), at(r - 1, k), at(r + 1, k)];
          u.set(m[0] - l[0], m[1] - l[1], m[2] - l[2]);
          v.set(t[0] - b[0], t[1] - b[1], t[2] - b[2]);
          u.crossVectors(v, u);
          if (u.lengthSq() < 1e-12) u.set(0, 1, 0);
          u.normalize();
          const { paint, own } = look(r, k);
          mould.corner(p, [u.x, u.y, u.z], paint, own);
          if (r && k) {
            const q = first + r * wide + k;
            mould.face(q - wide - 1, q - 1, q, q - wide);
          }
        }),
      );
    },
    build() {
      self.skin(0);
      const geometry = mould.build();
      return { geometry, skins: new Float32Array(skins) };
    },
  };
  return self;
}
type HideMould = ReturnType<typeof createHideMould>;

const add = (p: V3, d: Vector3, k: number): V3 => [p[0] + d.x * k, p[1] + d.y * k, p[2] + d.z * k];

/** A fern: fronds that rise, arch over and hang, each with leaflets on both sides that get shorter towards the tip. */
function plantFern(hide: HideMould, at: V3, size: number, fronds: number, random: Random, lean: number, open = 2 * Math.PI) {
  const { mould } = hide;
  const pairs = 13;
  for (let i = 0; i < fronds; i++) {
    const way = lean + (((i + 0.5) / fronds - 0.5) * open + random.between(-0.25, 0.25));
    const long = size * random.between(0.75, 1.1);
    const out = new Vector3(Math.cos(way), 0, Math.sin(way));
    const side = new Vector3(-Math.sin(way), 0, Math.cos(way));
    const rise = random.between(1.15, 1.75);
    const [lit, dim] = random.pick([
      ['#8fae45', '#4a6f33'],
      ['#7fa04a', '#3f6a3a'],
      ['#a3b350', '#58752f'],
    ]);
    const spine = (t: number): V3 => add([at[0], at[1] + long * (rise * t - 0.8 * rise * t * t * t), at[2]], out, long * (t * 0.42 + t * t * 0.42));
    const along = new Vector3();
    for (let p = 0; p <= pairs; p++) {
      const t = 0.14 + (p / pairs) * 0.86;
      const [here, next] = [spine(t), spine(Math.min(1.02, t + 0.05))];
      along.set(next[0] - here[0], next[1] - here[1], next[2] - here[2]).normalize();
      const up = new Vector3().crossVectors(side, along).normalize();
      if (up.y < 0) up.negate();
      // Turned a little to the front, because that's where it's seen from.
      const n: V3 = [up.x, up.y * 0.8, up.z + 0.4];
      const reach = long * 0.24 * Math.pow(Math.sin(Math.PI * Math.pow(0.12 + 0.88 * t, 1.25)), 0.8) + long * 0.02;
      const half = (long * 0.86) / pairs * 0.52;
      for (const s of [-1, 1]) {
        const arm = side.clone().multiplyScalar(s).addScaledVector(along, 0.32).addScaledVector(up, -0.16).normalize();
        const tip = add(here, arm, reach);
        const middle = add(here, arm, reach * 0.35);
        const own = (x: number, y: number): [number, number, number, number] => [x, y, t * 0.8, 0.45 + 0.55 * t];
        const a = mould.corner(here, n, dim, own(0, 0));
        const b = mould.corner(add(middle, along, half), n, lit, own(0.4, 1));
        const c = mould.corner(tip, n, lit, own(1, 0));
        const d = mould.corner(add(middle, along, -half), n, dim, own(0.4, -1));
        mould.face(a, b, c, d);
      }
    }
    // The stalk.
    let was: number[] = [];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const w = long * 0.017 * (1.25 - t);
      const row = [-1, 1].map((s) => mould.corner(add(spine(t), side, s * w), [0, 1, 0], '#5b4a2c', [t, 1, t * 0.8, 0.7]));
      if (was.length) mould.face(was[0], was[1], row[1], row[0]);
      was = row;
    }
  }
  hide.skin(1);
}

/** A shelf of a bracket fungus: brown and banded above, with a pale growing edge, cream below. */
function growBracket(hide: HideMould, at: V3, out: Vector3, size: number, bands: readonly string[], random: Random) {
  const steps = 11;
  const forward = out.clone().normalize();
  const side = new Vector3(forward.z, 0, -forward.x).normalize();
  const up = new Vector3().crossVectors(forward, side).normalize();
  if (up.y < 0) up.negate();
  const waves = random.between(0, 6);
  // How far out, how high, and its colour: over the top, round the edge and back underneath.
  const profile: [number, number, string][] = [
    [0, 0.42, bands[0]],
    [0.34, 0.36, bands[1]],
    [0.46, 0.33, bands[2]],
    [0.68, 0.25, bands[1]],
    [0.78, 0.2, bands[2]],
    [0.92, 0.1, bands[3]],
    [1, -0.01, '#f5ddae'],
    [0.93, -0.09, '#cfae80'],
    [0.1, -0.34, '#8d6f50'],
  ];
  hide.sheet(
    profile.map(([r, h]) =>
      Array.from({ length: steps + 1 }, (_, k): V3 => {
        const t = (1 - k / steps) * Math.PI;
        const wave = 1 + 0.05 * Math.sin(t * 3 + waves) * r;
        const p = add(add(at, side, Math.cos(t) * r * size * wave), forward, Math.sin(t) * r * size * 0.82 * wave - 0.03);
        return add(p, up, h * size + 0.03 * size * Math.sin(t * 4 + waves) * r);
      }),
    ),
    (r, k) => ({ paint: profile[r][2], own: [0, 0, 0, r > 6 ? 0.4 : mix(0.6, 1, Math.sin((k / steps) * Math.PI))] }),
  );
  hide.skin(0);
}

/** A round cushion of moss. */
function layCushion(hide: HideMould, at: V3, out: Vector3, size: number, random: Random) {
  const steps = 9;
  const n = out.clone().normalize();
  const u = new Vector3(0, 0, 1).cross(n).normalize();
  const v = new Vector3().crossVectors(n, u);
  const lumps = Array.from({ length: steps }, () => random.between(0.8, 1.2));
  const paint = random.pick(['#7f9440', '#6b8a3c', '#93a04a']);
  hide.sheet(
    [
      [1.06, -0.25],
      [0.92, 0.28],
      [0.5, 0.56],
      [0.02, 0.64],
    ].map(([r, h]) =>
      Array.from({ length: steps + 1 }, (_, k): V3 => {
        const t = (-k / steps) * 2 * Math.PI;
        const lump = lumps[k % steps];
        return add(add(add(at, u, Math.cos(t) * r * lump * size), v, Math.sin(t) * r * lump * size * 1.25), n, h * size * 0.62);
      }),
    ),
    (r) => ({ paint, own: [0, 0, 0, [0.35, 0.75, 1, 1][r]] }),
    true,
  );
  hide.skin(0.3);
}

/** A tree that has just come up: a thin stem and a few pairs of leaves. */
function plantSeedling(hide: HideMould, at: V3, size: number, turn: number) {
  const m = hide.mould;
  const stem = [-1, 1].flatMap((s) => [m.corner(add(at, new Vector3(s, 0, 0), size * 0.014), [0, 0.3, 1], '#7c6a3c', [0, 1, 0, 0.8]), m.corner([at[0] + s * size * 0.008, at[1] + size, at[2]], [0, 0.3, 1], '#8f8a46', [1, 1, 0.5, 1])]);
  m.face(stem[0], stem[2], stem[3], stem[1]);
  [0.62, 0.98].forEach((h, tier) => {
    for (let i = 0; i < 2 + tier; i++) {
      const way = turn + tier * 1.3 + (i / (2 + tier)) * Math.PI * 2;
      const out = new Vector3(Math.cos(way), 0.12, Math.sin(way) * 0.9);
      const side = new Vector3(-Math.sin(way), 0, Math.cos(way));
      const long = size * (0.62 - tier * 0.16);
      const base: V3 = [at[0], at[1] + h * size, at[2]];
      let was: number[] = [];
      [0.02, 0.3, 0.65, 1].forEach((t) => {
        const half = long * 0.2 * Math.sin(Math.PI * Math.pow(t, 0.8)) + 0.001;
        const middle = add(base, out, long * t);
        middle[1] -= long * 0.45 * t * t;
        const row = [-1, 0, 1].map((s) => {
          const p = add(middle, side, s * half);
          p[1] += Math.abs(s) * half * 0.35;
          return m.corner(p, [side.x * -s * 0.3, 0.95, side.z * -s * 0.3], s ? '#9cb650' : '#bccb72', [t, s, 0.5 + 0.4 * t, 0.95]);
        });
        if (was.length) for (const s of [0, 1]) m.face(was[s], was[s + 1], row[s + 1], row[s]);
        was = row;
      });
    }
  });
  hide.skin(1);
}

export interface GiantOptions {
  radius: number;
  /** How far the log runs back. */
  long: number;
  years: { from: number; to: number };
  jobs: readonly { from: number; to: number }[];
}

export interface Giant extends Part {
  light(progress: number): void;
  radiusAt(year: number): number;
  marks: { year: number; at: Vector3 }[];
  /** What's still to be grown on it, one short step after another. Empty unless there's a good card. */
  later: readonly (() => void)[];
}

/**
 * A giant that fell long ago, seen at its cut end. Each ring is a year of work.
 * The origin is the middle of the cut, which faces +z, and the log runs back along -z. The ground is at y = -2.05.
 */
export function createGiant(air: Air, { radius, long, years, jobs }: GiantOptions): Giant {
  const random = createRandom(41);
  const wood = radius - BARK;
  const { rings, radiusAt } = createRings(years, PITH, wood);

  // The pith sits where it must for the middle of the whole cut to be at the origin.
  const pith = { x: 0, y: 0 };
  for (let i = 0; i < 90; i++) {
    const t = (i / 90) * Math.PI * 2;
    pith.x -= (Math.cos(t) * wood * bulge(t, 1)) / 90;
    pith.y -= (Math.sin(t) * wood * bulge(t, 1)) / 90;
  }
  /** The cut isn't flat: it rises a little towards the middle, and the saw has wandered. */
  const rise = (angle: number, f: number) => 0.05 * (1 - f * f) + 0.012 * f * Math.sin(angle * 2 + 1) + 0.008 * f * Math.sin(angle * 5);
  const onFace = (angle: number, f: number): V3 => {
    const far = wood * f * bulge(angle, f);
    return [pith.x + Math.cos(angle) * far, pith.y + Math.sin(angle) * far, rise(angle, f)];
  };

  // The wood.
  const rich = air.quality === 'rich';
  const SLICES = rich ? 300 : 120;
  const ROWS = [0, 0.05, 0.13, 0.24, 0.37, 0.5, 0.62, 0.73, 0.83, 0.92, 1.035];
  const face = createMould();
  ROWS.forEach((f, r) => {
    for (let k = 0; k <= SLICES; k++) {
      const angle = (k / SLICES) * Math.PI * 2;
      const p = onFace(angle, f);
      const slope = (0.1 * f) / wood;
      face.corner(p, [Math.cos(angle) * slope, Math.sin(angle) * slope, 1], '#ffffff', [p[0] - pith.x, p[1] - pith.y, f, 1]);
      if (r && k) {
        const q = r * (SLICES + 1) + k;
        if (r > 1) face.face(q - SLICES - 2, q - 1, q, q - SLICES - 1);
        else face.face(q - SLICES - 2, q - 1, q);
      }
    }
  });

  // The bark is split into ridges with furrows in between. Every ridge runs the whole length of the log.
  const hide = createHideMould();
  const ridges: { at: number; wide: number; crown: number; deep: number; chip: number; lean: number }[] = [];
  {
    const widths = Array.from({ length: 62 }, () => random.between(0.4, 1.8));
    const all = widths.reduce((a, b) => a + b, 0);
    let at = 0;
    for (const w of widths) {
      ridges.push({ at, wide: w / all, crown: random.between(0.84, 1.3), deep: 0.96 - 0.55 * Math.pow(random(), 1.8), chip: random.between(0, 9), lean: random.between(-0.09, 0.09) });
      at += w / all;
    }
  }
  const taper = (s: number) => 1 - 0.24 * smooth(0, 1, s / long) - 0.02 * Math.min(1, s);
  /** A point on the bark: which way, how far through it (0 to 1), how high the ridge is there, and how far back. */
  const onBark = (turn: number, through: number, high: number, s: number): V3 => {
    const angle = (turn + 0.006 * Math.sin(s * 0.8 + turn * Math.PI * 12) * Math.min(1, s)) * Math.PI * 2;
    const k = taper(s);
    const far = wood * bulge(angle, 1) * (k + 0.012 * Math.sin(s * 0.7 + angle * 2) * Math.min(1, s * 0.5)) + BARK * high * through;
    // It sinks as it gets thinner, because it lies on the ground, and it's not quite straight.
    return [pith.x * k + Math.cos(angle) * far + 1.1 * Math.pow(s / long, 2), pith.y * k + Math.sin(angle) * far - (1 - k) * 2, -s];
  };
  const SHAPE = [
    [0, 0],
    [0.15, 0.86],
    [0.52, 1],
    [0.88, 0.84],
  ] as const;
  const across = (points: readonly (readonly [number, number])[]) => {
    const list = ridges.flatMap((r) => points.map(([u, h]) => ({ turn: r.at + r.wide * (u ? u + r.lean : 0), deep: h, ridge: r })));
    return [...list, { ...list[0], turn: 1 }];
  };
  const heightOf = ({ deep, ridge }: { deep: number; ridge: (typeof ridges)[number] }, s: number) =>
    mix(ridge.deep, ridge.crown * (1 + 0.12 * Math.sin(s * 3.1 + ridge.chip) + 0.1 * Math.sin(s * 7.7 + ridge.chip * 3)), deep);

  /** For a good card, the same ridges as real plates: steep sides, flaking tops, and breaks across them. */
  const PLATE = [0, 0.05, 0.1, 0.17, 0.27, 0.39, 0.52, 0.64, 0.75, 0.84, 0.91, 0.96].map((u) => [u, Math.min(1, Math.min(u, 1 - u) / 0.13) ** 0.55 * (0.9 + 0.1 * Math.sin(Math.PI * u))] as const);
  const roughly = (v: { turn: number; deep: number; ridge: (typeof ridges)[number] }, through: number, s: number) => {
    const { turn, deep, ridge } = v;
    const high = heightOf(v, s);
    // A plate ends where the one behind it begins.
    const cross = Math.abs(((s * (1.1 + 0.5 * Math.sin(ridge.chip)) + ridge.chip * 0.37) % 1) - 0.5);
    const flake = Math.floor(hills(turn * 190, s * 4.5, 2) * 3.2) / 3.2;
    return high * (1 + deep * (0.13 * (flake - 0.5) + 0.1 * (hills(turn * 420, s * 11, 5) - 0.5)) * smooth(0.5, 1, through)) - 0.3 * deep * smooth(0.06, 0, cross) * smooth(0.02, 0.15, s);
  };
  /** What's too much to do at once, in steps that are short enough to fit between two frames. */
  const later: (() => void)[] = [];
  const plates = createHideMould();
  const near = across(rich ? PLATE : SHAPE);
  // Up out of the cut, over the rough lip, and back along the side.
  const LIP = [
    [0, -0.05, 0],
    [0.04, 0.03, 0],
    [0.34, 0.065, 0],
    [0.8, 0.045, 0],
    [1, -0.02, 0.02],
    [1, 0, 0.34],
    [1, 0, 0.9],
  ] as const;
  if (rich) {
    const through = [0, 0.05, 0.1, 0.16, 0.23, 0.31, 0.39, 0.47, 0.55, 0.63, 0.71, 0.79, 0.86, 0.92, 0.97];
    const down = [0.008, 0.03, 0.07, 0.12, 0.18, 0.25, 0.33, 0.42, 0.52, 0.63, 0.75, 0.9];
    const torn = (v: (typeof near)[number], b: number) =>
      (0.075 * smooth(0, 0.1, b) * (1 - 0.75 * b ** 5) + 0.03 * Math.sin(v.ridge.chip * 5)) * (v.deep ? 1 : 0.2) + 0.05 * (hills(v.turn * 260, b * 5, 1) - 0.5) + 0.022 * (hills(v.turn * 900, b * 9, 6) - 0.5) + (Math.floor(b * 4 + 2 * hills(v.turn * 120, 1)) % 2 ? 0.012 : 0);
    /** Rows through the cut first, then rows down the side. They share the one on the edge. */
    const rows = [...through.map((b) => [b, 0]), ...down.map((s) => [1, s])];
    const lay = (from: number, to: number) => () => {
      const some = rows.slice(from, to);
      plates.sheet(
        some.map(([b, s]) => near.map((v): V3 => {
          const p = onBark(v.turn, b, roughly(v, b, s), s);
          if (!s) p[2] += b ? torn(v, b) : -0.05;
          return p;
        })),
        (r, k) => ({ own: [near[k].turn, some[r][1], some[r][0], near[k].deep] }),
        true,
      );
    };
    later.push(lay(0, 9), lay(8, through.length + 1), lay(through.length, rows.length));
  } else hide.sheet(
    LIP.map(([b, z, s]) =>
      near.map((v) => {
        const p = onBark(v.turn, b, heightOf(v, s), s);
        p[2] += z + (b > 0.1 && b < 1 ? 0.03 * Math.sin(v.ridge.chip * 5) + 0.018 * Math.sin(v.ridge.chip * 9 + v.deep * 5) : 0) * (v.deep ? 1 : 0.2);
        return p;
      }),
    ),
    (r, k) => ({ own: [near[k].turn, LIP[r][2], LIP[r][0], near[k].deep] }),
    true,
  );
  const back = across([
    [0, 0],
    [0.55, 1],
  ]);
  const LENGTHS = [0.82, 1.6, 2.6, 4, 6, 9, 13, 18, 23, long - 0.5, long];
  hide.sheet(
    LENGTHS.map((s, r) => back.map((v) => (r === LENGTHS.length - 1 ? onBark(v.turn, -7 * (0.6 + 0.4 * Math.sin(v.turn * Math.PI * 16)), 1, s) : onBark(v.turn, 1, heightOf(v, s), s)))),
    (r, k) => ({ own: [back[k].turn, LENGTHS[r], 1, back[k].deep] }),
    true,
  );

  /** A place on the outside of the bark, for something to grow on. */
  const perch = (degrees: number, s: number, sunk = 0.7): V3 => onBark((((degrees / 360) % 1) + 1) % 1, 1, sunk, s);

  // What's left of a bough, snapped off.
  {
    const turn = 41 / 360;
    const root = onBark(turn, 0, 0, 0.95);
    const out = new Vector3(Math.cos(turn * 2 * Math.PI), Math.sin(turn * 2 * Math.PI), 0.34).normalize();
    const u = new Vector3(0, 0, 1).cross(out).normalize();
    const v = new Vector3().crossVectors(out, u);
    const SIDES = 14;
    const stub = [
      [-0.1, 0.62],
      [0.2, 0.42],
      [0.45, 0.33],
      [0.75, 0.3],
      [1, 0.28],
    ];
    const splinter = (k: number) => 0.1 * Math.sin(k * 0.45 + 2) + 0.05 * Math.sin(k * 2.7) + 0.04 * Math.sin(k * 4.9 + 1);
    const ring = (d: number, r: number, ragged: number): V3[] =>
      Array.from({ length: SIDES + 1 }, (_, i) => {
        const k = i % SIDES;
        const t = (-k / SIDES) * 2 * Math.PI;
        const q = r * (1 + 0.1 * (k % 2));
        const p = add(add(add(root, out, d + ragged * splinter(k)), u, Math.cos(t) * q), v, Math.sin(t) * q);
        p[1] += d * d * 0.06;
        return p;
      });
    hide.sheet(
      stub.map(([d, r], i) => ring(d, r, i === stub.length - 1 ? 1 : 0)),
      (r, k) => ({ own: [0.1 + 0.1 * Math.cos((k / SIDES) * 2 * Math.PI), 3 + stub[r][0], 1, 0.35 + 0.5 * (k % 2)] }),
      true,
    );
    hide.skin(-1);
    hide.sheet(
      [ring(1, 0.275, 1), ring(0.95, 0.17, 1.6), ring(0.86, 0.01, 0)],
      (r, k) => ({ paint: ['#c08a52', '#8f5a36', '#54301f'][r] ?? '#54301f', own: [0, 0, 0, k % 2 ? 0.7 : 1] }),
      true,
    );
    hide.skin(0);
  }

  const marks = rings.map(({ year, inner, outer }) => {
    const [x, y, z] = onFace(LABELS, (inner + outer) / 2 / wood);
    return { year, at: new Vector3(x, y, z + 0.02) };
  });
  const life = createHideMould();

  // What lives on it.
  const SHELF = ['#5c3a29', '#94603a', '#6e4630', '#c08a52'] as const;
  const SCARLET = ['#b8452a', '#d9602f', '#c94f2b', '#e98a46'] as const;
  const rim = (degrees: number, b: number): V3 => {
    const p = onBark((((degrees / 360) % 1) + 1) % 1, b, 0.9, 0);
    p[2] += 0.02;
    return p;
  };
  const SHELVES = [[-31, 0.8, 0.42], [-22, 0.9, 0.3], [-39, 1, 0.27]] as const;
  const REDS = [[207, 0.7, 0.19], [201, 0.9, 0.14], [212, 0.9, 0.15], [216, 0.6, 0.11]] as const;
  const CUSHIONS = [[118, 0.1, 0.15], [111, 0.22, 0.2], [99, 0.12, 0.13], [84, 0.16, 0.19], [76, 0.3, 0.14], [62, 0.12, 0.13], [131, 0.3, 0.16], [92, 0.7, 0.24]] as const;
  const FERNS = [[108, 0.34, 0.9, 8, 1.9, 5.4], [72, 0.5, 0.66, 7, 1.1, 5.4], [146, 0.3, 0.5, 5, 2.4, 3.6]] as const;
  if (rich) {
    const colours = (list: readonly string[]) => list.map((c) => new Color(c));
    const outwards = (degrees: number) => new Vector3(Math.cos((degrees / 180) * Math.PI), Math.sin((degrees / 180) * Math.PI), 0.15);
    later.push(() => {
      for (const [deg, b, size] of SHELVES) growShelf(life, rim(deg, b), new Vector3(0.5, -0.5, 0.8), size, colours(SHELF), random);
      for (const [deg, b, size] of [[-46, 0.95, 0.15], [-15, 1, 0.13]] as const) growShelf(life, rim(deg, b), new Vector3(0.5, -0.5, 0.8), size, colours(SHELF), random);
    });
    later.push(() => {
      for (const [deg, b, size] of [...REDS, [196, 0.75, 0.08], [220, 0.85, 0.09]] as const) growShelf(life, rim(deg, b), new Vector3(-0.35, -0.55, 0.85), size, colours(SCARLET), random);
    });
    for (const [deg, s, size, fronds, lean, open] of FERNS) later.push(() => growFern(life, perch(deg, s), size, fronds + 1, random, lean, open));
    later.push(() => growFern(life, perch(52, 0.2), 0.34, 6, random, 0.9, 5), () => growFern(life, perch(163, 0.15), 0.3, 5, random, 2.6, 4));
    for (const half of [0, 1]) later.push(() => CUSHIONS.filter((_, i) => i % 2 === half).forEach(([deg, s, size]) => growCushion(life, perch(deg, s), outwards(deg), size, random)));
    later.push(() => {
      for (const [deg, s, size] of [[123, 0.05, 0.09], [104, 0.04, 0.1], [88, 0.03, 0.08], [69, 0.05, 0.11], [56, 0.04, 0.09], [139, 0.06, 0.1], [151, 0.05, 0.08], [47, 0.1, 0.1]] as const) growCushion(life, perch(deg, s, 0.85), outwards(deg), size, random);
      // It hangs over the edge, in front of the bark.
      for (let i = 0; i < 46; i++) {
        const deg = random.between(50, 156);
        const p = rim(deg, random.between(0.7, 0.98));
        hangMoss(life, [p[0], p[1], p[2] + 0.06], random.between(0.05, 0.19), random);
      }
    });
    later.push(() => {
      for (const [deg, b, many, size] of [[128, 0.96, 7, 0.16], [66, 0.97, 6, 0.14], [176, 0.9, 5, 0.12], [-6, 0.92, 6, 0.13], [238, 0.9, 5, 0.1]] as const)
        for (let i = 0; i < many; i++) {
          const here = deg + random.between(-3.2, 3.2);
          // At the sides they sit one above the other, so there they're spread over the whole thickness of the bark.
          const p = rim(here, b - random() * mix(0.5, 0.14, Math.abs(Math.sin((deg / 180) * Math.PI))));
          growMushroom(life, [p[0], p[1], p[2] + 0.03], new Vector3(Math.cos((here / 180) * Math.PI) * 0.6, Math.sin((here / 180) * Math.PI) * 0.3, 1), size * random.between(0.55, 1.1), random);
        }
      growSeedling(life, perch(88, 0.3), 0.5, 0.5, random);
      growSeedling(life, perch(94, 0.55), 0.36, 2, random);
      growSeedling(life, perch(133, 0.12), 0.2, 1.1, random);
    });
    later.push(() => {
      // Resin comes out where the sapwood was cut, and at the lips of the great split.
      for (let i = 0; i < 30; i++) {
        const [angle, f] = i < 21 ? [[0.35, 2.5, 3.5, 4.6, 5.3][i % 5] + random.between(-0.07, 0.07), random.between(0.972, 0.99)] : [CRACKS[0][0] * 6.2832 + random.between(0.012, 0.03) * (i % 2 ? 1 : -1), random.between(0.72, 0.97)];
        const p = onFace(angle, f);
        weepResin(life, [p[0], p[1], p[2] + 0.002], random.between(0.004, 0.015), random() < 0.6 ? random.between(1, 4.5) : 0);
      }
      // The last of it broke before the saw came through.
      leaveSplinters(life, (k) => onFace(-2.02 + 0.36 * k * k, 0.986 - 0.012 * Math.abs(Math.sin(k * 7))), 17, random);
      const seat = onFace(0.12, 0.8);
      seatBeetle(life, [seat[0], seat[1], seat[2] + 0.004], 0.085, 0.6);
    });
  }
  else {
  for (const [deg, b, size] of SHELVES) growBracket(hide, rim(deg, b), new Vector3(0.5, -0.5, 0.8), size, SHELF, random);
  for (const [deg, b, size] of REDS) growBracket(hide, rim(deg, b), new Vector3(-0.35, -0.55, 0.85), size, SCARLET, random);

  for (const [deg, s, size] of CUSHIONS) {
    const turn = (deg / 180) * Math.PI;
    layCushion(hide, perch(deg, s), new Vector3(Math.cos(turn), Math.sin(turn), 0.15), size, random);
  }
  for (const [deg, s, size, fronds, lean, open] of FERNS) plantFern(hide, perch(deg, s), size, fronds, random, lean, open);
  plantSeedling(hide, perch(88, 0.3), 0.5, 0.5);
  plantSeedling(hide, perch(94, 0.55), 0.36, 2);
  }

  const inside = (year: number) => radiusAt(year) / wood;
  const last = rings[rings.length - 1];
  // A shader can't have an empty list.
  const glow = Array.from({ length: Math.max(1, jobs.length) }, () => new Vector4());
  const uniforms = {
    uRings: { value: [rings[0].inner, ...rings.map((r) => r.outer)].map((r) => r / wood) },
    uLast: { value: last.done },
    uJobs: { value: glow },
    uRest: { value: 0 },
    /** The light that reaches the bark from the wood beside it. */
    uRim: { value: 0 },
  };
  const group = new Group();
  const woodMesh = new Mesh(face.build(), createWood(air, wood, rings, uniforms, glow.length));
  const shape = (from: HideMould) => {
    const { geometry, skins } = from.build();
    geometry.setAttribute('skin', new BufferAttribute(skins, 1));
    return geometry;
  };
  const skinned = createHide(air, uniforms);
  const hideMesh = new Mesh(shape(hide), skinned);
  group.add(woodMesh, hideMesh);
  const meshes = [woodMesh, hideMesh];
  let ants: ReturnType<typeof createAnts> | null = null;
  if (rich)
    later.push(() => {
      plates.skin(-1);
      const barkMesh = new Mesh(shape(plates), skinned);
      const lifeMesh = new Mesh(shape(life), skinned);
      meshes.push(barkMesh, lifeMesh);
      // The ants come out of the great split, and go down along the edge of the wood until they're behind the brackets.
      const from = CRACKS[0][0] * Math.PI * 2;
      ants = createAnts(air, Array.from({ length: 27 }, (_, i) => onFace(mix(from, -0.6, i / 26), 0.915 + 0.022 * Math.sin(i * 0.55) + 0.012 * Math.sin(i * 1.7))), 26);
      group.add(barkMesh, lifeMesh, ants.mesh);
    });

  let wanted = 0;
  let shown = 0;
  let speed = 0;
  let begun = false;
  const show = () => {
    const rest = smooth(jobs.length, jobs.length + 1, shown);
    uniforms.uRest.value = rest;
    uniforms.uRim.value = rest * 0.6;
    jobs.forEach((job, i) => {
      const awake = clamp(shown - i);
      // The one before stays lit, more quietly, while the next one wakes.
      const level = smooth(0, 0.2, awake) * mix(1, 0.5, smooth(i + 1, i + 2, shown)) * (1 - rest);
      const from = inside(job.from);
      const to = inside(job.to);
      const front = mix(from, to, awake);
      glow[i].set(from, front, level, 4 * awake * (1 - awake));
      uniforms.uRim.value += level * smooth(0.85, 1, front);
    });
  };
  show();

  return {
    group,
    /** 0 is before the first job, i + 1 is when job i is wide awake, and after the last one the whole cut rests in an even light. */
    light(progress: number) {
      wanted = clamp(progress, 0, jobs.length + 1);
    },
    step({ dt }: Frame) {
      if (!dt || !begun) {
        shown = wanted;
        speed = 0;
        begun = true;
      } else {
        // A spring that never overshoots, in small steps so that a slow frame can't upset it.
        const steps = Math.ceil(Math.min(dt, 0.1) / 0.02);
        const h = Math.min(dt, 0.1) / steps;
        for (let i = 0; i < steps; i++) {
          speed += (STIFF * STIFF * (wanted - shown) - 2 * STIFF * speed) * h;
          shown += speed * h;
        }
      }
      show();
    },
    /** How far from the pith the tree had grown by then, in metres, before the wobble. */
    radiusAt,
    /** The middle of each year's ring, up and to the left, for its label. */
    marks,
    later,
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      ants?.dispose();
    },
  };
}
