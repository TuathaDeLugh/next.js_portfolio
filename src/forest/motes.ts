import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type PerspectiveCamera,
  Points,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { type Air, clamp, COMMON, createRandom, LIGHT, type Part } from './kit';

/** Light that's added to the picture can't be painted over by air(), so it has to step back from the words by itself. 0 to 1. */
const HUSH = /* glsl */ `
float hush(vec2 at) {
  float a = length(max(abs(at - uQuiet[0].xy) - uQuiet[0].zw, 0.0));
  float b = length(max(abs(at - uQuiet[1].xy) - uQuiet[1].zw, 0.0));
  return (1.0 - uCalm.a * (1.0 - smoothstep(0.0, 0.2, min(a, b) / uScreen.y))) * (1.0 - max(uVeil, uInk));
}
/** The same for a whole point, from the vertex shader. */
float hushAt(vec4 clip) { return hush((clip.xy / max(clip.w, 0.01) * 0.5 + 0.5) * uScreen); }
`;

/** Light that is added, and by its alpha also covers what's behind it. */
const GLOW = { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

/** A flat strip: x from -1 to 1 across, y from 0 to 1 along. */
function strip(rows: number) {
  const geometry = new InstancedBufferGeometry();
  const at: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    at.push(-1, i / rows, 0, 1, i / rows, 0);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setIndex(index);
  return geometry;
}
const freed = (geometry: BufferGeometry, material: ShaderMaterial) => () => {
  geometry.dispose();
  material.dispose();
};

/** Pollen and dust in the light by day, fireflies over the trees at night. They fill a box that goes wherever the eye goes. */
export function createMotes(air: Air, small: boolean): Part {
  const count = small ? 170 : 340;
  const random = createRandom(71);
  const at = new Float32Array(count * 3);
  const own = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    at.set([random(), random(), random()], i * 3);
    // Half are fireflies. Then its own rhythm, and its size.
    own.set([i % 2, random(), random()], i * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('own', new BufferAttribute(own, 3));
  const material = new ShaderMaterial({
    uniforms: air.uniforms,
    transparent: true,
    depthWrite: false,
    ...GLOW,
    vertexShader: /* glsl */ `${COMMON}${HUSH}
attribute vec3 own;
varying vec3 vGlow;
varying float vFire;
void main() {
  float fire = own.x;
  vec3 box = mix(vec3(11.0, 7.0, 11.0), vec3(26.0, 11.0, 26.0), fire);
  float t = uTime;
  // Dust sinks and is carried along. A firefly goes its own way, in loops.
  vec3 way = mix(vec3(0.11, -0.035, 0.05) * t + 0.35 * vec3(sin(t * 0.23 + own.y * 40.0), sin(t * 0.31 + own.z * 50.0) * 0.6, cos(t * 0.19 + own.y * 30.0)),
                 vec3(1.1, 0.5, 1.1) * vec3(sin(t * 0.41 * (0.6 + own.z) + own.y * 40.0), sin(t * 0.63 + own.z * 50.0), cos(t * 0.37 * (0.6 + own.y) + own.y * 30.0)) + vec3(0.1, 0.0, 0.05) * t, fire);
  // The box is pushed out ahead, where it can be seen. Fireflies keep to the tops of the trees, a little below an eye that is over them.
  vec3 ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 middle = uEye + ahead * vec3(0.33, 0.2, 0.33) * box - vec3(0.0, 2.5 * fire, 0.0);
  vec3 rel = mod(position * box + way - middle, box) - box * 0.5;
  vec3 w = middle + rel;
  // It melts away before it reaches a wall of the box, so that it can come back on the other side unseen.
  vec3 wall = 0.5 - abs(rel) / box;
  float here = smoothstep(0.0, 0.14, min(wall.x, min(wall.y, wall.z)));
  float away = distance(w, uEye);
  here *= smoothstep(0.35, 1.3, away);

  float size;
  if (fire > 0.5) {
    float turn = fract(t / (2.6 + 3.8 * own.y) + own.z * 7.0);
    float pulse = smoothstep(0.0, 0.14, turn) * smoothstep(0.7, 0.2, turn);
    vGlow = vec3(1.0, 0.81, 0.42) * (0.1 + pulse) * smoothstep(0.45, 1.0, uNight) * (1.0 - 0.6 * mistFor(w, w) * (1.0 - uAbove)) * 1.15;
    size = 0.15 + 0.15 * own.z * own.z;
  } else {
    // Dust only shows where the sun finds it, and most of all when the sun is behind it.
    float sun = mix(smoothstep(0.48, 0.72, noise((w.xz + w.y * uSun.xz * 1.4) * 0.8 + t * 0.05)), 0.55, smoothstep(36.0, 46.0, w.y));
    float against = pow(max(0.0, dot(normalize(w - uEye), uSun)), 3.0);
    float few = step(own.y, mix(1.0, 0.16, uAbove));
    vGlow = byHeight(uBeam, w.y) * (0.1 + 0.6 * sun) * (0.7 + 0.9 * against) * few * (1.0 - uNight);
    size = 0.009 + 0.014 * own.z * own.z;
  }
  vFire = fire;
  vec4 clip = projectionMatrix * viewMatrix * vec4(w, 1.0);
  float pixels = size * projectionMatrix[1][1] * uScreen.y / max(clip.w, 0.05);
  // Smaller than two pixels it can't get, so it gets fainter.
  vGlow *= here * hushAt(clip) * min(1.0, pixels * pixels / 4.0);
  gl_PointSize = clamp(pixels, 2.0, 120.0);
  gl_Position = max(vGlow.r, vGlow.b) < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : clip;
}`,
    fragmentShader: /* glsl */ `precision highp float;
varying vec3 vGlow;
varying float vFire;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  if (r > 1.0) discard;
  float soft = 1.0 - r;
  // A firefly is a small warm point in a wide faint halo. Dust is a soft round speck.
  if (vFire < 0.5) {
    gl_FragColor = vec4(vGlow * smoothstep(1.0, 0.35, r) * 0.9, 0.0);
    return;
  }
  float core = exp(-r * r * 60.0), halo = soft * soft * soft * 0.36;
  // It covers some of the blue behind it, or its yellow would turn green.
  gl_FragColor = vec4(mix(vGlow, vGlow.rrg, core * 0.55) * (core + halo), vGlow.r * min(1.0, core + halo * 0.8));
}`,
  });
  const group = new Points(geometry, material);
  group.frustumCulled = false;
  group.renderOrder = 54;
  return { group, dispose: freed(geometry, material) };
}

export interface Shaft {
  /** Where it comes in through the leaves: the middle of its top. */
  at: Vector3;
  /** Metres across at the top. It's half as wide again at the foot. */
  wide: number;
  long: number;
  /** How far it leans away from the sun, in radians. */
  lean: number;
}

/** Light that comes down through a gap in the leaves and shows in the mist. */
export function createShafts(air: Air, items: readonly Shaft[]): Part {
  const geometry = strip(10);
  const top = new Float32Array(items.length * 4);
  const own = new Float32Array(items.length * 3);
  items.forEach(({ at, wide, long, lean }, i) => {
    top.set([at.x, at.y, at.z, wide], i * 4);
    own.set([long, lean, (i * 0.618034) % 1], i * 3);
  });
  geometry.setAttribute('top', new InstancedBufferAttribute(top, 4));
  geometry.setAttribute('own', new InstancedBufferAttribute(own, 3));
  geometry.instanceCount = items.length;
  const material = new ShaderMaterial({
    uniforms: air.uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `${COMMON}
attribute vec4 top;
attribute vec3 own;
varying vec2 vAt;
varying vec3 vWorld;
varying float vSeed, vSide;
varying float vShow;
void main() {
  vec3 from = (modelMatrix * vec4(top.xyz, 1.0)).xyz;
  vec3 axis = vec3(-normalize(uSun.xz) * sin(own.y), -cos(own.y)).xzy;
  vec3 middle = from + axis * own.x * position.y;
  vec3 look = middle - uEye;
  vec3 aside = cross(axis, look);
  float off = length(aside);
  float wide = top.w * (1.0 + 0.5 * position.y);
  // The quad is wider than the light in it, so that no edge of it can ever show.
  vec3 w = middle + aside / max(off, 0.01) * position.x * wide * 0.8;
  // Too close, or looking along it, there is nothing to see but brighter mist.
  vShow = smoothstep(wide * 0.7, wide * 0.7 + 3.0, off) * smoothstep(0.2, 0.6, off / max(length(look), 0.01));
  vShow *= (1.0 - uNight) * (1.0 - uNight) * mix(0.3, 1.0, smoothstep(0.0, 14.0, w.y));
  vShow *= exp(-max(0.0, length(look) - 8.0) * uThick * 0.7);
  vAt = position.xy;
  vSeed = own.z;
  vSide = own.x / top.w;
  vWorld = w;
  gl_Position = vShow < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */ `${COMMON}${HUSH}
varying vec2 vAt;
varying vec3 vWorld;
varying float vSeed, vSide;
varying float vShow;
void main() {
  float x = vAt.x, y = vAt.y;
  // Leaves cut the light into strands. They sway with the leaves, and mist drifts down through them.
  float sway = sin(uTime * 0.11 + vSeed * 20.0) * 0.12;
  float strands = noise(vec2(x * 3.2 + vSeed * 40.0 + sway, y * 0.7 + uTime * 0.02)) * 0.65 + noise(vec2(x * 8.0 - sway * 2.0 + vSeed * 90.0, y * 0.9)) * 0.35;
  float mist = noise(vec2(x * 1.1 + vSeed * 9.0, y * vSide * 0.55 - uTime * 0.07));
  float bell = 1.0 - x * x;
  float light = bell * bell * smoothstep(0.22, 0.85, strands) * (0.55 + 0.75 * mist);
  // No straight ends: each strand starts and stops where it likes.
  float ends = smoothstep(0.0, 0.3, y - strands * 0.12) * smoothstep(1.0, 0.35, y + (strands - 0.5) * 0.3);
  gl_FragColor = vec4(byHeight(uBeam, vWorld.y + 6.0) * vec3(1.1, 1.0, 0.8) * light * ends * vShow * 0.4 * hush(gl_FragCoord.xy), 1.0);
}`,
  });
  const group = new Mesh(geometry, material);
  group.frustumCulled = false;
  group.renderOrder = 52;
  return { group, dispose: freed(geometry, material) };
}

const DROPS = 18;
const POOL = 3;
const LIFE = 1.6;

/** Water shaken from the leaves. */
export function createDrops(air: Air): Part & { burst(at: Vector3): void } {
  const geometry = strip(1);
  const random = createRandom(23);
  const from = new Float32Array(DROPS * POOL * 4);
  const own = new Float32Array(DROPS * POOL * 4);
  for (let i = 0; i < DROPS * POOL; i++) {
    const [turn, out] = [random() * Math.PI * 2, Math.sqrt(random()) * 0.55];
    from.set([Math.cos(turn) * out, random.between(-0.18, 0.22), Math.sin(turn) * out, random() * 0.3], i * 4);
    // A small push outwards, its size, and which burst it belongs to.
    own.set([Math.cos(turn) * out * 0.9, Math.sin(turn) * out * 0.9, 0.008 + 0.012 * random() ** 2, Math.floor(i / DROPS)], i * 4);
  }
  geometry.setAttribute('from', new InstancedBufferAttribute(from, 4));
  geometry.setAttribute('own', new InstancedBufferAttribute(own, 4));
  geometry.instanceCount = DROPS * POOL;
  const bursts = Array.from({ length: POOL }, () => new Vector4(0, 0, 0, -99));
  const material = new ShaderMaterial({
    uniforms: { ...air.uniforms, uBurst: { value: bursts } },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexShader: /* glsl */ `${COMMON}
uniform vec4 uBurst[${POOL}];
attribute vec4 from, own;
varying vec2 vAt;
varying vec3 vWorld;
varying float vMist, vShow;
void main() {
  vec4 burst = uBurst[int(own.w + 0.5)];
  float since = uTime - burst.w - from.w;
  vec3 fall = vec3(own.x, 0.15 - 9.8 * since, own.y);
  vec3 middle = burst.xyz + from.xyz + vec3(own.x, 0.15, own.y) * since - vec3(0.0, 4.9 * since * since, 0.0);
  // Before it falls a drop swells at the tip of its leaf.
  float grown = smoothstep(-from.w - 0.01, 0.0, since);
  if (since < 0.0) { middle = burst.xyz + from.xyz; fall = vec3(0.0, -1.0, 0.0); }
  vShow = grown * smoothstep(${LIFE.toFixed(1)}, ${(LIFE - 0.45).toFixed(2)}, uTime - burst.w) * step(0.0, uTime - burst.w);
  vec3 look = normalize(middle - uEye);
  vec3 along = fall - look * dot(fall, look);
  float fast = length(along);
  along = fast > 0.001 ? along / fast : vec3(0.0, 1.0, 0.0);
  vec3 side = cross(along, look);
  float size = own.z;
  vec3 w = middle + side * position.x * size + along * (position.y * 2.0 - 1.0) * size * (1.15 + min(fast * 0.22, 1.9));
  vAt = vec2(position.x, position.y * 2.0 - 1.0);
  vWorld = w;
  vMist = mistFor(middle, w);
  gl_Position = vShow <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
varying vec2 vAt;
varying vec3 vWorld;
varying float vMist, vShow;
void main() {
  // Round at the front, drawn out behind.
  float body = length(vec2(vAt.x * (1.35 - 0.35 * vAt.y), vAt.y));
  float inside = smoothstep(1.0, 0.82, body);
  if (inside <= 0.0) discard;
  // A drop shows the forest upside down: bright below, dark above, with one glint.
  vec3 sky = byHeight(uMist, vWorld.y + 14.0) * 1.15 + 0.06, ground = byHeight(uMist, vWorld.y - 6.0) * 0.8;
  vec3 c = mix(ground, sky, smoothstep(-0.35, 0.75, vAt.y));
  c *= 1.0 - 0.45 * smoothstep(0.55, 1.0, body);
  float glint = smoothstep(0.34, 0.05, length(vAt - vec2(0.3, -0.35)));
  c += byHeight(uBeam, vWorld.y + 8.0) * glint * 1.1;
  gl_FragColor = vec4(air(c, vMist, vWorld).rgb, inside * vShow * (0.72 + 0.28 * glint));
}`,
  });
  const group = new Mesh(geometry, material);
  group.frustumCulled = false;
  group.renderOrder = 53;
  group.visible = false;
  let next = 0;
  let last = -99;
  return {
    group,
    burst(at) {
      last = air.uniforms.uTime.value;
      bursts[next].set(at.x, at.y, at.z, last);
      next = (next + 1) % POOL;
      group.visible = true;
    },
    step({ dt }) {
      // Nothing falls while Motion is off.
      if (!dt) last = -99;
      group.visible = air.uniforms.uTime.value - last < LIFE;
    },
    dispose: freed(geometry, material),
  };
}

const TRAIL = 18;

/** One big firefly that leads the way at night, with a soft trail of where it has just been. */
export function createLantern(air: Air): Part & { set(at: Vector3, glow: number): void; star(amount: number): void } {
  // The trail is a ribbon through its last places. The head is one more quad in the same strip of the same draw call.
  const geometry = new BufferGeometry();
  const at: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < TRAIL; i++) {
    at.push(-1, i, 0, 1, i, 0);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
  }
  const head = at.length / 3;
  at.push(-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1);
  index.push(head, head + 1, head + 2, head, head + 2, head + 3);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setIndex(index);
  const past = Array.from({ length: TRAIL }, () => new Vector3());
  const uniforms = { ...air.uniforms, uPast: { value: past }, uGlow: { value: 0 }, uStar: { value: 0 }, uBeat: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    ...GLOW,
    vertexShader: /* glsl */ `${COMMON}${HUSH}
uniform vec3 uPast[${TRAIL}];
uniform float uGlow, uStar, uBeat;
varying vec2 vAt;
varying float vHead, vShow;
void main() {
  vHead = position.z;
  vec4 clip;
  if (position.z > 0.5) {
    vec4 middle = viewMatrix * vec4(uPast[0], 1.0);
    vAt = position.xy;
    middle.xy += position.xy * 0.34;
    clip = projectionMatrix * middle;
    vShow = uGlow;
  } else {
    int i = int(position.y + 0.5);
    float k = position.y / ${(TRAIL - 1).toFixed(1)};
    vec3 here = uPast[i];
    vec3 along = uPast[max(i - 1, 0)] - uPast[min(i + 1, ${TRAIL - 1})];
    vec3 look = here - uEye;
    vec3 side = cross(along, look);
    float s = length(side);
    vec3 w = here + side / max(s, 1e-4) * position.x * 0.05 * (1.0 - 0.75 * k);
    clip = projectionMatrix * viewMatrix * vec4(w, 1.0);
    vAt = vec2(position.x, k);
    // A trail that goes straight past the eye must not fill the screen.
    vShow = uGlow * (1.0 - uStar) * (1.0 - k) * (1.0 - k) * smoothstep(0.0, 0.1, s) * smoothstep(0.7, 2.0, length(look));
  }
  vShow *= hushAt(clip);
  gl_Position = vShow < 0.003 ? vec4(2.0, 2.0, 2.0, 1.0) : clip;
}`,
    fragmentShader: /* glsl */ `precision highp float;
uniform float uTime, uStar, uBeat;
varying vec2 vAt;
varying float vHead, vShow;
void main() {
  const vec3 WARM = vec3(1.0, 0.81, 0.435), HOT = vec3(1.0, 0.95, 0.78), PALE = vec3(0.93, 0.95, 0.88);
  if (vHead < 0.5) {
    float across = 1.0 - vAt.x * vAt.x;
    gl_FragColor = vec4(WARM, 0.6) * across * across * vShow * 0.55;
    return;
  }
  float r = length(vAt);
  if (r > 1.0) discard;
  float soft = 1.0 - r;
  // The firefly: its tail is the lamp, in a wide halo. Above it a small dark body and two wings that are only a blur.
  float lamp = exp(-dot(vAt, vAt) * 300.0), near = exp(-r * r * 26.0), halo = soft * soft * soft;
  vec2 b = vAt - vec2(0.03, 0.06);
  b = vec2(b.x * 0.9 + b.y * 0.43, b.y * 0.9 - b.x * 0.43);
  float body = smoothstep(1.2, 0.7, length(b / vec2(0.024 - b.y * 0.06, 0.064)));
  vec2 v = vec2(abs(b.x) - 0.088, b.y - 0.062);
  float wing = smoothstep(1.0, 0.1, length(vec2(v.x * 0.86 + v.y * 0.5, v.y * 0.86 - v.x * 0.5) / vec2(0.095, 0.034)));
  vec3 fly = WARM * (near * 0.34 + halo * 0.3) * uBeat + WARM * wing * 0.26;
  float cover = near * 0.34 + halo * 0.2 + wing * 0.2;
  fly = mix(fly, vec3(0.13, 0.085, 0.05) + WARM * 0.5 * smoothstep(0.0, -0.06, b.y), body * 0.9);
  cover = max(cover, body * 0.9);
  fly = mix(fly, HOT, lamp);
  cover = max(cover, lamp);
  // The star: four long thin points that never flicker.
  vec2 q = abs(vAt) * 1.1;
  float points = max(0.0, 1.0 - sqrt(q.x) - sqrt(q.y));
  float star = min(1.0, points * points * 2.6 + points * 0.35) * soft + exp(-r * r * 260.0) * 0.5;
  vec3 pale = PALE * (min(star, 1.0) + halo * 0.1);
  gl_FragColor = vec4(mix(fly, pale, uStar), mix(cover, min(star, 1.0), uStar)) * vShow;
}`,
  });
  const group = new Mesh(geometry, material);
  group.frustumCulled = false;
  group.renderOrder = 55;
  group.visible = false;
  const now = new Vector3();
  let started = false;
  let since = 0;
  let trail = 0;
  const gather = () => past.forEach((p) => p.copy(now));
  return {
    group,
    set(to, glow) {
      // After a jump the trail starts afresh, or it would cross the whole picture.
      if (!started || to.distanceToSquared(now) > 16) {
        now.copy(to);
        gather();
        started = true;
      }
      now.copy(to);
      past[0].copy(now);
      uniforms.uGlow.value = clamp(glow);
      group.visible = glow > 0.003;
    },
    star(amount) {
      uniforms.uStar.value = clamp(amount);
    },
    step({ time, dt }) {
      // It breathes rather than blinks: whoever leads the way shouldn't go out.
      uniforms.uBeat.value = 0.86 + 0.14 * Math.sin(time * 1.7);
      if (!dt) return gather();
      // Each place slides towards the one before it, which needs no memory and never jumps.
      const k = 1 - Math.exp(-dt * TRAIL * 1.15);
      for (let i = TRAIL - 1; i > 0; i--) past[i].lerp(past[i - 1], k);
      past[0].copy(now);
    },
    dispose: freed(geometry, material),
  };
}

const LEAVES = 14;

/**
 * Dark leaves that brush past the edges of the view during a flight, too close to be sharp. The middle of the screen always stays clear.
 * `speed` is 0 to 1, and below 0 for flying up: leaves go up the screen on the way down. `sideways` is -1 to 1, above 0 for turning or moving to the right.
 */
export function createBrush(air: Air, camera: PerspectiveCamera): Part & { set(speed: number, sideways: number): void } {
  const geometry = strip(1);
  const random = createRandom(9);
  const own = new Float32Array(LEAVES * 4);
  const turn = new Float32Array(LEAVES * 2);
  for (let i = 0; i < LEAVES; i++) {
    // Ten along the two sides and four along the top and bottom. Then where it starts, how far out it is, and how big.
    own.set([i < 10 ? i % 2 : 2 + (i % 2), (i * 0.618034) % 1, random(), random.between(0.7, 1.25)], i * 4);
    turn.set([random.between(-0.5, 0.5), random()], i * 2);
  }
  geometry.setAttribute('own', new InstancedBufferAttribute(own, 4));
  geometry.setAttribute('turn', new InstancedBufferAttribute(turn, 2));
  geometry.instanceCount = LEAVES;
  const uniforms = { ...air.uniforms, uGone: { value: new Vector4() }, uAspect: { value: 1 } };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: DoubleSide,
    vertexShader: /* glsl */ `${COMMON}
uniform vec4 uGone;
uniform float uAspect;
attribute vec4 own;
attribute vec2 turn;
varying vec2 vAt, vScreen;
varying float vShow, vSeed;
void main() {
  bool upright = own.x < 1.5;
  float side = mod(own.x, 2.0) * 2.0 - 1.0;
  float fast = upright ? uGone.z : uGone.w;
  float gone = upright ? uGone.x : uGone.y;
  // Along the edge it runs from beyond one end of the screen to beyond the other.
  float along = fract(own.y + gone * (0.8 + 0.5 * own.z)) * 4.0 - 2.0;
  float size = own.w * 1.05 * min(1.0, 0.3 + uAspect * 0.45);
  float aside = 0.92 + 0.16 * own.z;
  vec2 middle = upright ? vec2(side * aside, along) : vec2(along, side * aside);
  // It points into the picture, and bends back the way it is being left behind.
  float a = (upright ? (side > 0.0 ? 3.14159 : 0.0) : (side > 0.0 ? -1.5708 : 1.5708)) + turn.x + (upright ? -side : side) * fast * 0.5;
  vec2 q = vec2((position.y - 0.45) * size, position.x * size * 0.3);
  q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  q.x /= uAspect;
  vScreen = middle + q;
  vAt = vec2(position.x, position.y);
  vSeed = turn.y;
  vShow = smoothstep(0.02, 0.5, abs(fast)) * smoothstep(0.0, 0.25, 2.0 - abs(along));
  gl_Position = vShow <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(vScreen, 0.0, 1.0);
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
varying vec2 vAt, vScreen;
varying float vShow, vSeed;
void main() {
  // A lance-shaped leaf whose edges are far out of focus.
  float y = vAt.y, edge = pow(max(y, 0.0), 0.7);
  float reach = 0.72 * sin(3.14159 * clamp(edge, 0.0, 1.0));
  float leaf = smoothstep(reach + 0.16, reach - 0.26, abs(vAt.x)) * smoothstep(0.0, 0.16, y) * smoothstep(1.0, 0.8, y);
  // Never over the middle of the screen, whatever its shape.
  leaf *= smoothstep(0.62, 0.84, max(abs(vScreen.x), abs(vScreen.y)));
  vec3 mist = byHeight(uMist, uEye.y);
  vec3 c = mist * mix(vec3(0.3, 0.42, 0.34), vec3(0.42, 0.52, 0.36), vSeed);
  c += byHeight(uBeam, uEye.y) * (0.07 * smoothstep(0.2, 0.0, abs(vAt.x)) + 0.05 * smoothstep(-0.2, 0.6, vAt.x));
  gl_FragColor = vec4(air(c, 0.18, uEye + vec3(0.0, 0.0, -1.0)).rgb, leaf * vShow * 0.82);
}`,
  });
  const group = new Mesh(geometry, material);
  group.frustumCulled = false;
  group.renderOrder = 60;
  group.visible = false;
  const gone = uniforms.uGone.value;
  return {
    group,
    set(speed, sideways) {
      gone.z = clamp(speed, -1, 1);
      gone.w = clamp(sideways, -1, 1);
      group.visible = Math.max(Math.abs(gone.z), Math.abs(gone.w)) > 0.02;
    },
    step({ dt }) {
      gone.x = (gone.x + gone.z * dt * 0.95) % 1000;
      gone.y = (gone.y - gone.w * dt * 0.8) % 1000;
      uniforms.uAspect.value = camera.aspect;
    },
    dispose: freed(geometry, material),
  };
}
