import { BufferAttribute, BufferGeometry, Matrix4, Mesh, type PerspectiveCamera, ShaderMaterial, Vector3, Vector4 } from 'three';
import { type Air, COMMON, LIGHT, type Part } from './kit';

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `vec3(${[n >> 16, (n >> 8) & 255, n & 255].map((c) => (c / 255).toFixed(4)).join(', ')})`;
};
/** The same wash at dawn, at dusk and at night. */
const wash = (name: string, dawn: string, dusk: string, night: string) => `${name} = times(${rgb(dawn)}, ${rgb(dusk)}, ${rgb(night)});`;

/** A direction in the sky: how far to the right of straight ahead at home, and how high. In degrees. */
const inSky = (right: number, high: number) => {
  const [a, h] = [(right * Math.PI) / 180, (high * Math.PI) / 180];
  return new Vector3(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
};
/** The Southern Cross and the two stars that point to it: right ascension and declination in degrees, and magnitude. */
const CROSS = [
  [186.65, -63.1, 0.77],
  [191.93, -59.69, 1.25],
  [187.79, -57.11, 1.63],
  [183.79, -58.75, 2.79],
  [185.34, -60.4, 3.59],
  [219.9, -60.83, -0.27],
  [210.96, -60.37, 0.61],
] as const;
/** Where those stars stand here: the cross has just risen and leans over, with its pointers below it. The fourth number is how bright each one is. */
export function southernCross(): Vector4[] {
  const star = (ra: number, dec: number) => {
    const [a, d] = [(ra * Math.PI) / 180, (dec * Math.PI) / 180];
    return new Vector3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d));
  };
  // Two frames, each with the middle of the cross, the way north and the way across. What is so in the one is so in the other.
  const frame = (middle: Vector3, pole: Vector3) => {
    const up = pole.clone().addScaledVector(middle, -pole.dot(middle)).normalize();
    return new Matrix4().makeBasis(up, new Vector3().crossVectors(middle, up), middle);
  };
  const turn = frame(inSky(2.2, 16.6), inSky(2.2 - 54, 16.6 + 30)).multiply(frame(star(187.5, -60), new Vector3(0, 0, 1)).invert());
  return CROSS.map(([ra, dec, magnitude]) => {
    const at = star(ra, dec).applyMatrix4(turn);
    return new Vector4(at.x, at.y, at.z, Math.min(1.8, 1.25 * 2.512 ** ((1.2 - magnitude) * 0.45)));
  });
}

export interface Sky extends Part {
  group: Mesh;
  /** Gets the whole sky ready with `prepare`, and then shows it in place of the part it started with. */
  complete(prepare: (whole: Mesh) => Promise<void>): Promise<void>;
}
/** Which part of it the first place needs. */
export type Outlook = 'below' | 'day' | 'night';
/** The whole sky takes a graphics driver over a second to get ready, and nobody can see all of it at once. So it starts with a part. */
const PARTS: Record<Outlook, Record<string, number>> = { below: { BELOW: 1 }, day: { ABOVE: 1 }, night: { ABOVE: 1, STARS: 1 } };

/**
 * Everything behind the trees, in one triangle as big as the screen. It's drawn last, so it only costs where nothing else is.
 * Above the canopy it's the sky, the far ridges and the lake of mist. Below, it's the far mist of the forest.
 */
export function createSky(air: Air, camera: PerspectiveCamera, first: Outlook): Sky {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

  const cross = southernCross();
  const at = (i: number) => new Vector3(cross[i].x, cross[i].y, cross[i].z);
  /** Square to the Milky Way, which runs through the cross and its pointers. */
  const river = at(2).cross(at(6)).normalize();

  const paint = (parts: Record<string, number>) => new ShaderMaterial({
    uniforms: { ...air.uniforms, uFrame: { value: camera.matrixWorld }, uBack: { value: camera.projectionMatrixInverse }, uCross: { value: cross }, uRiver: { value: river }, uMoonAt: { value: inSky(9.4, 17.4) } },
    defines: { ...parts, ...(air.quality === 'rich' ? { RICH: 1, RIDGES: 6 } : { RIDGES: 4 }) },
    depthWrite: false,
    vertexShader: /* glsl */ `${COMMON}
uniform mat4 uFrame, uBack;
varying vec3 vDir;
// The colours of the hour are the same for the whole picture, so they are mixed here, three times instead of a million.
varying vec3 vLow, vRose, vMid, vTop, vHaze, vRidge, vSunny;
vec3 times(vec3 dawn, vec3 dusk, vec3 night) {
  return uNight < 0.5 ? mix(dawn, dusk, smoothstep(0.0, 0.5, uNight)) : mix(dusk, night, smoothstep(0.5, 1.0, uNight));
}
void main() {
  vec4 v = uBack * vec4(position.xy, 1.0, 1.0);
  vDir = mat3(uFrame) * (v.xyz / v.w);
  ${wash('vLow', '#f8e9cd', '#d5976f', '#2b5660')}
  ${wash('vRose', '#f1dac8', '#b9786a', '#234c56')}
  ${wash('vMid', '#d9ddd0', '#6f7c82', '#193c47')}
  ${wash('vTop', '#a7c3c0', '#33525c', '#112c37')}
  ${wash('vRidge', '#7f9f90', '#5b5a58', '#14323b')}
  ${wash('vSunny', '#fff3d6', '#eaa678', '#5d8c94')}
  vHaze = mix(uMist[4], vLow, 0.6);
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
varying vec3 vDir;
varying vec3 vLow, vRose, vMid, vTop, vHaze, vRidge, vSunny;

/** The colour that air() gives to something that the mist has swallowed, this way and this far off. */
vec3 swallowed(vec3 dir, float y) {
  float glow = pow(max(0.0, dot(dir, uSun)), 5.0);
  return byHeight(uMist, mix(uEye.y, y, 0.6)) + byHeight(uBeam, uEye.y) * glow * 0.16 * (1.0 - uNight * 0.7);
}

/** One size of star: this many across the sky, this big. The sky is unrolled so that every star stays round. */
vec3 stars(vec3 dir, float many, float size, float rare, float pixel) {
  vec2 q = dir.xz / (1.0 + max(dir.y, 0.0)) * many;
  vec2 cell = floor(q);
  float h = hash(cell + 7.0), k = hash(cell + 31.0);
  if (h < rare) return vec3(0.0);
  vec2 off = fract(q) - 0.25 - 0.5 * vec2(hash(cell + 3.0), k);
  float bright = (h - rare) / (1.0 - rare);
  float r = max(size * (0.45 + 0.55 * bright * bright), pixel * 0.8);
  float d = length(off) / many * (1.0 + dir.y) / r;
  float twinkle = 0.78 + 0.22 * sin(uTime * (0.5 + k) + h * 400.0);
  vec3 warmth = mix(vec3(0.72, 0.88, 1.0), vec3(1.0, 0.86, 0.66), smoothstep(0.35, 0.9, k));
  return warmth * (exp(-d * d * 1.6) * (0.3 + 0.7 * bright) * twinkle);
}

const vec2 WIND = vec2(0.94, 0.34);

uniform vec4 uCross[7];
uniform vec3 uMoonAt, uRiver;
/** What's brighter than paper can be. Only the finishing pass can show it, as a soft light round it. */
vec3 hot = vec3(0.0);

/** The seas of the moon as the eye sees them: x and y on its face with north up, and how wide and high each one is. */
const vec4 SEAS[11] = vec4[11](
  vec4(0.82, 0.29, 0.07, 0.11), vec4(0.27, 0.47, 0.18, 0.18), vec4(0.51, 0.15, 0.2, 0.2), vec4(0.77, -0.13, 0.11, 0.18), vec4(0.56, -0.26, 0.09, 0.11),
  vec4(-0.23, 0.54, 0.29, 0.25), vec4(0.0, 0.83, 0.42, 0.05), vec4(-0.7, 0.2, 0.2, 0.4), vec4(-0.57, -0.41, 0.11, 0.13), vec4(-0.27, -0.36, 0.2, 0.17), vec4(-0.45, 0.08, 0.2, 0.14));

/** The moon a few days before it's full. Its colour, and in the fourth number how much of the sky it covers. */
vec4 moon(vec3 dir, float pixel) {
  const float WIDE = 0.0165;
  vec3 side = normalize(cross(uMoonAt, vec3(0.0, 1.0, 0.0))), up = cross(side, uMoonAt);
  vec2 m = vec2(dot(dir, side), dot(dir, up)) / WIDE;
  float r = length(m);
  if (r > 1.2 || dot(dir, uMoonAt) < 0.0) return vec4(0.0);
  // So near the equator it lies on its side.
  vec2 f = vec2(m.x * 0.5 - m.y * 0.866, m.x * 0.866 + m.y * 0.5);
  float rough = noise(f * 7.0 + 20.0) - 0.5, fine = noise(f * 19.0) - 0.5;
  float sea = 0.0;
  for (int i = 0; i < 11; i++) {
    vec2 o = (f - SEAS[i].xy) / SEAS[i].zw;
    sea = max(sea, smoothstep(1.25, 0.7, length(o) + rough * 0.7 + fine * 0.3));
  }
  // The young crater in the south, with its bright rays.
  vec2 t = f - vec2(-0.14, -0.68);
  float rays = smoothstep(0.75, 0.1, length(t)) * smoothstep(0.58, 0.8, noise(vec2(atan(t.y, t.x) * 3.2 + 9.0, length(t) * 2.0)));
  vec3 face = mix(vec3(0.95, 0.95, 0.86), vec3(0.66, 0.74, 0.74), sea * 0.85);
  face += (rays * 0.07 + smoothstep(0.07, 0.03, length(t)) * 0.07 + fine * 0.05 + rough * 0.04) * (1.0 - sea * 0.5);
  float deep = sqrt(max(0.0, 1.0 - r * r));
  float light = smoothstep(-0.05, 0.42, dot(vec3(f, deep), normalize(vec3(-0.72, -0.1, 0.55))) + rough * 0.06);
  return vec4(face * (0.86 + 0.14 * deep), smoothstep(1.0 + pixel / WIDE, 1.0 - pixel / WIDE, r) * light);
}

/** A few birds a long way off, going home to their trees in a loose line. */
float birds(vec3 dir, float e, float pixel) {
  // They cross from right to left in some minutes, and come back out of sight.
  float gone = fract(uTime / 190.0 + 0.36), at = 0.95 - gone * 1.9;
  float a = atan(dir.x, -dir.z) - at, h = e - 0.155 - 0.02 * sin(gone * 9.0);
  if (abs(a) > 0.1 || abs(h) > 0.05) return 0.0;
  float all = 0.0;
  for (int i = 0; i < 9; i++) {
    float k = float(i), side = i < 6 ? 1.0 : -1.0, row = i < 6 ? k : k - 5.0;
    float luck = hash(vec2(k, 4.0));
    vec2 o = vec2(a - row * 0.0125 - luck * 0.004, h - side * row * 0.0032 - (luck - 0.5) * 0.004 - 0.0012 * sin(uTime * 0.7 + k * 2.0));
    float span = 0.0046 + 0.0012 * luck;
    float w = abs(o.x) / span;
    if (w > 1.0) continue;
    // The wings bend at the wrist, and beat in turn with long glides.
    float beat = sin(uTime * 5.2 + k * 1.9) * smoothstep(-0.3, 0.5, sin(uTime * 0.6 + k * 1.3));
    float wing = span * (w * (0.85 + 0.6 * beat) - w * w * (0.7 + 0.35 * beat));
    float thick = span * mix(0.12, 0.02, w) + span * 0.13 * smoothstep(0.16, 0.0, w);
    all = max(all, smoothstep(thick + pixel * 0.8, thick - pixel * 0.3, abs(o.y - wing)));
  }
  return all * smoothstep(0.0, 0.05, gone) * smoothstep(1.0, 0.95, gone);
}

#ifdef RICH
/** Heaped cloud along the horizon, laid in with a flat brush: how much of it is here, and how much of that is in the light. */
vec2 heaps(vec2 way, float e, vec2 sun) {
  // They lie on one level, so they crowd together towards the horizon.
  float flatter = 1.0 / (e + 0.12);
  vec3 q = vec3(way * flatter * 0.82 + vec2(uTime * 0.0016, 0.0), e * 5.0);
  float bend = noise3(q * vec3(1.3, 1.3, 0.6) + 5.0) - 0.5;
  // The hairs of the brush drag each edge out sideways.
  float hair = noise3(vec3(way * 11.0 + bend, e * 170.0)) - 0.5;
  q += vec3(bend * 0.45, -bend * 0.45, bend * 0.5) + hair * 0.09;
  vec3 to = vec3(sun * 0.2 - way * 0.1, 0.16);
  float one = noise3(q) * 0.58 + noise3(q * 2.6 + 3.0) * 0.28 + noise3(q * 6.1 + 7.0) * 0.14;
  float two = noise3(q + to) * 0.58 + noise3(q * 2.6 + to * 2.0 + 3.0) * 0.28 + noise3(q * 6.1 + to * 3.0 + 7.0) * 0.14;
  float line = 0.53 + 0.2 * smoothstep(0.16, 0.42, e) + 0.12 * smoothstep(0.05, 0.0, e);
  // Light comes through where it's thin, and lies on the side that looks at the sun.
  float thin = 1.0 - smoothstep(line + 0.015, line + 0.11, one + hair * 0.03);
  return vec2(smoothstep(line, line + 0.04, one + hair * 0.05), max(smoothstep(-0.05, 0.06, one - two + hair * 0.05), thin * 0.9));
}
#endif

vec3 above(vec3 dir, float pixel) {
  float run = max(length(dir.xz), 1e-3);
  vec2 way = dir.xz / run;
  // How high above the horizon, as a slope, so that far things keep their shape.
  float e = dir.y / run;
  float day = 1.0 - smoothstep(0.0, 0.6, uNight);

  // The sun sits low behind the haze, and goes down at dusk.
  vec3 low = normalize(vec3(normalize(uSun.xz), 0.115 - uNight * 0.36)).xzy;
  float near = max(0.0, dot(normalize(vec3(way.x, dir.y * 1.5, way.y)), normalize(vec3(low.x, 0.1, low.z))));
  float warm = pow(near, 5.0) * (1.0 - uNight * 0.55);
  vec3 far = mix(vHaze, vSunny, warm * 0.75);

  vec3 c = mix(vLow, vRose, smoothstep(0.03, 0.2, dir.y));
  c = mix(c, vMid, smoothstep(0.1, 0.36, dir.y));
  c = mix(c, vTop, smoothstep(0.24, 0.85, dir.y));
  c = mix(c, vSunny, warm * smoothstep(0.55, 0.0, dir.y) * 0.8);
  c = mix(far, c, smoothstep(-0.01, 0.1, dir.y));

  if (dir.y > 0.0) {
    // A few long thin strokes of cloud, all drawn the same way by the wind.
    vec2 p = dir.xz / (dir.y + 0.2);
    p = vec2(dot(p, vec2(0.96, 0.28)), dot(p, vec2(-0.28, 0.96))) + vec2(uTime * 0.002, 0.0);
    float bend = noise(p * vec2(0.7, 0.9) + 4.0);
    float body = noise(p * vec2(0.8, 5.0) + bend * 1.3 + 11.0);
    float hair = body > 0.5 ? noise(p * vec2(1.5, 15.0) + bend * 3.0) : 0.5;
    float stroke = smoothstep(0.64, 0.8, body + (hair - 0.5) * 0.24) * smoothstep(0.03, 0.12, dir.y) * smoothstep(0.6, 0.3, dir.y);
    vec3 cloud = mix(mix(vRose, vTop, 0.35), vSunny, 0.35 + 0.6 * smoothstep(0.5, 0.95, near));
    float dark = smoothstep(0.4, 1.0, uNight);
    c = mix(c, cloud, stroke * mix(0.6, 0.15, dark));
    #ifdef RICH
      vec2 heap = heaps(way, e, normalize(low.xz));
      // Three flat tones: a cool underside, the body, and the side that the sun has reached.
      vec3 shaded = mix(mix(vRidge, vec3(0.68, 0.6, 0.66), 0.7 * day), vRose, 0.5 - 0.25 * dark), lightSide = mix(vSunny, vec3(1.0, 0.97, 0.9), 0.35 * day);
      vec3 pile = mix(shaded, mix(vRose, vLow, 0.4), smoothstep(0.05, 0.4, heap.y));
      pile = mix(pile, lightSide, smoothstep(0.55, 0.8, heap.y) * (0.45 + 0.55 * warm));
      pile = mix(pile, far, smoothstep(0.14, 0.0, e) * 0.7);
      heap.x *= mix(0.78, 0.4, dark);
      c = mix(c, pile, heap.x);
      stroke = max(stroke, heap.x * 1.2);
    #endif

    #ifdef STARS
    if (uNight > 0.25) {
      float seen = smoothstep(0.25, 1.0, uNight) * smoothstep(0.02, 0.3, dir.y) * (1.0 - stroke * 0.7);
      // The Milky Way: a pale river with a dark bank down its middle.
      float across = dot(dir, uRiver);
      float river = exp(-across * across * 26.0);
      if (river > 0.02) river *= (0.25 + noise3(dir * 6.0 + 3.0)) * (1.0 - 0.75 * smoothstep(0.3, 0.7, noise3(dir * 8.0)) * exp(-across * across * 140.0));
      c += vec3(0.4, 0.54, 0.56) * river * 0.4 * seen * smoothstep(0.5, 1.0, uNight);
      // The moon drowns the faint ones round it.
      vec3 toMoon = dir - uMoonAt;
      float moonAway = dot(toMoon, toMoon), drowned = moonAway < 0.08 ? exp(-moonAway * 60.0) : 0.0, coal = 0.0;
      seen *= 1.0 - 0.8 * drowned;
      bool here = dot(dir, uCross[1].xyz) > 0.94;
      #ifdef RICH
        if (here) {
          // Dust of the coal sack, right beside the cross.
          vec3 sack = normalize(uCross[0].xyz * 0.55 + uCross[1].xyz * 0.55 + (uCross[1].xyz - uCross[3].xyz) * 0.35);
          coal = smoothstep(0.045, 0.015, length(dir - sack) + 0.014 * (noise3(dir * 60.0) - 0.5));
          c -= vec3(0.03, 0.045, 0.045) * coal * seen;
        }
      #endif
      // Many faint stars, few bright ones, as it really is.
      c += stars(dir, 36.0, 0.0017, 0.45 - 0.3 * river, pixel) * 0.75 * seen * (1.0 - coal);
      c += stars(dir, 9.0, 0.0036, 0.74, pixel) * seen;
      #ifdef RICH
        c += stars(dir.zyx * vec3(1.0, 1.0, -1.0), 88.0, 0.0011, 0.5 - 0.38 * river, pixel) * 0.42 * seen * (1.0 - coal);
      #endif
      if (here) for (int i = 0; i < 7; i++) {
        vec3 o = dir - uCross[i].xyz;
        float d = dot(o, o), b = uCross[i].w, r = max(0.0013 + 0.0011 * b, pixel);
        if (d > r * r * 40.0) continue;
        vec3 hue = i == 2 ? vec3(1.0, 0.78, 0.6) : i == 5 ? vec3(1.0, 0.95, 0.82) : vec3(0.78, 0.9, 1.0);
        float shine = (exp(-d / (r * r) * 1.8) + 0.13 * b * exp(-d / (r * r) * 0.16)) * min(1.0, 0.45 + 0.6 * b) * (0.9 + 0.1 * sin(uTime * (1.1 + b) + b * 40.0));
        c += hue * shine * seen;
        hot += hue * shine * seen * b * 0.25;
      }
      if (drowned > 0.0) {
        float up_ = smoothstep(0.55, 1.0, uNight);
        vec4 face = moon(dir, pixel);
        c += vec3(0.2, 0.3, 0.31) * drowned * up_ * (0.35 + 0.8 * stroke) * 0.5 + vec3(0.3, 0.38, 0.37) * exp(-moonAway * 900.0) * up_ * 0.28;
        c = mix(c, face.rgb, face.a * up_ * (1.0 - 0.72 * stroke));
        hot += face.rgb * face.a * up_ * 0.25 * (1.0 - stroke);
      }
    }
    #endif
    // A soft round light in the haze, not a flare.
    float disc = acos(clamp(dot(dir, low), -1.0, 1.0));
    c = mix(c, vSunny, exp(-disc * disc * 60.0) * 0.6 * day * smoothstep(0.0, 0.05, dir.y));
    c = mix(c, vec3(1.0, 0.985, 0.93), smoothstep(0.041, 0.02, disc) * 0.9 * day * smoothstep(0.01, 0.07, dir.y));
    hot += vec3(1.0, 0.86, 0.6) * smoothstep(0.038, 0.014, disc) * 0.3 * day * smoothstep(0.02, 0.07, dir.y);
    if (day > 0.0 && abs(e - 0.155) < 0.08) c = mix(c, mix(vRidge, vec3(0.2, 0.25, 0.26), 0.6), birds(dir, e, pixel) * 0.8 * day);
  } else {
    // The lake of mist. Where this look meets its surface, in metres.
    float away = max(uEye.y - 41.0, 1.5) / max(-e, 1e-4);
    vec2 p = uEye.xz + way * away;
    vec2 q = vec2(dot(p, WIND), dot(p, vec2(-WIND.y, WIND.x)));
    vec2 to = vec2(dot(low.xz, WIND), dot(low.xz, vec2(-WIND.y, WIND.x)));
    // Straight down the look goes deeper into it, where the trees go under. It has to be the colour they end in.
    vec3 lake = swallowed(dir, mix(34.0, 41.0, smoothstep(15.0, 110.0, away)));
    // How many metres one pixel covers. What's finer than that melts away, or it would flicker.
    float covers = away * away * pixel / max(uEye.y - 41.0, 1.5);
    float broad = 1.0 / (1.0 + covers * covers * 0.01);
    float fine = 1.0 / (1.0 + covers * covers * 0.6);
    // Swells, brighter on the side that looks towards the sun.
    vec2 s = q * vec2(0.014, 0.034) + vec2(uTime * 0.006, uTime * 0.002);
    float swell = noise(s);
    float side = swell - noise(s + to * vec2(0.3, 0.45));
    vec2 f = q * vec2(0.04, 0.12) + swell * 2.4 + vec2(uTime * 0.016, 0.0);
    float curl = noise(f);
    float edge = curl - noise(f + to * 0.45);
    float light = side * 1.5 * broad + edge * 0.6 * fine;
    // Thin streaks that drift a little higher up, so they slide over the swells when the eye moves.
    vec2 over = q * 0.72 + uEye.xz * 0.28;
    float streak = smoothstep(0.52, 0.86, noise(over * vec2(0.016, 0.15) + swell * 1.5 + vec2(uTime * 0.012, 3.0))) * mix(fine, broad, 0.3);
    lake = mix(lake, mix(byHeight(uMist, 33.0), vRidge, 0.35), clamp(0.16 * broad * (1.0 - swell) - light * 0.85, 0.0, 0.5) * smoothstep(8.0, 60.0, away));
    lake = mix(lake, vSunny, clamp(light * 0.85, 0.0, 0.7) * (0.6 + 0.4 * warm));
    lake = mix(lake, far, streak * 0.7);
    // Far off a river winds through the trees. The mist is thin over it, and it has the colour of the sky it lies under.
    if (away > 120.0 && p.y < 0.0) {
      float bed = 95.0 + 88.0 * sin(p.y * 0.0062 + 0.9) + 34.0 * sin(p.y * 0.0171) - p.y * 0.16;
      float off = (p.x - bed) / sqrt(1.0 + pow(0.55 * cos(p.y * 0.0062 + 0.9) + 0.58 * cos(p.y * 0.0171), 2.0)), fuzz_ = covers + 1.5;
      float water = smoothstep(17.0 + fuzz_, 17.0 - fuzz_, abs(off)), bank = smoothstep(46.0, 19.0, abs(off)) * (1.0 - water);
      float there = smoothstep(150.0, 260.0, away) * exp(-away / 1500.0) * smoothstep(0.0, -60.0, p.y);
      lake = mix(lake, mix(vRidge, far, 0.35), bank * 0.5 * there);
      lake = mix(lake, mix(mix(vMid, vSunny, 0.4 + 0.6 * warm), vec3(1.0, 0.98, 0.93), 0.35 * day), water * there);
      c = mix(far, lake, exp(-away / mix(300.0, 900.0, max(water, bank * 0.6) * there)));
    } else c = mix(far, lake, exp(-away / 300.0));
  }

  // Far forested ridges, back to front, each a clear step darker. They stand in the mist up to their knees.
  float foot = 41.0 - uEye.y;
  if (e < 0.14 && e > foot / 430.0) {
    for (int i = 0; i < RIDGES; i++) {
      #ifdef RICH
        float k = float(i) * 0.6;
        float away = i == 0 ? 4300.0 : i == 1 ? 2900.0 : i == 2 ? 1900.0 : i == 3 ? 1250.0 : i == 4 ? 760.0 : 440.0;
      #else
        float k = float(i);
        float away = i == 0 ? 2600.0 : i == 1 ? 1400.0 : i == 2 ? 780.0 : 430.0;
      #endif
      float steep = 0.125 - 0.016 * k;
      float y = e * away - foot;
      if (y < 0.0 || y > steep * 0.72 * away + 9.0) continue;
      // The edge is read off a ring that stays where it is, so nothing swims when the eye moves.
      vec2 p = normalize(way * away + uEye.xz) * away;
      float hill = noise(p * (3.4 / away) + k * 17.0) * 0.7 + noise(p * (11.0 / away) + k * 5.0) * 0.3;
      if (y > (hill - 0.3) * away * steep + 9.0) continue;
      float crowns = sqrt(abs(noise(p * 0.055 + k * 3.0) * 2.0 - 1.0)) * 6.0 + abs(noise(p * 0.21 + k) * 2.0 - 1.0) * 1.5;
      float high = (hill - 0.3) * away * steep + (crowns + 1.0) * smoothstep(0.3, 0.52, hill);
      float fuzz = pixel * away;
      if (y > high + fuzz) continue;
      // Mist fills the valley in front of it, higher in one place than in another.
      float fill = noise(p * (4.6 / away) + vec2(uTime * 0.004, k * 9.0));
      float body = smoothstep(0.0, steep * (0.1 + 0.42 * fill) * away + 5.0, y) * smoothstep(high + fuzz, high - fuzz * 1.5, y);
      vec3 tint = mix(mix(far, vRidge, 0.28 + 0.17 * k), vSunny, warm * (0.42 - 0.07 * k));
      // Spurs run down from the crest and slant as they go. Each has a side that the sun finds and a side that it doesn't.
      float down = max(high - y, 0.0) / away;
      vec2 spur = p * (15.0 / away) + vec2(way.y, -way.x) * down * 42.0 + k * 11.0;
      float flank = noise(spur) - noise(spur + normalize(low.xz) * 0.42);
      flank = (smoothstep(0.02, 0.16, flank) - smoothstep(-0.02, -0.16, flank)) * smoothstep(0.0, 0.006, down);
      #ifdef RICH
        vec2 rill = p * (41.0 / away) + vec2(way.y, -way.x) * down * 95.0;
        float small_ = noise(rill) - noise(rill + normalize(low.xz) * 0.42);
        flank += 0.45 * (smoothstep(0.03, 0.2, small_) - smoothstep(-0.03, -0.2, small_)) * smoothstep(0.0, 0.004, down);
      #endif
      tint = mix(tint, vSunny, max(flank, 0.0) * (0.2 + 0.25 * warm) * (1.0 - 0.6 * uNight));
      tint = mix(tint, vRidge * 0.82, max(-flank, 0.0) * (0.12 + 0.07 * k));
      c = mix(c, tint, body);
    }
  }
  // The tallest trees nearby come up through the mist one by one.
  if (e < 0.12 && e > foot / 120.0) {
    for (int i = 0; i < 2; i++) {
      float k = float(i);
      float away = i == 0 ? 225.0 : 120.0;
      float y = e * away - foot;
      if (y < 0.0 || y > 16.0) continue;
      vec2 p = way * away + uEye.xz;
      float many = i == 0 ? 141.0 : 75.0;
      float turn = (atan(p.x, -p.y) / 6.28318 + 0.5) * many;
      // They stand in groups, with open mist between.
      float cluster = noise(vec2(turn * 0.3, k * 7.0 + 2.0)) - 0.5;
      // Round clumps of leaves, with clefts between them.
      float leaves = sqrt(abs(noise(vec2(turn * 4.4 + y * 0.28, y * 0.5 - turn * 1.3 + k)) * 2.0 - 1.0)) + 0.4 * sqrt(abs(noise(vec2(turn * 12.0 - y * 0.7, y * 1.3 + turn * 5.0)) * 2.0 - 1.0));
      float body = 0.0;
      for (float j = -1.0; j < 1.5; j++) {
        float tree = mod(floor(turn) + j + many, many);
        // The ring closes behind the first picture. No tree stands across that line.
        if (tree < 1.0 || tree > many - 2.0) continue;
        float h = hash(vec2(tree, k + 2.0)), w = hash(vec2(tree, k + 9.0));
        // Metres to the side of its trunk, and up from the middle of its crown.
        float x = (fract(turn) - 0.5 - j - (w - 0.5) * 0.6) * 10.0;
        float wide = 3.6 + 2.6 * w + 2.0 * h * h;
        float up = y - (h * h * h * 11.0 - 4.4 + cluster * 16.0);
        vec2 o = vec2(x / wide, up / (wide * (up > 0.0 ? 0.62 : 0.3)));
        float r = length(o);
        float crown = min((1.0 - r) * wide * 0.5 + (leaves - 0.9) * 1.4, (1.16 - r) * wide);
        float stem = 0.32 + 0.5 * smoothstep(-3.0, -0.5, up) - abs(x + up * 0.08 * (w - 0.5));
        float fuzz = pixel * away * 1.2;
        body = max(body, smoothstep(-fuzz, fuzz, up < 0.0 ? max(crown, stem) : crown));
      }
      vec3 tint = mix(mix(far, vRidge, 0.66 + 0.12 * k), vSunny, warm * 0.3);
      c = mix(c, tint, body * smoothstep(0.0, 5.0, y));
    }
  }
  return c;
}

vec3 below(vec3 dir, float pixel) {
  float run = max(length(dir.xz), 1e-3);
  vec2 way = dir.xz / run;
  float e = dir.y / run;
  vec3 c = swallowed(dir, uEye.y + dir.y * 40.0);
  vec3 dark = c * 0.8;
  // Two rows of trunks that the mist has almost swallowed.
  for (int i = 0; i < 2; i++) {
    float away = i == 0 ? 52.0 : 30.0;
    float many = i == 0 ? 78.0 : 38.0;
    vec2 p = way * away + uEye.xz;
    float y = uEye.y + e * away;
    if (y > 42.0 || y < -4.0) continue;
    float turn = atan(p.x, -p.y) / 6.28318 + 0.5;
    float cell = floor(turn * many);
    float h = hash(vec2(cell, 3.0 + float(i)));
    float off = (fract(turn * many) - 0.3 - 0.4 * hash(vec2(cell, 9.0))) * 6.28318 * away / many;
    off += sin(y * 0.16 + h * 20.0) * 0.14 + (h - 0.7) * y * 0.02;
    float wide = (0.16 + 0.5 * h * h) * (1.0 + 0.9 * exp(-max(y, 0.0) * 0.45));
    float trunk = smoothstep(wide + 0.22, wide - 0.1, abs(off)) * step(0.3, h);
    trunk *= smoothstep(41.0, 27.0, y) * smoothstep(-4.0, 2.0, y);
    c = mix(c, dark, trunk * (i == 0 ? 0.3 : 0.5));
  }
  // Looking up: bits of bright sky between the leaves, too far off to be sharp.
  if (dir.y > 0.22) {
    vec2 q = dir.xz / (1.0 + dir.y) + uEye.xz * 0.014;
    float gaps = smoothstep(0.3, 0.7, noise(q * 5.5 + 20.0)) * smoothstep(0.22, 0.75, dir.y);
    float spots = 0.0;
    for (int i = 0; i < 2; i++) {
      vec2 g = q * (i == 0 ? 17.0 : 31.0) + float(i) * 5.3;
      vec2 cell = floor(g);
      float h = hash(cell + 2.0), w = hash(cell + 41.0);
      vec2 off = fract(g) - 0.5 - 0.16 * vec2(sin(uTime * 0.13 + h * 30.0), cos(uTime * 0.1 + w * 30.0));
      float wide = 0.14 + 0.24 * w;
      spots += smoothstep(wide, wide * 0.25, length(off)) * smoothstep(0.2, 0.8, h) * (i == 0 ? 0.6 : 0.45);
    }
    c = mix(c, byHeight(uBeam, 48.0), min(spots, 0.8) * gaps * (0.55 - 0.4 * uNight));
  }
  return c;
}

void main() {
  vec3 dir = normalize(vDir);
  float pixel = length(fwidth(dir)) * 0.7;
  vec3 c = vec3(0.0);
  // Diving into the lake, the mist closes over the ridges first and over the sky last.
  float k = smoothstep(0.0, 1.0, clamp(uAbove * 1.6 - 0.6 * smoothstep(0.6, -0.1, dir.y), 0.0, 1.0));
  #if defined(ABOVE) && defined(BELOW)
    if (k < 1.0) c = below(dir, pixel);
    if (k > 0.0) c = mix(c, above(dir, pixel), k);
  #elif defined(ABOVE)
    c = above(dir, pixel);
  #else
    c = below(dir, pixel);
  #endif
  // A grain finer than one step of the screen's colours, so wide washes don't show bands.
  c += (hash(gl_FragCoord.xy * 0.731) - 0.5) / 200.0;
  // In the field notes the sky is bare paper.
  gl_FragColor = air(c, uInk, uEye + dir * 40.0);
  #ifdef RICH
    gl_FragColor.rgb += hot * k * (1.0 - max(uVeil, uInk)) * (1.0 - calmHere());
  #endif
}`,
  });

  const meshOf = (parts: Record<string, number>) => {
    const mesh = new Mesh(geometry, paint(parts));
    mesh.frustumCulled = false;
    mesh.renderOrder = 50;
    return mesh;
  };
  const group = meshOf(PARTS[first]);
  let gone = false;
  return {
    group,
    async complete(prepare) {
      const whole = meshOf({ ...PARTS.below, ...PARTS.night });
      await prepare(whole);
      if (gone) return whole.material.dispose();
      const part = group.material;
      group.material = whole.material;
      part.dispose();
    },
    dispose() {
      gone = true;
      geometry.dispose();
      group.material.dispose();
    },
  };
}
