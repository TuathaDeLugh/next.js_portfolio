import { BARK_TILE } from './pictures';

/**
 * Far things fade into exactly what the sky behind them shows, so that they can't be told from it when the mist is full.
 * Without this, a trunk far below the eye would fade into the dark of the forest floor.
 */
export const FADE = /* glsl */ `
vec3 behind(vec3 world) {
  vec3 to = world - uEye;
  return uEye + to * min(1.0, 40.0 / length(to));
}
`;

const metre = (n: number) => n.toFixed(4);

/** Bark and what grows on it. Goes after LIGHT in a fragment shader. */
export const BARK = /* glsl */ `
uniform sampler2D uBark;
const vec2 TILE = vec2(${metre(BARK_TILE[0])}, ${metre(BARK_TILE[1])});
struct Wood { vec3 paint; vec3 n; float shade; };
/**
 * uv is the place on the bark in tiles, with up along v. round and along are the directions of u and v in the world.
 * kind is 0 for furrowed bark and 1 for smooth pale bark. high is 0 at the foot of the tree and 1 in the light, where all bark is paler and smoother.
 * world is where it is in still air, so the marks stay on it when it sways. damp is how much moss can live here, and open how much light there is.
 */
Wood barkAt(vec2 uv, vec3 n, vec3 round, vec3 along, float kind, float high, float damp, float open, vec3 world) {
  float away = distance(world, uEye), fine = 1.0 - smoothstep(10.0, 42.0, away);
  vec4 skin = texture2D(uBark, uv);
  float smoothly = max(kind, high * 0.75);
  float relief = mix(skin.r, skin.g, smoothly);
#ifdef RICH
  // The slope of the relief, looked up a little to the side and a little further up. Close by there's a second, finer layer.
  const float STEP = 1.0 / 420.0;
  vec4 beside = texture2D(uBark, uv + vec2(STEP, 0.0)), above = texture2D(uBark, uv + vec2(0.0, STEP));
  vec2 slope = vec2(mix(beside.r, beside.g, smoothly), mix(above.r, above.g, smoothly)) - relief;
  vec2 small = uv * vec2(3.0, 4.0) + 0.37;
  vec4 tiny = texture2D(uBark, small);
  vec2 slope2 = vec2(texture2D(uBark, small + vec2(STEP, 0.0)).g, texture2D(uBark, small + vec2(0.0, STEP)).g) - tiny.g;
  float near = 1.0 - smoothstep(4.0, 16.0, away);
  slope = slope * vec2(3.6, 2.4) + slope2 * near * 1.1;
  relief = clamp(relief + (tiny.g - 0.66) * 0.5 * near, 0.0, 1.0);
#else
  vec2 slope = vec2(0.0);
#endif
  float broad = noise3(world * vec3(0.9, 0.3, 0.9) + 7.0), mid = noise3(world * vec3(3.1, 1.6, 3.1) + 31.0);
  // Furrows are deep brown and violet, and ridges grey where the weather has been at them.
  vec3 rough = mix(vec3(0.29, 0.23, 0.215), mix(vec3(0.49, 0.40, 0.35), vec3(0.60, 0.53, 0.46), broad), smoothstep(0.08, 0.72, relief));
  vec3 pale = mix(vec3(0.50, 0.45, 0.39), vec3(0.71, 0.68, 0.59), smoothstep(0.42, 0.82, relief) * 0.72 + broad * 0.28);
  vec3 c = mix(rough, pale, smoothly);
  c *= mix(vec3(0.90, 0.81, 0.86), vec3(1.0, 1.02, 0.91), high) * (0.9 + 0.2 * mid);
  // Lichen: pale crusts, some of them grey-green and some nearly white, and a few rusty ones.
  float crust = skin.b * smoothstep(0.42, 0.66, broad * 0.45 + mid * 0.55) * (0.4 + 0.6 * smoothly);
  c = mix(c, mix(vec3(0.60, 0.69, 0.57), vec3(0.79, 0.81, 0.72), mid), min(1.0, crust * 1.15) * 0.8);
  float rust = smoothstep(0.66, 0.80, noise3(world * vec3(1.7, 1.1, 1.7) + 71.0) + (skin.a - 0.5) * 0.35) * (0.14 + 0.34 * smoothly);
  c = mix(c, vec3(0.64, 0.45, 0.33), rust);
  // Moss begins in the furrows and closes over the ridges where it's wettest.
  float patchy = noise3(world * vec3(1.3, 0.5, 1.3) + 3.0) * 0.55 + skin.a * 0.45;
  float moss = smoothstep(0.50, 0.68, patchy + damp * 0.42 - 0.12 - (relief - 0.5) * 0.16);
  vec3 velvet = mix(vec3(0.17, 0.27, 0.15), vec3(0.50, 0.57, 0.24), smoothstep(0.25, 0.8, skin.a * 0.75 + mid * 0.25 + (fine - 1.0) * 0.1));
  c = mix(c, velvet, moss * 0.9);
  float dent = mix(mix(0.42, 1.0, smoothstep(0.05, 0.6, relief)), 0.72 + 0.4 * skin.a, moss);
  dent = mix(1.0, dent, 0.35 + 0.65 * fine);
#ifdef RICH
  slope = mix(slope, (vec2(beside.a, above.a) - skin.a) * vec2(2.4, 2.0), moss) * fine;
  n = normalize(n - round * slope.x - along * slope.y);
#else
  // Cheaper: the slope between this pixel and the next.
  vec3 dx = dFdx(world), dy = dFdy(world);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1);
  vec3 tilt = sign(det) * (dFdx(dent) * r1 + dFdy(dent) * r2) * 0.02;
  n = normalize(max(abs(det), 1e-7) * n - tilt * fine);
#endif
  return Wood(c, n, clamp(open * dent, 0.0, 1.0));
}
/** Bark has no leaf to shine through it, but its edge towards the sun does catch the light. */
vec3 litWood(Wood w, vec3 world) {
  vec3 view = normalize(world - uEye);
  float rim = pow(1.0 - abs(dot(view, w.n)), 3.0) * smoothstep(-0.2, 0.7, dot(w.n, uSun)) * (1.0 - uNight * 0.6);
  return lit(w.paint, w.paint, w.n, w.shade, 0.0, world) + w.paint * byHeight(uBeam, world.y) * rim * w.shade * 0.5;
}
`;
