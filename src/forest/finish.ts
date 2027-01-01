import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  DepthTexture,
  FloatType,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  NoBlending,
  type PerspectiveCamera,
  RedFormat,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  type Texture,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { type Air, COMMON, LIGHT } from './kit';

/** What the pass can do without, from nothing but the plain picture to all of it. */
export type Level = 0 | 1 | 2 | 3;
/** How much of each part there is at each level, and how many steps the two dearest loops take. */
export const LEVELS_OF_FINISH = [
  { shade: 0, air: 0, glow: 0, paint: 0, taps: 8, steps: 8 },
  { shade: 0, air: 1, glow: 0, paint: 1, taps: 8, steps: 8 },
  { shade: 1, air: 1, glow: 0, paint: 1, taps: 8, steps: 8 },
  { shade: 1, air: 1, glow: 1, paint: 1, taps: 18, steps: 20 },
] as const;
const PARTS = ['shade', 'air', 'glow', 'paint'] as const;
/** Seconds that a part takes to come or go. */
const EASE = 0.7;

/** Moves each part towards what its level asks for, slowly enough that nobody sees it happen. Without `dt` it's there at once. */
export function easeParts(now: Record<(typeof PARTS)[number], number>, level: Level, seconds: number) {
  for (const part of PARTS) {
    const goal = LEVELS_OF_FINISH[level][part];
    const most = seconds / EASE;
    now[part] = now[part] + Math.min(most, Math.max(-most, goal - now[part]));
  }
  return now;
}
/** Metres straight ahead, from a number in the depth picture. The shader does the same. */
export const metresOf = (depth: number, near: number, far: number) => (near * far) / (far - depth * (far - near));

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Every lookup here names its own level of detail, so it may stand inside a loop or a branch. */
const SEE = /* glsl */ `
uniform sampler2D uNear;
uniform vec2 uHalf, uTan;
uniform mat4 uFrame;
varying vec2 vAt;
/** From the eye, in its own directions, to what's z metres straight ahead at this place on the screen. */
vec3 viewAt(vec2 at, float z) { return vec3((at * 2.0 - 1.0) * uTan, -1.0) * z; }
/** Sixteen numbers in a square of four by four, each of them once. The blur afterwards is as wide as the square, so nothing of the pattern is left. */
float pair(vec2 p) { return fract(p.x * 0.5 + p.y * p.y * 0.75); }
float pattern(vec2 p) { return pair(floor(p * 0.5)) * 0.25 + pair(floor(p)) + 0.03125; }`;

/** How many metres off everything is, at half the size. At an edge it keeps the nearest and the farthest of four pixels in turn, so that both sides of it are there. */
const NEAR = /* glsl */ `
precision highp float;
uniform highp sampler2D uDepth;
uniform vec2 uReach;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 2, last = textureSize(uDepth, 0) - 1;
  float a = texelFetch(uDepth, min(p, last), 0).r, b = texelFetch(uDepth, min(p + ivec2(1, 0), last), 0).r;
  float c = texelFetch(uDepth, min(p + ivec2(0, 1), last), 0).r, d = texelFetch(uDepth, min(p + 1, last), 0).r;
  float turn = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0);
  vec4 all = uReach.x * uReach.y / (uReach.y - vec4(a, b, c, d) * (uReach.y - uReach.x));
  float least = min(min(all.x, all.y), min(all.z, all.w)), most = max(max(all.x, all.y), max(all.z, all.w));
  float deep = most - least > least * 0.06 ? (turn < 0.5 ? least : most) : all.x;
  gl_FragColor = vec4(deep, 0.0, 0.0, 1.0);
}`;

/** The shade that things stand in because of their neighbours, and the light of the fireflies on what's next to them. */
const SHADE = /* glsl */ `${COMMON}${SEE}
uniform int uTaps;
uniform vec3 uSunV;
uniform vec4 uLamp[8];
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(uNear, 0) - 1;
  float z = texelFetch(uNear, p, 0).r;
  gl_FragColor = vec4(1.0, 0.0, z, 0.0);
  if (z > 160.0) return;
  vec2 at = gl_FragCoord.xy * uHalf;
  vec3 v = viewAt(at, z), world = uEye + mat3(uFrame) * v;
  // Which way it faces, from whichever neighbour is on the same thing.
  float l = texelFetch(uNear, max(p - ivec2(1, 0), ivec2(0)), 0).r, r = texelFetch(uNear, min(p + ivec2(1, 0), last), 0).r;
  float d = texelFetch(uNear, max(p - ivec2(0, 1), ivec2(0)), 0).r, u = texelFetch(uNear, min(p + ivec2(0, 1), last), 0).r;
  vec2 x = vec2(uHalf.x, 0.0), y = vec2(0.0, uHalf.y);
  vec3 across = abs(r - z) < abs(z - l) ? viewAt(at + x, r) - v : v - viewAt(at - x, l);
  vec3 upwards = abs(u - z) < abs(z - d) ? viewAt(at + y, u) - v : v - viewAt(at - y, d);
  vec3 n = normalize(cross(across, upwards));

  float clear = 1.0 - mistFor(world, world);
  float start = pattern(gl_FragCoord.xy);
  // A hand's breadth close by, and as wide as a whole clump of leaves far off.
  float reach = mix(0.3, 3.4, smoothstep(1.0, 42.0, z));
  float pixels = clamp(reach / (z * uTan.y) * 0.5 / uHalf.y, 2.0, 70.0);
  reach = pixels * z * uTan.y * 2.0 * uHalf.y;
  float hidden = 0.0;
  for (int i = 0; i < uTaps; i++) {
    float k = (float(i) + start) / float(uTaps);
    float turn = float(i) * 2.39996 + start * 6.28318;
    vec2 to = gl_FragCoord.xy + vec2(cos(turn), sin(turn)) * (1.0 + pixels * k);
    vec3 other = viewAt(to * uHalf, texelFetch(uNear, clamp(ivec2(to), ivec2(0), last), 0).r) - v;
    float far = length(other);
    hidden += max(0.0, dot(other, n) / max(far, 1e-4) - 0.16) * max(0.0, 1.0 - far / reach);
  }
  hidden = clamp(hidden / float(uTaps) * 7.5, 0.0, 1.0);

  // A short look towards the sun: whatever stands close by in that direction throws its shade here.
  float sun = 0.0;
  float facing = dot(n, uSunV);
  if (facing > 0.02) {
    float way = reach * 1.3;
    for (int i = 0; i < 7; i++) {
      float k = (float(i) + 0.25 + start * 0.75) / 7.0;
      vec3 q = v + n * 0.006 * z + uSunV * way * k;
      vec2 to = (q.xy / -q.z / uTan * 0.5 + 0.5) / uHalf;
      float behind = -q.z - texelFetch(uNear, clamp(ivec2(to), ivec2(0), last), 0).r;
      if (behind > 0.006 * z && behind < way * 0.5) sun = max(sun, 1.0 - k * k);
    }
    sun *= smoothstep(0.02, 0.3, facing);
  }

  float lamp = 0.0;
  if (uNight > 0.3)
    for (int i = 0; i < 8; i++) {
      if (uLamp[i].w < 0.01) continue;
      vec3 to = uLamp[i].xyz - world;
      float far = dot(to, to);
      // Leaves let light through, so what faces away isn't quite dark.
      vec3 toV = vec3(dot(to, uFrame[0].xyz), dot(to, uFrame[1].xyz), dot(to, uFrame[2].xyz));
      lamp += uLamp[i].w * (0.55 + 0.45 * dot(toV / sqrt(far + 1e-3), n)) * smoothstep(9.0, 0.0, far) / (0.6 + far * 1.6);
    }
  gl_FragColor = vec4(1.0 - hidden * clear, sun * clear, z, lamp * smoothstep(0.3, 1.0, uNight));
}`;

/** Mist that lies between the trunks in banks, and the light that comes down through it. Both stop at whatever stands in the way. */
const AIR = /* glsl */ `${COMMON}${LIGHT}${SEE}
uniform int uSteps;
uniform vec2 uAway;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(uNear, 0) - 1;
  float z = texelFetch(uNear, p, 0).r;
  vec2 at = gl_FragCoord.xy * uHalf;
  vec3 ahead = mat3(uFrame) * viewAt(at, 1.0);
  float stretch = length(ahead);
  vec3 dir = ahead / stretch;
  float end = min(z * stretch, mix(40.0, 130.0, uAbove));
  float start = pattern(gl_FragCoord.xy);
  float covered = 0.0, light = 0.0, from = 0.0, high = 0.0;
  for (int i = 0; i < uSteps; i++) {
    float k = (float(i) + 1.0) / float(uSteps);
    float to = end * k * sqrt(k);
    float t = mix(from, to, start), stretch_ = to - from;
    from = to;
    vec3 q = uEye + dir * t;
    // Banks are long and thin, and slide past each other at different heights.
    float layer = quickNoise3(vec3(q.x * 0.06 - uTime * 0.03, q.y * 0.34 + 0.6 * sin(q.x * 0.05 + q.z * 0.07), q.z * 0.06 + uTime * 0.012));
    float bank = smoothstep(0.5, 0.86, layer) * smoothstep(4.5, 13.0, t);
    // Over the trees they lie on the lake of mist, between the crowns.
    bank *= mix(smoothstep(38.0, 30.0, q.y), smoothstep(46.5, 41.0, q.y) * smoothstep(36.0, 41.0, q.y) * 0.75, uAbove);
    float cover = (1.0 - exp(-bank * stretch_ * (0.035 + uThick * 1.3))) * (1.0 - covered);
    covered += cover;
    high += cover * q.y;
    // Few of the gaps between the crowns are wide enough for a beam that can be seen. Leaves cut each of them into strands.
    vec2 gap = q.xz - q.y * uSun.xz * 0.72;
    float beam = smoothstep(0.7, 0.84, quickNoise(gap * 0.36 + uTime * 0.008 + 31.0)) * (0.35 + 0.65 * smoothstep(0.35, 0.65, quickNoise(gap * 1.9 + uTime * 0.03)));
    light += beam * (1.0 - covered) * stretch_ * min(uThick, 0.05) * (0.5 + layer) * smoothstep(34.0, 20.0, t) * smoothstep(43.0, 33.0, q.y) * smoothstep(-9.0, 9.0, q.y) * exp(-t * uThick * 0.9);
  }
  // Trunks and crowns between this place and the light cut strips out of it.
  float open = 1.0, sum = 1.0;
  vec2 step_ = (uAway - at);
  step_ *= 0.5 / max(length(step_ * vec2(uTan.x / uTan.y, 1.0)), 1e-3);
  for (int i = 0; i < 12; i++) {
    float k = (float(i) + start) / 12.0;
    vec2 to = at + step_ * k;
    float inside = step(0.0, min(min(to.x, to.y), min(1.0 - to.x, 1.0 - to.y))) * (1.0 - 0.7 * k);
    open += inside * smoothstep(7.0, 24.0, texelFetch(uNear, clamp(ivec2(to / uHalf), ivec2(0), last), 0).r);
    sum += inside;
  }
  open /= sum;
  float towards = 0.4 + 0.6 * pow(max(0.0, dot(dir, normalize(vec3(uSun.x, 0.35, uSun.z)))), 2.0);
  light *= open * open * towards * (1.0 - 0.72 * uNight);
  light = 1.0 - exp(-light * 16.0);
  high = high / max(covered, 1e-3);
  vec3 mist = byHeight(uMist, high + 3.5) * (1.06 + 0.1 * open);
  // Where no light comes down the air is a shade darker. Without that a beam in pale mist can't be seen.
  float dim = (1.0 - light) * 0.24 * (1.0 - uAbove) * (1.0 - exp(-end * uThick * 1.1)) * (1.0 - 0.6 * covered);
  vec3 gloom = byHeight(uMist, uEye.y + dir.y * 12.0 - 5.0) * vec3(0.8, 0.86, 0.84);
  vec3 warm = byHeight(uBeam, uEye.y + 15.0) * vec3(1.04, 1.0, 0.86);
  covered = min(covered, 0.55);
  // Light goes on as a wash: it can only ever get as bright as itself.
  vec4 wash = vec4(mix(gloom * dim, mist, covered), dim + covered * (1.0 - dim));
  gl_FragColor = vec4(mix(wash.rgb, warm, light * 0.7), wash.a + light * 0.7 * (1.0 - wash.a));
}`;

/** Takes the pattern out again, without crossing an edge. */
const BLUR = /* glsl */ `
precision highp float;
uniform sampler2D uNear, uFrom;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(uNear, 0) - 1;
  float z = texelFetch(uNear, p, 0).r;
  vec4 all = vec4(0.0);
  float sum = 0.0;
  for (int y = -2; y < 2; y++)
    for (int x = -2; x < 2; x++) {
      ivec2 q = clamp(p + ivec2(x, y), ivec2(0), last);
      float w = exp(-abs(texelFetch(uNear, q, 0).r - z) / z * 26.0) + 1e-4;
      all += texelFetch(uFrom, q, 0) * w;
      sum += w;
    }
  gl_FragColor = all / sum;
}`;

/** Only what's brighter than paper can be: the sun's own disc and the lamps of the fireflies. An ordinary bright edge never glows. */
const BRIGHT = /* glsl */ `
precision highp float;
uniform sampler2D uFrom;
uniform float uOver;
varying vec2 vAt;
void main() {
  vec2 texel = 1.0 / vec2(textureSize(uFrom, 0));
  vec3 all = vec3(0.0);
  for (float y = -1.0; y < 1.5; y += 2.0)
    for (float x = -1.0; x < 1.5; x += 2.0) all += min(max(textureLod(uFrom, vAt + vec2(x, y) * texel, 0.0).rgb - uOver, 0.0), 4.0);
  gl_FragColor = vec4(all * 0.25, 1.0);
}`;

/** Lays everything over the picture. */
const LAY = /* glsl */ `${COMMON}${LIGHT}${SEE}
uniform sampler2D uPicture, uShadeMap, uAirMap, uGlow0, uGlow1, uGlow2;
uniform highp sampler2D uDepth;
uniform vec2 uReach;
/** How much there is of the shade, the air, the glow and the paint. */
uniform vec4 uParts;
float metres(ivec2 p) { return uReach.x * uReach.y / (uReach.y - texelFetch(uDepth, p, 0).r * (uReach.y - uReach.x)); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(uPicture, 0) - 1;
  vec4 picture = texelFetch(uPicture, p, 0);
  vec3 c = min(picture.rgb, 1.0);
  // A screenshot, the words' calm, the veil and the field notes stay exactly as they are.
  float calm = calmHere() / max(uCalm.a, 0.01);
  float k = clamp(picture.a, 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.8, calm)) * (1.0 - clamp(max(uVeil, uInk), 0.0, 1.0));
  if (k > 0.002) {
    float z = metres(p);
    // Far off, air softens things a little. Only other far things are mixed in, so nothing near gets a fringe.
    float soft = smoothstep(62.0, 150.0, z) * uParts.w;
    if (soft > 0.01) {
      vec3 all = c;
      float sum = 1.0;
      for (int i = 0; i < 6; i++) {
        float turn = float(i) * 1.0472 + 0.4;
        ivec2 q = clamp(p + ivec2(round(vec2(cos(turn), sin(turn)) * 1.35 * uScreen.y / 900.0)), ivec2(0), last);
        float w = smoothstep(50.0, 62.0, metres(q)) * 0.55;
        all += min(texelFetch(uPicture, q, 0).rgb, 1.0) * w;
        sum += w;
      }
      c = mix(c, all / sum, soft * k);
    }
    // Right in front of the eye things lose their edge.
    float close_ = smoothstep(1.5, 0.55, z) * uParts.w;
    if (close_ > 0.01) {
      vec3 all = c;
      for (int i = 1; i < 13; i++) {
        float turn = float(i) * 2.39996;
        vec2 to = vec2(cos(turn), sin(turn)) * sqrt(float(i) / 12.0) * 7.0 * close_ * uScreen.y / 900.0;
        all += min(texelFetch(uPicture, clamp(p + ivec2(to), ivec2(0), last), 0).rgb, 1.0);
      }
      c = mix(c, all / 13.0, k);
    }

    // The two half-size pictures, from the four nearest places that belong to the same thing.
    vec2 half_ = gl_FragCoord.xy * 0.5 - 0.5, part = fract(half_);
    ivec2 corner = ivec2(floor(half_)), most = textureSize(uNear, 0) - 1;
    vec4 shade = vec4(0.0), haze = vec4(0.0);
    float sum = 0.0;
    for (int y = 0; y < 2; y++)
      for (int x = 0; x < 2; x++) {
        ivec2 q = clamp(corner + ivec2(x, y), ivec2(0), most);
        float w = (x == 0 ? 1.0 - part.x : part.x) * (y == 0 ? 1.0 - part.y : part.y) + 0.02;
        w *= 1.0 / (0.004 + abs(texelFetch(uNear, q, 0).r - z) / z);
        shade += texelFetch(uShadeMap, q, 0) * w;
        haze += texelFetch(uAirMap, q, 0) * w;
        sum += w;
      }
    shade /= sum;
    haze /= sum;

    // Shade goes on in two washes, cool and green by day. Where it's deep the paint keeps its colour, so it never goes grey.
    float dark = (1.0 - shade.r) * uParts.x;
    dark = dark * 0.72 + smoothstep(0.2, 0.5, dark) * 0.22;
    vec3 under = mix(vec3(0.3, 0.4, 0.42), vec3(0.34, 0.44, 0.52), uNight);
    c *= mix(vec3(1.0), under, dark * k);
    c *= 1.0 - vec3(0.3, 0.25, 0.17) * shade.g * uParts.x * k * (1.0 - 0.5 * uNight);
    c += (c * vec3(2.3, 1.7, 0.6) + vec3(0.045, 0.032, 0.008)) * min(shade.a, 1.0) * uParts.x * k;

    c = mix(c, haze.rgb / max(haze.a, 1e-4), haze.a * uParts.y * k);

    vec3 glow = textureLod(uGlow0, vAt, 0.0).rgb * 0.5 + textureLod(uGlow1, vAt, 0.0).rgb * 0.55 + textureLod(uGlow2, vAt, 0.0).rgb * 0.5;
    c += glow * uParts.z * k * (1.0 - min(c, 1.0) * 0.6);

    // Pigment settles in the hollows of the paper, and more of it where the wash is dark. The paper lies still.
    vec2 sheet = gl_FragCoord.xy / uScreen.y * 900.0;
    float tooth = quickNoise(sheet * 0.55) * 0.6 + quickNoise(sheet * 1.15 + 40.0) * 0.4 - 0.5;
    // Long soft marks of a wide brush, all laid in nearly the same direction.
    vec2 lay = vec2(sheet.x * 0.97 + sheet.y * 0.24, sheet.y * 0.97 - sheet.x * 0.24);
    lay.y += 9.0 * quickNoise(sheet * 0.008 + 3.0);
    float stroke = quickNoise(lay * vec2(0.006, 0.11)) * 0.6 + quickNoise(lay * vec2(0.014, 0.33) + 60.0) * 0.4 - 0.5;
    float pool = quickNoise(sheet * 0.016 + 7.0) * 0.65 + quickNoise(sheet * 0.05) * 0.35 - 0.5;
    float tone = dot(c, vec3(0.3, 0.59, 0.11));
    c *= 1.0 + (tooth * (0.008 + 0.09 * (1.0 - tone) * (1.0 - tone)) + stroke * (0.023 + 0.02 * (1.0 - tone)) * smoothstep(16.0, 90.0, z) + vec3(0.035, 0.0, -0.045) * pool) * uParts.w * k;
    // Less than one step of the screen's colours either way, so wide washes don't show bands.
    vec2 two = texelFetch(uGrain, ivec2(gl_FragCoord.xy) & 255, 0).xy;
    c += (two.x - two.y) / 255.0 * uParts.w * k;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * The last pass over the picture, for a graphics card of its own. The forest is painted on a sheet of its own first, which also remembers
 * how far off everything is. Then come the shade between things, the light in the air, a little glow and the paper.
 *
 * `draw` takes the place of `renderer.render`. `level(0)` is the plain picture again, drawn straight to the screen. Every change fades.
 */
export function createFinish(air: Air, renderer: WebGLRenderer) {
  const size = new Vector2();
  const drawn = new Vector2();
  const depth = new DepthTexture(4, 4, UnsignedIntType);
  const picture = new WebGLRenderTarget(4, 4, { samples: 4, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthTexture: depth });
  const sheet = (type: typeof HalfFloatType | typeof FloatType = HalfFloatType, format: typeof RGBAFormat | typeof RedFormat = RGBAFormat, filter: typeof LinearFilter | typeof NearestFilter = NearestFilter) =>
    new WebGLRenderTarget(4, 4, { type, format, minFilter: filter, magFilter: filter, depthBuffer: false });
  const near = sheet(FloatType, RedFormat);
  const shadeRough = sheet();
  const shade = sheet();
  const airRough = sheet();
  const haze = sheet();
  const glows = [0, 1, 2].map(() => sheet(HalfFloatType, RGBAFormat, LinearFilter));
  const halves = [near, shadeRough, shade, airRough, haze];

  const parts = { shade: 1, air: 1, glow: 1, paint: 1 };
  const own = {
    uNear: { value: near.texture },
    uHalf: { value: new Vector2() },
    uTan: { value: new Vector2() },
    uFrame: { value: new Camera().matrixWorld },
    uDepth: { value: depth },
    uReach: { value: new Vector2() },
    uSunV: { value: new Vector3() },
    uAway: { value: new Vector2() },
    uTaps: { value: 14 },
    uSteps: { value: 14 },
    uPicture: { value: picture.texture },
    uShadeMap: { value: shade.texture },
    uAirMap: { value: haze.texture },
    uGlow0: { value: glows[0].texture },
    uGlow1: { value: glows[1].texture },
    uGlow2: { value: glows[2].texture },
    uParts: { value: new Vector4(1, 1, 1, 1) },
  };
  const shared = { ...air.uniforms, ...own };
  const step = (fragmentShader: string, extra: Record<string, { value: unknown }> = {}) =>
    new ShaderMaterial({ uniforms: { ...shared, ...extra }, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, blending: NoBlending });
  const from = (texture: Texture) => ({ uFrom: { value: texture } });
  const steps = {
    near: step(NEAR),
    shade: step(SHADE),
    air: step(AIR),
    blurShade: step(BLUR, from(shadeRough.texture)),
    blurAir: step(BLUR, from(airRough.texture)),
    glow0: step(BRIGHT, { ...from(picture.texture), uOver: { value: 1 } }),
    glow1: step(BRIGHT, { ...from(glows[0].texture), uOver: { value: 0 } }),
    glow2: step(BRIGHT, { ...from(glows[1].texture), uOver: { value: 0 } }),
    lay: step(LAY),
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const page = new Mesh(geometry, steps.lay);
  page.frustumCulled = false;
  const table = new Scene();
  table.add(page);
  const flat = new Camera();

  let goal: Level = 3;
  let works = true;

  function fit() {
    renderer.getDrawingBufferSize(size);
    if (size.equals(drawn)) return;
    drawn.copy(size);
    picture.setSize(size.x, size.y);
    const [w, h] = [Math.ceil(size.x / 2), Math.ceil(size.y / 2)];
    for (const half of halves) half.setSize(w, h);
    own.uHalf.value.set(1 / w, 1 / h);
    glows.forEach((glow, i) => glow.setSize(Math.max(1, Math.ceil(size.x / (4 << i))), Math.max(1, Math.ceil(size.y / (4 << i)))));
  }
  function pass(material: ShaderMaterial, to: WebGLRenderTarget | null) {
    page.material = material;
    renderer.setRenderTarget(to);
    renderer.render(table, flat);
  }
  const towards = new Vector3();

  return {
    /** How much of it there is: 3 is all, 2 takes fewer steps and leaves out the glow, 1 is only the air and the paper, 0 is off. It fades over, unless `now`. */
    level(next: number, now = false) {
      goal = Math.min(3, Math.max(0, Math.round(next))) as Level;
      if (now) easeParts(parts, goal, 99);
    },
    get at(): Level {
      return goal;
    },
    /** Compiles everything, so that the first frame doesn't wait for it. */
    async warm() {
      try {
        await Promise.all(Object.values(steps).map((material) => renderer.compileAsync(new Mesh(geometry, material), flat, table)));
      } catch (error) {
        // The plain picture is complete without it.
        console.warn('The finishing pass could not be prepared.', error);
        works = false;
      }
    },
    draw(scene: Scene, camera: PerspectiveCamera, seconds: number) {
      easeParts(parts, goal, seconds);
      const on = works && (goal > 0 || parts.shade + parts.air + parts.glow + parts.paint > 0);
      air.uniforms.uAired.value = on ? parts.air : 0;
      if (!on) {
        renderer.render(scene, camera);
        return;
      }
      fit();
      air.uniforms.uSheet.value = 1;
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      air.uniforms.uSheet.value = 0;

      // Only the forest itself counts as what was drawn.
      const counts = renderer.info.autoReset;
      renderer.info.autoReset = false;
      const high = Math.tan((camera.fov * Math.PI) / 360);
      own.uTan.value.set(high * camera.aspect, high);
      own.uFrame.value = camera.matrixWorld;
      own.uReach.value.set(camera.near, camera.far);
      own.uTaps.value = LEVELS_OF_FINISH[goal].taps;
      own.uSteps.value = LEVELS_OF_FINISH[goal].steps;
      own.uSunV.value.copy(air.uniforms.uSun.value).transformDirection(camera.matrixWorldInverse);
      // Where on the screen the light comes from, far above its upper edge.
      const sun = air.uniforms.uSun.value;
      const flatLong = Math.hypot(sun.x, sun.z);
      towards.set((sun.x / flatLong) * 0.62, 1, (sun.z / flatLong) * 0.62).transformDirection(camera.matrixWorldInverse);
      const ahead = Math.max(0.05, -towards.z);
      own.uAway.value.set((towards.x / ahead / own.uTan.value.x) * 0.5 + 0.5, (towards.y / ahead / own.uTan.value.y) * 0.5 + 0.5);
      own.uParts.value.set(parts.shade, parts.air, parts.glow, parts.paint);

      pass(steps.near, near);
      if (parts.shade > 0) {
        pass(steps.shade, shadeRough);
        pass(steps.blurShade, shade);
      }
      if (parts.air > 0) {
        pass(steps.air, airRough);
        pass(steps.blurAir, haze);
      }
      if (parts.glow > 0) {
        pass(steps.glow0, glows[0]);
        pass(steps.glow1, glows[1]);
        pass(steps.glow2, glows[2]);
      }
      pass(steps.lay, null);
      renderer.info.autoReset = counts;
    },
    /** For the checks. */
    steps,
    dispose() {
      for (const target of [picture, ...halves, ...glows]) target.dispose();
      depth.dispose();
      geometry.dispose();
      for (const material of Object.values(steps)) material.dispose();
    },
  };
}
export type Finish = ReturnType<typeof createFinish>;
