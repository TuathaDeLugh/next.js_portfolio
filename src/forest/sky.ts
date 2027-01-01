import { BufferAttribute, BufferGeometry, Mesh, type PerspectiveCamera, ShaderMaterial } from 'three';
import { type Air, COMMON, LIGHT, type Part } from './kit';

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `vec3(${[n >> 16, (n >> 8) & 255, n & 255].map((c) => (c / 255).toFixed(4)).join(', ')})`;
};
/** The same wash at dawn, at dusk and at night. */
const wash = (name: string, dawn: string, dusk: string, night: string) => `${name} = times(${rgb(dawn)}, ${rgb(dusk)}, ${rgb(night)});`;

/**
 * Everything behind the trees, in one triangle as big as the screen. It's drawn last, so it only costs where nothing else is.
 * Above the canopy it's the sky, the far ridges and the lake of mist. Below, it's the far mist of the forest.
 */
export function createSky(air: Air, camera: PerspectiveCamera): Part {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

  const material = new ShaderMaterial({
    uniforms: { ...air.uniforms, uFrame: { value: camera.matrixWorld }, uBack: { value: camera.projectionMatrixInverse } },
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
    float hair = noise(p * vec2(1.5, 15.0) + bend * 3.0);
    float stroke = smoothstep(0.64, 0.8, body + (hair - 0.5) * 0.24) * smoothstep(0.03, 0.12, dir.y) * smoothstep(0.6, 0.3, dir.y);
    vec3 cloud = mix(mix(vRose, vTop, 0.35), vSunny, 0.35 + 0.6 * smoothstep(0.5, 0.95, near));
    c = mix(c, cloud, stroke * mix(0.6, 0.15, smoothstep(0.4, 1.0, uNight)));

    if (uNight > 0.25) {
      float seen = smoothstep(0.25, 1.0, uNight) * smoothstep(0.02, 0.3, dir.y) * (1.0 - stroke * 0.7);
      // The Milky Way: a pale river with a dark bank down its middle.
      float across = dot(dir, vec3(0.857, -0.51, 0.075));
      float river = exp(-across * across * 26.0);
      if (river > 0.02) river *= (0.25 + noise3(dir * 6.0 + 3.0)) * (1.0 - 0.75 * smoothstep(0.3, 0.7, noise3(dir * 8.0)) * exp(-across * across * 140.0));
      c += vec3(0.36, 0.52, 0.55) * river * 0.26 * seen * smoothstep(0.5, 1.0, uNight);
      c += (stars(dir, 36.0, 0.0017, 0.45 - 0.3 * river, pixel) * 0.75 + stars(dir, 9.0, 0.0042, 0.7, pixel)) * seen;
    }
    // A soft round light in the haze, not a flare.
    float disc = acos(clamp(dot(dir, low), -1.0, 1.0));
    c = mix(c, vSunny, exp(-disc * disc * 60.0) * 0.6 * day * smoothstep(0.0, 0.05, dir.y));
    c = mix(c, vec3(1.0, 0.985, 0.93), smoothstep(0.041, 0.02, disc) * 0.9 * day * smoothstep(0.01, 0.07, dir.y));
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
    c = mix(far, lake, exp(-away / 300.0));
  }

  // Far forested ridges, back to front, each a clear step darker. They stand in the mist up to their knees.
  float foot = 41.0 - uEye.y;
  if (e < 0.14 && e > foot / 430.0) {
    for (int i = 0; i < 4; i++) {
      float k = float(i);
      float away = i == 0 ? 2600.0 : i == 1 ? 1400.0 : i == 2 ? 780.0 : 430.0;
      float steep = 0.125 - 0.016 * k;
      float y = e * away - foot;
      if (y < 0.0 || y > steep * 0.72 * away + 9.0) continue;
      // The edge is read off a ring that stays where it is, so nothing swims when the eye moves.
      vec2 p = normalize(way * away + uEye.xz) * away;
      float hill = noise(p * (3.4 / away) + k * 17.0) * 0.7 + noise(p * (11.0 / away) + k * 5.0) * 0.3;
      float crowns = sqrt(abs(noise(p * 0.055 + k * 3.0) * 2.0 - 1.0)) * 6.0 + abs(noise(p * 0.21 + k) * 2.0 - 1.0) * 1.5;
      float high = (hill - 0.3) * away * steep + (crowns + 1.0) * smoothstep(0.3, 0.52, hill);
      float fuzz = pixel * away;
      float body = smoothstep(0.0, steep * 0.3 * away + 5.0, y) * smoothstep(high + fuzz, high - fuzz * 1.5, y);
      vec3 tint = mix(mix(far, vRidge, 0.2 + 0.15 * k), vSunny, warm * (0.5 - 0.06 * k));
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
  if (k < 1.0) c = below(dir, pixel);
  if (k > 0.0) c = mix(c, above(dir, pixel), k);
  // A grain finer than one step of the screen's colours, so wide washes don't show bands.
  c += (hash(gl_FragCoord.xy * 0.731) - 0.5) / 200.0;
  // In the field notes the sky is bare paper.
  gl_FragColor = air(c, uInk, uEye + dir * 40.0);
}`,
  });

  const group = new Mesh(geometry, material);
  group.frustumCulled = false;
  group.renderOrder = 50;
  return {
    group,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
