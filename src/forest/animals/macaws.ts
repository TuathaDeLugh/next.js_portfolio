import { InstancedBufferAttribute, InstancedMesh, Matrix4, Sphere, Vector3 } from 'three';
import { type Air, clamp, createPaint, createRandom, type Creature, type Frame, mix, smooth } from '../kit';
import { createShy, keepApart, type School } from '../shy';
import { type Corner, createSkin } from './toucan';

type V3 = readonly [number, number, number];
type V4 = readonly [number, number, number, number];

/** They're drawn half as large again as life, so that they still read as macaws a long way off. */
const SIZE = 1.5;
/** Metres a second, and wingbeats a second. */
const PACE = 7.4;
const BEAT = 3.3;
/** They appear and vanish this far beyond the ends of the span, and turn back from the pointer less far than that. */
const EDGE = 5;
/** How far the second of a pair flies behind, beside and above the first. */
const BEHIND = 1.25;
const BESIDE = 1.75;
const ABOVE = 0.3;
/** Room between the lanes of two pairs. */
const LANE = 3.3;

/** The bird from the side, from tail to face, life size. Middle (x, y), then how far its back, its belly and its sides are from there. */
const PROFILE: readonly V5[] = [
  [-0.185, 0.003, 0.007, 0.007, 0.012],
  [-0.14, 0.004, 0.023, 0.023, 0.03],
  [-0.085, 0.001, 0.039, 0.042, 0.045],
  [-0.015, -0.004, 0.05, 0.057, 0.057],
  [0.055, -0.003, 0.05, 0.057, 0.056],
  [0.105, 0.004, 0.044, 0.047, 0.047],
  [0.145, 0.012, 0.04, 0.041, 0.041],
  [0.18, 0.019, 0.0405, 0.041, 0.039],
  [0.208, 0.019, 0.036, 0.038, 0.032],
  [0.231, 0.013, 0.019, 0.024, 0.016],
];
type V5 = readonly [number, number, number, number, number];
const LAST = PROFILE.length - 1;

function profile(t: number, which: number) {
  const i = Math.min(LAST - 1, Math.floor(clamp(t, 0, LAST)));
  const f = clamp(t, 0, LAST) - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((j) => PROFILE[clamp(i + j, 0, LAST)][which]);
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

const [BODY, COVERTS, QUILL, TAIL, UPPER, LOWER] = [0, 1, 2, 3, 4, 5];
/** Where the wing leaves the body, and how long it is from there. */
const ROOT = 0.034;
const WING = 0.5;
/** How far back the small feathers reach. */
const COVER = 0.6;
/** The front edge of the spread wing: how far forward it is at each distance from the middle. The bend is the wrist. */
const FRONT: readonly (readonly [number, number])[] = [[0.02, 0.058], [0.06, 0.076], [0.12, 0.1], [0.19, 0.113], [0.25, 0.1], [0.33, 0.062], [0.42, 0.008], [0.54, -0.07]];
const frontAt = (z: number) => {
  const i = clamp(FRONT.findIndex(([at]) => at > z) - 1, 0, FRONT.length - 2);
  const [[a, b], [c, d]] = [FRONT[i], FRONT[i + 1]];
  return mix(b, d, smooth(0, 1, 0.15 + (0.7 * (z - a)) / (c - a)) * 0.35 + clamp((z - a) / (c - a)) * 0.65);
};

/** `own` is (how far out on the wing, which side, how far back in the tail, 0). */
function macawShape() {
  const skin = createSkin();
  const out = new Vector3();
  const [rows, sides] = [14, 10];
  const t = (i: number) => (i / rows) * LAST;
  skin.sheet(
    Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: sides }, (_, s): Corner => {
        const round = (s / sides) * Math.PI * 2;
        const c = Math.cos(round);
        const back = Math.max(0, -0.1 - profile(t(i), 0));
        return {
          at: [profile(t(i), 0), profile(t(i), 1) + c * profile(t(i), c > 0 ? 2 : 3), Math.sin(round) * profile(t(i), 4)],
          own: [0, 0, back * 0.5, 0],
          look: [BODY, t(i), c, 0],
        };
      }),
    ),
    true,
    (p, i) => out.set(0, p.y - profile(t(i), 1), p.z),
  );

  // The bill: deep, pale and hooked above, small and black below.
  const tube = (kind: number, path: readonly (readonly [number, number, number, number])[], round: number) =>
    skin.tube(path.map(([x, y, wide, high], i) => ({ at: [x, y, 0] as V3, wide: high, high: wide, own: [0, 0, 0, 0] as V4, look: [kind, i / (path.length - 1), 0, 0] as V4 })), round, [0, 0, 1]);
  tube(UPPER, [[0.212, 0.013, 0.019, 0.024], [0.235, 0.013, 0.018, 0.025], [0.2535, 0.002, 0.0145, 0.0225], [0.263, -0.016, 0.0095, 0.0155], [0.262, -0.034, 0.0045, 0.0075], [0.256, -0.046, 0.0004, 0.0004]], 7);
  tube(LOWER, [[0.208, -0.012, 0.0155, 0.014], [0.23, -0.0195, 0.0135, 0.0135], [0.2465, -0.02, 0.006, 0.008], [0.251, -0.016, 0.001, 0.001]], 6);

  const up = new Vector3(0, 1, 0);
  const wingY = (z: number, x: number) => 0.022 + 0.012 * smooth(0.02, 0.12, z) - 0.35 * (x - 0.05) * (x - 0.05);
  for (const side of [1, -1]) {
    // The arm and its small feathers. It's rooted a little inside the body.
    const long = 9;
    skin.sheet(
      Array.from({ length: long + 1 }, (_, i) => {
        const z = mix(0.02, 0.37, Math.pow(i / long, 0.95));
        const front = frontAt(z);
        const deep = mix(0.2 * COVER, 0.05, smooth(0.16, 0.37, z));
        return [0, 0.16, 0.55, 1].map((c): Corner => {
          const x = front - deep * c - 0.008 * smooth(0.05, 0.02, z);
          const thick = 0.0085 * Math.sin(Math.PI * Math.min(1, 0.12 + c)) * (1 - z * 1.6);
          return { at: [x, wingY(z, x) + thick + 0.0025, z * side], own: [Math.max(0, z - ROOT), side, 0, 0], look: [COVERTS, z / 0.37, c, side] };
        });
      }),
      false,
      () => up,
    );
    // The long feathers: eight on the arm, nine that fan out from the hand.
    for (let f = 0; f < 17; f++) {
      const arm = f < 8;
      const k = arm ? f / 7 : (f - 8) / 8;
      const root = arm ? mix(0.04, 0.19, k) : mix(0.205, 0.315, k);
      const from: [number, number] = [frontAt(root) - (arm ? 0.075 : mix(0.055, 0.012, k)), root];
      const fan = Math.pow(k, 1.25);
      const to: [number, number] = arm ? [mix(-0.118, -0.137, k), mix(0.045, 0.245, k)] : [-0.139 + 0.016 * k + 0.078 * Math.pow(k, 4), mix(0.275, 0.53, fan) - 0.012 * Math.pow(k, 8)];
      const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
      const far = Math.hypot(dx, dz);
      const [ax, az] = [-dz / far, dx / far];
      const wide = arm ? 0.0165 : mix(0.0165, 0.0135, k);
      skin.sheet(
        [0, 0.45, 0.82, 1].map((u) =>
          [-1, 1].map((w): Corner => {
            const half = wide * [0.75, 1, 0.92, 0.3][u === 0 ? 0 : u === 0.45 ? 1 : u === 0.82 ? 2 : 3];
            const x = from[0] + dx * u + ax * w * half;
            const z = Math.max(0.012, from[1] + dz * u + az * w * half);
            // Each lies a little over the next, like slates.
            return { at: [x, wingY(z, x) - 0.001 * w - 0.0008, z * side], own: [Math.max(0, z - ROOT), side, 0, 0], look: [QUILL, u, w, arm ? k * 0.45 : 0.5 + k * 0.5] };
          }),
        ),
        false,
        () => up,
      );
    }
  }

  // The tail: the middle pair is far longer than the rest.
  const lengths = [0.5, 0.4, 0.31, 0.235, 0.17];
  for (let f = 9; f >= 0; f--) {
    const pair = Math.floor(f / 2);
    const side = f % 2 ? 1 : -1;
    const long = lengths[pair];
    skin.sheet(
      [0, 0.3, 0.6, 0.85, 1].map((u) =>
        [-1, 1].map((w): Corner => {
          const half = mix(0.0135, 0.0095, u) * (u === 1 ? 0.25 : u > 0.8 ? 0.8 : 1);
          const d = u * long;
          const z = side * (0.0045 + pair * 0.0052 + d * (0.006 + pair * 0.035)) + w * half;
          return { at: [-0.15 - d, 0.008 - pair * 0.002 - Math.abs(z) * 0.12 - d * 0.02, z], own: [0, 0, 0.02 + d, 0], look: [TAIL, u, w, pair / 4] };
        }),
      ),
      false,
      () => up,
    );
  }
  return skin.build();
}

const DECLARE = 'varying vec4 vB;';
const ATTRIBUTES = /* glsl */ `
attribute vec4 a, b;
/** Where the wings are in their beat, how wide they beat, how the tail swings sideways, and how much the bird is gliding. */
attribute vec4 fly;
`;

const BEND = /* glsl */ `
vB = b;
if (a.y != 0.0) {
  // 1 is the top of the stroke and -1 the bottom. Going up, the hand folds back a little.
  float beat = fly.x, wide = fly.y;
  float d = a.x / ${WING.toFixed(2)};
  float fold = smoothstep(-0.1, 1.0, -sin(beat - 0.3)) * (1.0 - fly.w) * wide * 1.5;
  float hand = max(0.0, d - 0.34);
  float reach = a.x * (1.0 - 0.16 * fold * smoothstep(0.3, 1.0, d));
  // The wing bends all the way along, and its tip comes after its root.
  float y = 0.0, z = 0.0, angle = 0.0;
  for (int i = 0; i < 5; i++) {
    float s = d * (float(i) + 0.5) / 5.0;
    float bend = smoothstep(0.15, 1.0, s);
    angle = wide * (0.62 * cos(beat) + 0.72 * bend * cos(beat - 1.05)) + 0.06 + 0.05 * fly.w - 0.12 * bend * bend;
    y += sin(angle) * reach / 5.0;
    z += cos(angle) * reach / 5.0;
  }
  // The front edge leads on the way down, and the long feathers give behind it.
  float twist = -0.62 * d * sin(beat - 0.5) * wide;
  float chord = p.x - 0.075;
  p.x -= hand * fold * 0.13 + 0.03 * fold * d;
  float over = p.y - 0.03;
  p.y = 0.03 + y + over * cos(angle) + chord * twist;
  p.z = a.y * (min(abs(position.z), ${ROOT}) + z - over * sin(angle));
  n = normalize(vec3(n.x - twist, n.y * cos(angle), n.z * cos(angle) - a.y * sin(angle)));
}
// The tail streams behind and answers every beat.
float trail = a.z;
p.y += trail * trail * 0.42 * sin(fly.x - 1.2 - trail * 7.0) * fly.y - trail * trail * 0.12;
p.z += trail * trail * fly.z;
n.x += trail * 0.4 * sin(fly.x - 1.2 - trail * 7.0) * fly.y;
`;

const PAINT = /* glsl */ `
float kind = floor(vB.x + 0.5);
bool above = gl_FrontFacing;
// Darker than they look, since there's a great deal of light up there.
vec3 scarlet = vec3(0.66, 0.095, 0.055), yellow = vec3(0.82, 0.60, 0.10), azure = vec3(0.15, 0.37, 0.60), deep = vec3(0.075, 0.165, 0.41);
float fuzz = noise3(vLocal * 130.0) - 0.5;
base = scarlet;
through = vec3(0.0);
leafy = 0.0;
if (kind < 0.5) {
  float t = vB.y, c = vB.z;
  base = scarlet * (1.0 + 0.22 * fuzz);
  // Pale blue on the rump and round the root of the tail.
  float rump = smoothstep(2.75, 2.35, t + fuzz * 0.7 - 0.5 * smoothstep(-0.1, 0.5, c) + 1.2 * smoothstep(0.1, -0.5, c));
  base = mix(base, vec3(0.24, 0.49, 0.68) * (1.0 + 0.25 * fuzz), rump);
  // The bare face.
  vec2 off = vLocal.xy - vec2(0.212, 0.010);
  off /= vec2(off.x < 0.0 ? 0.026 : 0.05, off.y < 0.0 ? 0.027 : 0.0245);
  float face = (1.0 - smoothstep(0.80, 1.04, length(off) + fuzz * 0.16)) * smoothstep(0.010, 0.017, abs(vLocal.z));
  // Fine lines of small red feathers cross it below the eye.
  float lines = smoothstep(0.35, 0.5, abs(fract((vLocal.y + 0.25 * vLocal.x) * 130.0) - 0.5)) * smoothstep(0.014, 0.006, vLocal.y);
  base = mix(base, mix(vec3(0.80, 0.74, 0.68), scarlet, lines * 0.5), face);
  float eye = distance(vLocal.xy, vec2(0.2065, 0.0245));
  base = mix(base, vec3(0.72, 0.62, 0.30), (1.0 - smoothstep(0.0054, 0.0066, eye)) * face);
  base = mix(base, vec3(0.03), (1.0 - smoothstep(0.0034, 0.0042, eye)) * face);
  // The belly lies in its own shade.
  shade = 0.72 + 0.28 * smoothstep(-0.7, 0.3, c);
} else if (kind < 1.5) {
  float s = vB.y, c = vB.z;
  float scallop = 0.035 * abs(sin(s * 33.0)) + fuzz * 0.05;
  if (above) {
    float hand = smoothstep(0.60, 0.82, s + fuzz * 0.06);
    base = mix(scarlet, yellow, smoothstep(0.36, 0.42, c + scallop));
    base = mix(base, mix(vec3(0.25, 0.58, 0.42), azure, 0.45), smoothstep(0.91, 0.97, c + scallop));
    base = mix(base, azure * 0.9, hand * smoothstep(0.24, 0.34, c + scallop));
  } else base = scarlet * 1.02;
  base *= 1.0 + 0.25 * fuzz;
  through = scarlet * 0.6;
  leafy = 0.3;
} else if (kind < 2.5) {
  float u = vB.y, w = vB.z, k = vB.w;
  float shaft = 1.0 - smoothstep(0.0, 0.16, abs(w + 0.25));
  if (above) {
    base = mix(azure, deep, smoothstep(0.25, 0.95, u + 0.25 * k));
    base *= 0.84 + 0.26 * smoothstep(1.0, 0.45, abs(w)) - 0.14 * shaft;
  } else {
    // From below the long feathers are a dull, coppery red.
    base = mix(vec3(0.58, 0.19, 0.11), vec3(0.37, 0.18, 0.20), smoothstep(0.35, 1.0, u));
    base *= 0.86 + 0.24 * smoothstep(1.0, 0.4, abs(w)) + 0.15 * shaft;
  }
  through = above ? vec3(0.16, 0.24, 0.42) : vec3(0.62, 0.20, 0.13);
  leafy = 0.8;
} else if (kind < 3.5) {
  float u = vB.y, pair = vB.w;
  vec3 sky = vec3(0.19, 0.43, 0.66);
  base = mix(scarlet, sky, smoothstep(0.35, 0.9, pair + 0.25 * u));
  base = mix(base, sky, smoothstep(0.80, 0.98, u) * 0.85);
  if (!above) base = mix(base, vec3(0.66, 0.16, 0.10), 0.72);
  base *= 0.84 + 0.24 * smoothstep(1.0, 0.3, abs(vB.z));
  through = mix(base, scarlet, 0.5);
  leafy = 0.6;
} else if (kind < 4.5) {
  base = mix(vec3(0.80, 0.74, 0.63), vec3(0.15, 0.13, 0.13), smoothstep(0.74, 0.95, vB.y));
  base = mix(base, vec3(0.1), smoothstep(-0.004, -0.009, vLocal.y) * smoothstep(0.4, 0.15, vB.y));
} else base = vec3(0.085, 0.08, 0.085);
`;

interface Pair {
  /** Its own lane within the flock, and how far behind the first pair it is. */
  y: number;
  z: number;
  lag: number;
  /** Where the second bird flies: on the left or on the right. */
  hand: number;
  phase: number;
}

/** Scarlet macaws that cross the sky in pairs, along x, and come back another way. The origin is the middle of their way. */
export function createMacaws(air: Air, { count, seed, span }: { count: number; seed: number; span: number }): Creature {
  const random = createRandom(seed);
  const half = span / 2;
  const shy = createShy(count, 0.7);
  const school: School = { ...shy, reach: new Float32Array(count).fill(0.68), slim: 1, widest: 0.68, fresh: false };
  const geometry = macawShape();
  const fly = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geometry.setAttribute('fly', fly);
  const mesh = new InstancedMesh(geometry, createPaint(air, { declare: DECLARE, attributes: ATTRIBUTES, bend: BEND, paint: PAINT }), count);
  mesh.boundingSphere = new Sphere(new Vector3(), Math.hypot(half + 12, 16));

  const birds = Array.from({ length: count }, (_, i) => ({
    away: true,
    /** Which way it flies, and how it leans into a turn. */
    way: new Vector3(1, 0, 0),
    roll: 0,
    swing: 0,
    beat: random.between(0, 6.28),
    rate: random.between(0.95, 1.06),
    wide: 0.6,
    glide: 0,
    /** Seconds until it holds its wings still for a moment, or beats them again. */
    hold: random.between(2, 9),
    gliding: false,
    /** How excited it is, and for how much longer it climbs away from a click. */
    fuss: 0,
    jink: 0,
    body: { x: 0, y: 0, z: 0, r: 0 },
    pair: i >> 1,
    second: i % 2,
  }));
  type Bird = (typeof birds)[number];

  const pairs: Pair[] = Array.from({ length: Math.ceil(count / 2) }, () => ({ y: 0, z: 0, lag: 0, hand: 1, phase: 0 }));
  /** This crossing: which way, how high, how far off, and how it slants and curves. */
  const crossing = { way: 1, y: 0, z: 0, climb: 0, slant: 0, sag: 0, bow: 0 };
  /** How far the first pair has come along x, counted from the middle. */
  let gone = 0;
  let clock = 0;
  let pause = 0;

  const plan = () => {
    crossing.way = gone === 0 ? (random() < 0.5 ? 1 : -1) : random() < 0.75 ? -crossing.way : crossing.way;
    crossing.y = random.between(-1.6, 1.6);
    crossing.z = random.between(-3, 3);
    crossing.climb = random.between(-0.035, 0.045);
    crossing.slant = random.between(-0.17, 0.17);
    crossing.sag = random.between(-1.6, 1.6);
    crossing.bow = random.between(-4.5, 4.5);
    // Every pair has a lane, so no two ever meet. Who flies in which changes each time.
    const lanes = pairs.map((_, i) => i - (pairs.length - 1) / 2);
    let lag = 0;
    const up = random() < 0.5 ? 1 : -1;
    pairs.forEach((pair) => {
      const lane = lanes.splice(Math.floor(random() * lanes.length), 1)[0];
      pair.z = lane * LANE + random.between(-0.25, 0.25);
      pair.y = up * (Math.round(lane * 2) % 4 === 0 || Math.round(lane * 2) % 4 === 1 || Math.round(lane * 2) % 4 === -3 ? 1.5 : -1.3) + random.between(-0.3, 0.3);
      pair.lag = lag;
      pair.hand = random() < 0.5 ? 1 : -1;
      pair.phase = random.between(0, 6.28);
      lag += random.between(3.5, 9);
    });
    gone = -(half + EDGE);
  };
  plan();
  // When the page opens they're already on their way.
  gone = span * 0.16;

  /** How far bird i is along the crossing, and the point there. */
  const along = (b: Bird) => {
    const pair = pairs[b.pair];
    return gone - pair.lag - (b.second ? BEHIND + 0.18 * Math.sin(clock * 0.31 + pair.phase) : 0);
  };
  const path = (b: Bird, u: number, into: Vector3) => {
    const pair = pairs[b.pair];
    const k = u / half;
    const rise = 0.35 * Math.sin(u * 0.13 + pair.phase) + crossing.climb * u + crossing.sag * (1 - k * k);
    const drift = 0.4 * Math.sin(u * 0.09 + pair.phase * 2) + crossing.slant * u + crossing.bow * (1 - k * k);
    into.set(crossing.way * u, crossing.y + pair.y + rise, crossing.z + pair.z + drift);
    if (b.second) {
      into.y += ABOVE + 0.15 * Math.sin(clock * 0.47 + pair.phase);
      into.z += pair.hand * (BESIDE + 0.15 * Math.sin(clock * 0.39 + pair.phase * 3));
    }
    return into;
  };

  const [spot, ahead, side, over, wish] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const UP = new Vector3(0, 1, 0);
  const matrix = new Matrix4();
  const place = (i: number, into: number[]) => {
    const b = birds[i];
    const u = along(b);
    path(b, u, spot);
    path(b, u + 0.5, ahead).sub(spot).normalize();
    into[0] = spot.x;
    into[1] = spot.y;
    into[2] = spot.z;
    into[3] = ahead.x;
    into[4] = ahead.y;
    into[5] = ahead.z;
  };

  const step = (frame: Pick<Frame, 'eye' | 'scare' | 'balls'>, dt: number) => {
    clock += dt;
    gone += PACE * dt;
    for (let i = 0; i < count; i++) {
      const b = birds[i];
      if (b.jink <= 0) continue;
      // Up and away from whoever clicked.
      const push = 11 * smooth(0, 0.25, b.jink) * dt;
      const z = b.body.z - frame.eye.z;
      shy.rush[i * 3 + 1] += push;
      shy.rush[i * 3 + 2] += push * 0.6 * Math.sign(z || 1);
      b.jink -= dt;
    }
    shy.step(dt, frame, place);
    if (dt) keepApart([school], 1 - Math.exp(-5 * dt));

    let flying = 0;
    for (let i = 0; i < count; i++) {
      const b = birds[i];
      const k = i * 3;
      const u = along(b);
      const [x, y, z] = [shy.home[k] + shy.strayed[k], shy.home[k + 1] + shy.strayed[k + 1], shy.home[k + 2] + shy.strayed[k + 2]];
      // Only beyond the ends of the span, where nobody sees it, does it come and go.
      const away = u < -(half + EDGE) || (u > half + EDGE && Math.abs(x) > half + 1.5);
      if (u <= half + EDGE || !away) flying++;
      if (away) {
        shy.strayed.fill(0, k, k + 3);
        shy.rush.fill(0, k, k + 3);
        b.fuss = b.jink = 0;
      }
      const fresh = b.away && !away;
      b.away = away;
      b.body.x = x;
      b.body.y = y;
      b.body.z = z;
      b.body.r = away ? 0 : 0.75;

      const rush = Math.hypot(shy.rush[k], shy.rush[k + 1], shy.rush[k + 2]);
      wish.set(shy.facing[k] * PACE + shy.rush[k] * 0.5, shy.facing[k + 1] * PACE + shy.rush[k + 1] * 0.45, shy.facing[k + 2] * PACE + shy.rush[k + 2] * 0.5).normalize();
      const turning = b.way.x * wish.z - b.way.z * wish.x;
      if (fresh || !dt) b.way.copy(wish);
      else b.way.lerp(wish, 1 - Math.exp(-4.5 * dt)).normalize();
      side.crossVectors(b.way, UP).normalize();
      over.crossVectors(side, b.way);
      // It leans into its turns, and away from the pointer.
      const aside = shy.rush[k] * side.x + shy.rush[k + 2] * side.z;
      // Its back is always turned a little towards +z, where they're seen from, so that the colours of its wings show.
      const lean = clamp(0.17 * Math.sign(side.z) + turning * 1.6 + aside * 0.17 + 0.05 * Math.sin(clock * 0.9 + i * 2), -0.75, 0.75);
      b.roll = mix(b.roll, lean, 1 - Math.exp(-5 * dt));
      b.swing = mix(b.swing, clamp(-aside * 0.35 - turning * 2.5, -1.1, 1.1) + 0.12 * Math.sin(clock * 1.3 + i), 1 - Math.exp(-2.6 * dt));

      // Strong, even beats. Now and then it holds its wings out for a moment.
      b.fuss = Math.max(0, mix(b.fuss, clamp(rush * 0.35), 1 - Math.exp(-3 * dt)));
      b.hold -= dt;
      if (b.hold <= 0) {
        b.gliding = !b.gliding;
        b.hold = b.gliding ? random.between(0.35, 0.8) : random.between(5, 14);
      }
      b.glide = mix(b.glide, b.gliding && b.fuss < 0.15 ? 1 : 0, 1 - Math.exp(-6 * dt));
      b.wide = (0.6 + 0.05 * Math.sin(clock * 0.8 + i * 1.7) + 0.2 * b.fuss) * (1 - 0.85 * b.glide);
      b.beat = (b.beat + dt * Math.PI * 2 * BEAT * b.rate * (1 + 0.32 * b.fuss) * (1 - 0.45 * b.glide)) % (Math.PI * 2);

      const [c, s] = [Math.cos(b.roll), Math.sin(b.roll)];
      const size = away ? 0 : SIZE;
      // The body sinks as the wings go up, and is carried as they come down.
      const bob = -0.055 * b.wide * Math.cos(b.beat - 0.5) * SIZE;
      const e = matrix.elements;
      e[0] = b.way.x * size;
      e[1] = b.way.y * size;
      e[2] = b.way.z * size;
      e[4] = (over.x * c + side.x * s) * size;
      e[5] = (over.y * c + side.y * s) * size;
      e[6] = (over.z * c + side.z * s) * size;
      e[8] = (side.x * c - over.x * s) * size;
      e[9] = (side.y * c - over.y * s) * size;
      e[10] = (side.z * c - over.z * s) * size;
      e[12] = x;
      e[13] = y + bob;
      e[14] = z;
      mesh.setMatrixAt(i, matrix);
      fly.setXYZW(i, b.beat, b.wide, b.swing, b.glide);
    }
    mesh.instanceMatrix.needsUpdate = true;
    fly.needsUpdate = true;
    mesh.visible = birds.some((b) => !b.away);
    // When the last has gone they wait out of sight, and then come back another way.
    if (!flying && dt) {
      pause += dt;
      if (pause > wait) {
        pause = 0;
        wait = random.between(3, 8);
        plan();
      }
    }
  };
  let wait = random.between(3, 8);
  step({ eye: new Vector3(0, 0, 40), scare: Object.assign(new Vector3(0, 0, -1), { w: 0 }) as unknown as Frame['scare'], balls: [] }, 0);

  return {
    name: 'Scarlet macaw',
    latin: 'Ara macao',
    group: mesh,
    bodies: birds.map((b) => b.body),
    poke(which) {
      // One starts, and so does its mate.
      for (const b of birds) if (b.pair === birds[which]?.pair && !b.away) b.jink = b === birds[which] ? 0.6 : 0.45;
    },
    step(frame) {
      if (frame.dt) step(frame, Math.min(frame.dt, 0.1));
    },
    dispose() {
      geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    },
  };
}
