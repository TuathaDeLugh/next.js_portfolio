import { DynamicDrawUsage, Euler, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Sphere, Vector3 } from 'three';
import { type Air, clamp, createMould, createPaint, createRandom, type Creature, type Frame, mix, type Random, smooth } from '../kit';
import { type Ball, createShy, keepApart, type School } from '../shy';

export interface MorphoOptions {
  count: number;
  seed: number;
  /** Half the width, height and depth of the room they fly in. */
  spread: [number, number, number];
  /** Where one may sit down for a while, in the coordinates of the group. */
  perches?: Vector3[];
}

/** From the body to the tip of a wing. */
const REACH = 0.158;

/** Out from the body, forward, and how wide the black margin is there. Each outline runs from the root of the wing round to the root again. */
type Corner = readonly [number, number, number];
const FORE: readonly Corner[] = [
  [0.005, 0.02, 0.003],
  [0.034, 0.044, 0.005],
  [0.068, 0.066, 0.005],
  [0.1, 0.083, 0.009],
  [0.126, 0.0915, 0.018],
  [0.144, 0.0905, 0.029],
  [0.154, 0.083, 0.034],
  [0.1565, 0.071, 0.03],
  [0.152, 0.051, 0.022],
  [0.146, 0.03, 0.0165],
  [0.1405, 0.009, 0.014],
  [0.133, -0.012, 0.012],
  [0.121, -0.03, 0.0105],
  [0.104, -0.039, 0.004],
  [0.052, -0.025, 0],
  [0.004, 0, 0],
];
const HIND: readonly Corner[] = [
  [0.004, 0.012, 0],
  [0.05, 0.012, 0],
  [0.092, 0.001, 0],
  [0.116, -0.015, 0.0026],
  [0.1285, -0.036, 0.0064],
  [0.1295, -0.051, 0.0081],
  [0.127, -0.066, 0.0085],
  [0.12, -0.082, 0.0085],
  [0.111, -0.096, 0.0085],
  [0.0975, -0.109, 0.0085],
  [0.084, -0.119, 0.0089],
  [0.068, -0.127, 0.0093],
  [0.053, -0.131, 0.0102],
  [0.039, -0.1315, 0.0102],
  [0.027, -0.114, 0.0068],
  [0.014, -0.066, 0.0017],
  [0.004, -0.012, 0],
];

/** The same outline with two more corners between every two, on a smooth curve. */
function rounder(outline: readonly Corner[]): Corner[] {
  return Array.from({ length: (outline.length - 1) * 3 + 1 }, (_, i) => {
    const at = Math.min(outline.length - 2, Math.floor(i / 3));
    const f = i / 3 - at;
    const [a, b, c, d] = [-1, 0, 1, 2].map((j) => outline[clamp(at + j, 0, outline.length - 1)]);
    const through = (k: 0 | 1 | 2) => b[k] + 0.5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + f * (3 * (b[k] - c[k]) + d[k] - a[k])));
    return [Math.max(0.003, through(0)), through(1), Math.max(0, mix(b[2], c[2], f))];
  });
}

/** The veins of both wings as they are in a morpho: a long cell from the root, and from its end and its lower side one vein to every scallop of the edge. */
const VEINS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[0.004, 0.016, 0.075, 0.057], [0.004, 0.008, 0.066, 0.022], [0.075, 0.057, 0.066, 0.022], [0.06, 0.05, 0.1, 0.082], [0.075, 0.057, 0.127, 0.09], [0.08, 0.058, 0.154, 0.081], [0.074, 0.051, 0.1555, 0.064], [0.071, 0.038, 0.15, 0.042], [0.066, 0.022, 0.1435, 0.02], [0.05, 0.018, 0.1365, -0.003], [0.032, 0.013, 0.126, -0.025], [0.004, 0.005, 0.104, -0.037]],
  [[0.004, 0.006, 0.055, -0.012], [0.004, 0, 0.045, -0.038], [0.055, -0.012, 0.045, -0.038], [0.01, 0.008, 0.095, -0.001], [0.045, -0.008, 0.1245, -0.03], [0.055, -0.012, 0.1295, -0.051], [0.052, -0.025, 0.1215, -0.08], [0.045, -0.038, 0.099, -0.108], [0.034, -0.029, 0.07, -0.126], [0.021, -0.017, 0.044, -0.1315], [0.004, -0.004, 0.029, -0.117], [0.004, -0.002, 0.018, -0.084]],
];

/** How far a point is from the edge of a wing. */
function inFrom(outline: readonly Corner[], x: number, z: number) {
  let least = 1;
  for (let i = 1; i < outline.length; i++) {
    const [[ax, az], [bx, bz]] = [outline[i - 1], outline[i]];
    const [dx, dz] = [bx - ax, bz - az];
    const k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    least = Math.min(least, Math.hypot(x - ax - dx * k, z - az - dz * k));
  }
  return least;
}

/**
 * One butterfly with its wings spread flat, facing +z. `a` is (left -1 or right 1, 0 body, 1 forewing, 2 hindwing, 3 leg, how far in from the edge, how far round it).
 * On a wing, red is how wide the margin is there.
 */
function morphoShape(rich: boolean) {
  const m = createMould();
  const wing = (rough: readonly Corner[], kind: number, lift: number) => {
    const outline = rich ? rounder(rough) : rough;
    const root = [0.003, (outline[0][1] + outline[outline.length - 1][1]) / 2] as const;
    for (const side of [-1, 1]) {
      const put = (x: number, z: number, margin: number, edge: number, round: number) =>
        m.corner([side * x, lift, z], [0, 1, 0], `rgb(${Math.round((margin / 0.04) * 255)},0,0)`, [side, kind, edge, round]);
      const middle = put(...root, 0, 0.02, 0.5);
      const rings = (rich ? [0.2, 0.42, 0.62, 0.78, 0.9, 1] : [0.66, 1]).map((k) =>
        outline.map(([x, z, margin], i) => {
          const [px, pz] = [mix(root[0], x, k), mix(root[1], z, k)];
          return put(px, pz, margin, k === 1 ? 0 : inFrom(outline, px, pz), i / (outline.length - 1));
        }),
      );
      for (let i = 1; i < outline.length; i++) {
        // The front of every triangle is the blue side, on both wings.
        const turn = (...c: number[]) => m.face(...(side > 0 ? c : c.reverse()));
        turn(middle, rings[0][i - 1], rings[0][i]);
        for (let r = 1; r < rings.length; r++) turn(rings[r - 1][i - 1], rings[r][i - 1], rings[r][i], rings[r - 1][i]);
      }
    }
  };
  wing(FORE, 1, 0.0035);
  wing(HIND, 2, 0.002);
  const [dark, grey] = ['#1d1a1e', '#3b3430'];
  m.loft(
    [
      { at: [0, 0.001, 0.039], wide: 0.001, paint: dark },
      { at: [0, 0.002, 0.033], wide: 0.0052, high: 0.0048, paint: dark, belly: grey },
      { at: [0, 0.001, 0.024], wide: 0.0062, high: 0.0066, paint: dark, belly: grey },
      { at: [0, 0, 0.009], wide: 0.0088, high: 0.0094, paint: dark, belly: grey },
      { at: [0, -0.001, -0.014], wide: 0.005, high: 0.0056, paint: dark, belly: grey },
      { at: [0, -0.003, -0.038], wide: 0.0052, high: 0.0058, paint: dark, belly: '#6b5844' },
      { at: [0, -0.005, -0.062], wide: 0.0008, paint: dark },
    ],
    rich ? 14 : 5,
  );
  if (rich) {
    // Down on its breast, and short hair on the rest of it.
    const random = createRandom(77);
    for (let i = 0; i < 420; i++) {
      const z = mix(0.031, -0.05, random() ** 1.4);
      const round = random() * Math.PI * 2;
      const thick = mix(0.0052, 0.0088, smooth(0.032, 0.01, z)) * mix(1, 0.6, smooth(0.004, -0.014, z));
      const n = new Vector3(Math.cos(round), Math.sin(round), 0);
      const at = n.clone().multiplyScalar(thick * 0.9).setZ(z);
      const way = n.clone().multiplyScalar(0.55).add(new Vector3(random.between(-0.3, 0.3), 0, -1)).normalize();
      const over = new Vector3().crossVectors(way, n).normalize().multiplyScalar(0.00045);
      const long = mix(0.0035, 0.0085, smooth(-0.02, 0.01, z)) * random.between(0.7, 1.2);
      const paint = random.pick(['#2c2726', '#3f3631', '#564a3f', '#1f1c20']);
      const put = (p: Vector3) => m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], paint, [1, 0, 0, 0]);
      m.face(put(at.clone().sub(over)), put(at.clone().add(over)), put(at.addScaledVector(way, long)));
    }
  }
  for (const side of [-1, 1]) {
    const up = [0, 0.8, -0.6] as const;
    const at = (x: number, y: number, z: number, kind = 0) => m.corner([side * x, y, z], up, '#2a2220', [side, kind, 0, 0]);
    // Feelers with a slim club at the end.
    m.face(at(0.0016, 0.005, 0.036), at(0.0028, 0.005, 0.0355), at(0.0262, 0.018, 0.078), at(0.0252, 0.018, 0.0785));
    m.face(at(0.0222, 0.0165, 0.0725), at(0.0262, 0.0178, 0.0762), at(0.0282, 0.0192, 0.0822), at(0.0248, 0.0184, 0.0786));
    // Two of its legs. In flight they're folded away.
    for (const z of [0.014, 0.002]) m.face(at(0.003, -0.006, z, 3), at(0.003, -0.006, z - 0.0025, 3), at(0.011, -0.024, z + (z > 0.01 ? 0.009 : -0.009), 3));
  }
  return m.build();
}

/** Which feet hold on, below the body. */
const STAND = 0.023;

const BEND = /* glsl */ `
vOwn = a;
vBeat = beat;
if (a.y > 2.5) p.xyz = mix(vec3(0.0, 0.0, p.z), p, beat.z);
else if (a.y > 0.5) {
  float r = abs(p.x), hind = a.y - 1.0;
  // At rest the forewings slip down between the hindwings.
  float back = -0.2 * beat.z * (1.0 - hind);
  vec2 q = vec2(r * cos(back) - p.z * sin(back) * -1.0, p.z * cos(back) + r * sin(back));
  q = mix(vec2(r, p.z), q, smoothstep(0.0, 0.03, r));
  r = max(q.x, 0.0);
  p.z = q.y;
  // The tips come after the roots, and the hindwings a little after the forewings.
  float along = r / ${REACH.toFixed(3)};
  float fold = beat.x - beat.y * (along * along * 0.55 + hind * 0.16) - hind * 0.02;
  // A wing is a shallow vault, not a card.
  float vault = (0.16 - 0.5 * along) * 0.3;
  p.x = a.x * r * cos(fold);
  p.y += r * sin(fold) + 0.012 * sin(along * 3.14) * cos(fold);
  n = vec3(-a.x * sin(fold + vault), cos(fold + vault), 0.16 * (0.4 - hind));
}`;

/** How far it is from a place on a wing to the nearest vein, and which side of it. */
const VEINED = /* glsl */ `
#define RICH
const vec4 VEINS[24] = vec4[24](${VEINS.flat().map((v) => `vec4(${v.map((c) => c.toFixed(4)).join(', ')})`).join(', ')});
vec2 nearestVein(vec2 q, int wing) {
  float least = 1.0, side = 0.0;
  for (int i = wing * 12; i < wing * 12 + 12; i++) {
    vec2 d = VEINS[i].zw - VEINS[i].xy, o = q - VEINS[i].xy;
    float k = clamp(dot(o, d) / dot(d, d), 0.0, 1.0);
    // They all bow a little towards the body.
    o -= d * k + vec2(d.y, -d.x) * 0.05 * sin(k * 3.14);
    float far = length(o);
    if (far < least) { least = far; side = sign(o.x * d.y - o.y * d.x); }
  }
  return vec2(least, side);
}
`;

const PAINT = /* glsl */ `
if (vOwn.y > 0.5 && vOwn.y < 2.5) {
  float hind = vOwn.y - 1.0;
  vec2 q = vec2(abs(vLocal.x), vLocal.z);
  float soft = 0.0008 + length(fwidth(q)) * 0.7;
  float wide = vColor.r * 0.04;
  float rough = (noise(q * 210.0) - 0.5) * 0.0045 + (noise(q * 620.0) - 0.5) * 0.0015;
  // Veins fan out from the root, and fork on the way.
  float fan = vOwn.w * (hind > 0.5 ? 9.0 : 10.0);
  float vein = smoothstep(0.1, 0.02, abs(fract(fan) - 0.5) * (0.35 + length(q) * 6.0)) * smoothstep(0.02, 0.05, length(q)) * smoothstep(0.004, 0.0015, soft);
  vec3 e = normalize(uEye - vWorld);
  vec2 pleat = vec2(fract(fan) - 0.5, abs(fract(fan) - 0.5));
  #ifdef RICH
    vec2 near = nearestVein(q, int(hind + 0.5));
    vein = 1.0 - smoothstep(0.0003, 0.0009 + soft, near.x);
    // Between two veins the wing is a shallow fold, and its scales lie in rows.
    float away = min(1.0, near.x / 0.011);
    pleat = vec2((away - 0.5) * near.y, 0.5 - 0.5 * away);
    float close = smoothstep(0.0022, 0.0008, soft);
    rough *= 1.0 + 0.6 * close * sin(near.x * 2400.0);
    float scales = close * (noise(vec2(vOwn.w * 900.0, length(q) * 1500.0)) - 0.5);
  #endif
  if (gl_FrontFacing) {
    // The blue isn't a pigment: fine ridges send it back, so it depends on where you stand and where the light is.
    float grain = noise(q * vec2(70.0, 90.0)) - 0.5;
    vec3 ridge = normalize(n + vec3(0.1 * grain - pleat.y * 0.16, 0.0, 0.16 * pleat.x));
    float facing = max(0.0, dot(ridge, e));
    float glint = max(dot(ridge, normalize(e + vec3(0.25, 1.0, 0.2))), dot(ridge, normalize(e + uSun)));
    float flash = smoothstep(0.66, 1.0, glint);
    vec3 blue = mix(vec3(0.19, 0.1, 0.46), vec3(0.07, 0.3, 0.98), smoothstep(0.05, 0.5, facing));
    blue = mix(blue, vec3(0.1, 0.56, 1.16), smoothstep(0.4, 0.95, facing) * 0.75);
    blue = mix(blue, vec3(0.42, 0.98, 1.3), flash * flash * 0.95);
    // Deeper towards the body and towards the margin.
    float root = length(q);
    blue = mix(blue, blue * vec3(0.6, 0.6, 0.8), smoothstep(0.075, 0.02, root));
    blue = mix(blue, vec3(0.11, 0.13, 0.24), smoothstep(0.032, 0.006, root) * 0.8);
    blue *= mix(vec3(0.62, 0.66, 0.86), vec3(1.0), smoothstep(wide, wide + 0.02, vOwn.z + rough + step(wide, 0.002)));
    #ifdef RICH
      blue *= (1.0 - 0.36 * vein) * (1.0 + 0.22 * scales);
      // Seen along the wing the ridges send back violet, and then nothing but the brown underneath.
      blue = mix(blue, vec3(0.24, 0.13, 0.5), 0.6 * smoothstep(0.3, 0.08, facing));
      blue = mix(blue, vec3(0.2, 0.15, 0.13), 0.75 * smoothstep(0.12, 0.02, facing));
    #else
    blue *= 1.0 - 0.24 * vein;
    #endif
    if (hind > 0.5) blue = mix(blue, vec3(0.27, 0.25, 0.3), smoothstep(0.03, 0.012, q.x + 0.1 * (q.y + 0.1)) * 0.8);
    vec3 black = vec3(0.06, 0.055, 0.085);
    float margin = (1.0 - smoothstep(wide - soft, wide + soft + 0.0025, vOwn.z + rough)) * smoothstep(0.0008, 0.003, wide);
    base = mix(blue, black, margin);
    // A few white spots in the black of the forewing, between the veins.
    float spot = 0.0;
    if (hind < 0.5) {
      spot = max(spot, 1.0 - smoothstep(0.002, 0.002 + soft, distance(q, vec2(0.1425, 0.074))));
      spot = max(spot, 1.0 - smoothstep(0.0025, 0.0025 + soft, distance(q, vec2(0.1415, 0.0575))));
      spot = max(spot, 1.0 - smoothstep(0.0018, 0.0018 + soft, distance(q, vec2(0.138, 0.04))));
      spot = max(spot, 1.0 - smoothstep(0.0028, 0.0028 + soft, distance(q * vec2(1.0, 1.3), vec2(0.119, 0.083 * 1.3))));
      float beads = smoothstep(0.3, 0.18, abs(fract(fan * 1.5) - 0.5)) * smoothstep(0.0016, 0.0008, abs(vOwn.z - 0.0022)) * step(0.01, wide) * step(0.42, vOwn.w);
      spot = max(spot, beads * 0.4);
    }
    base = mix(base, vec3(0.9, 0.93, 0.96), spot);
    through = mix(vec3(0.16, 0.3, 0.62), vec3(0.05), margin);
    leafy = 0.5;
  } else {
    // Underneath it is the brown of dead leaves, with rows of eyes.
    vec3 k = mix(vec3(0.52, 0.37, 0.25), vec3(0.4, 0.27, 0.18), noise(q * 46.0));
    k = mix(k, vec3(0.72, 0.6, 0.44), smoothstep(0.0032, 0.001, abs(vOwn.z - 0.0062 + rough * 0.4)) * 0.75);
    k = mix(k, vec3(0.7, 0.57, 0.41), smoothstep(0.003, 0.0008, abs(length(q - vec2(0.0, 0.01)) - 0.055 + rough * 2.0)) * 0.6);
    #ifdef RICH
      // Pale dust along the veins, fine ripples between them.
      k *= 1.0 + 0.3 * scales + 0.16 * (noise(vec2(near.x * 800.0, length(q) * 420.0)) - 0.5);
      k = mix(k, k * 0.55, vein * 0.85);
      k = mix(k, vec3(0.74, 0.62, 0.46), 0.28 * smoothstep(0.003, 0.0012, near.x) * (1.0 - vein));
    #else
    k *= 1.0 - 0.25 * vein;
    #endif
    for (int i = 0; i < 7; i++) {
      vec3 o = i == 0 ? vec3(0.113, 0.046, 0.0072) : i == 1 ? vec3(0.106, 0.026, 0.0095) : i == 2 ? vec3(0.099, 0.005, 0.0088)
        : i == 3 ? vec3(0.092, -0.033, 0.0112) : i == 4 ? vec3(0.085, -0.067, 0.0084) : i == 5 ? vec3(0.07, -0.086, 0.0102) : vec3(0.05, -0.097, 0.0088);
      if ((i > 2) != (hind > 0.5)) continue;
      float d = length((q - o.xy) * vec2(1.1, 0.95)) / o.z, s = soft / o.z;
      k = mix(k, vec3(0.25, 0.16, 0.11), 1.0 - smoothstep(1.12, 1.2 + s, d));
      k = mix(k, vec3(0.86, 0.68, 0.36), 1.0 - smoothstep(0.95, 1.0 + s, d));
      k = mix(k, vec3(0.1, 0.07, 0.07), 1.0 - smoothstep(0.7, 0.76 + s, d));
      k = mix(k, vec3(0.5, 0.26, 0.16), (1.0 - smoothstep(0.4, 0.46 + s, d)) * 0.8);
      k = mix(k, vec3(0.9, 0.95, 0.97), 1.0 - smoothstep(0.15, 0.21 + s, d));
    }
    base = k * 1.12;
    through = k * vec3(1.3, 1.05, 0.8);
    leafy = 0.75;
  }
} else {
  n = normalize(vNormalW);
  base *= 1.0 + 0.4 * noise(vLocal.xz * 400.0);
}`;

/** What one butterfly is doing. */
interface Flier {
  at: Vector3;
  going: Vector3;
  /** Where it's heading, and for how much longer. */
  aim: Vector3;
  patience: number;
  doing: 'strokes' | 'glide' | 'drop' | 'rest';
  /** Strokes or seconds left of that. */
  left: number;
  /** How far through a stroke: 0 is at the top. */
  beat: number;
  pace: number;
  /** How high the wings are, in radians, and how fast they move. */
  wing: number;
  flick: number;
  yaw: number;
  pitch: number;
  roll: number;
  size: number;
  /** Shifts the blue a little from one to the next. */
  hue: number;
  /** Seconds until it would like to sit down, which perch it has chosen, and how settled it is. */
  tired: number;
  perch: number;
  settled: number;
}

/** Blue morphos. They fly the way no other butterfly does: a few deep strokes, a glide, a drop, and never in a straight line. */
export function createMorphos(air: Air, { count, seed, spread, perches = [] }: MorphoOptions): Creature {
  const random = createRandom(seed);
  const rich = air.quality === 'rich';
  const shape = morphoShape(rich);
  const beats = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  beats.setUsage(DynamicDrawUsage);
  shape.setAttribute('beat', beats);
  const material = createPaint(air, {
    bend: BEND,
    paint: PAINT,
    declare: `${rich ? VEINED : ''}varying vec4 vOwn, vBeat;`,
    attributes: 'attribute vec4 a, beat;',
  });
  const mesh = new InstancedMesh(shape, material, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.boundingSphere = new Sphere(new Vector3(), Math.max(...spread, ...perches.map((p) => p.length())) + 2.5);
  const group = new Group();
  group.add(mesh);

  const room = new Vector3(...spread);
  const fliers = settle(count, random, room);
  const shy = createShy(count, REACH);
  const school: School = {
    count,
    strayed: shy.strayed,
    home: shy.home,
    facing: shy.facing,
    reach: Float32Array.from(fliers, (f) => REACH * f.size),
    slim: 1,
    widest: REACH * 1.15,
    fresh: false,
  };
  const bodies: Ball[] = fliers.map((f) => ({ x: f.at.x, y: f.at.y, z: f.at.z, r: REACH * f.size }));
  // In a still picture one of them is already sitting down.
  if (perches.length && count) sitDown(fliers[0], 0, perches[0]);

  const place = (i: number, into: number[]) => {
    const { at, yaw } = fliers[i];
    into[0] = at.x;
    into[1] = at.y;
    into[2] = at.z;
    into[3] = Math.sin(yaw);
    into[4] = 0;
    into[5] = Math.cos(yaw);
  };
  const [matrix, turn, euler, spot, big] = [new Matrix4(), new Quaternion(), new Euler(0, 0, 0, 'YXZ'), new Vector3(), new Vector3()];
  const pose = () => {
    fliers.forEach((f, i) => {
      const k = i * 3;
      const body = bodies[i];
      body.x = spot.x = f.at.x + shy.strayed[k];
      body.y = spot.y = f.at.y + shy.strayed[k + 1];
      body.z = spot.z = f.at.z + shy.strayed[k + 2];
      // Pushed aside, it leans that way.
      const aside = shy.rush[k] * Math.cos(f.yaw) - shy.rush[k + 2] * Math.sin(f.yaw);
      euler.set(f.pitch, f.yaw, f.roll - clamp(aside * 0.25, -0.5, 0.5));
      matrix.compose(spot, turn.setFromEuler(euler), big.setScalar(f.size));
      mesh.setMatrixAt(i, matrix);
      beats.setXYZW(i, f.wing, clamp(f.flick * 0.035, -0.6, 0.6), f.settled, f.hue);
    });
    mesh.instanceMatrix.needsUpdate = true;
    beats.needsUpdate = true;
  };
  shy.step(0, { eye: spot, scare: { x: 0, y: 0, z: -1, w: 0 }, balls: [] }, place);
  pose();

  return {
    group,
    name: 'Blue morpho',
    latin: 'Morpho menelaus',
    bodies,
    step(frame: Frame) {
      const dt = Math.min(frame.dt, 0.1);
      if (dt) {
        const steps = Math.ceil(dt / 0.0201);
        for (let s = 0; s < steps; s++) for (let i = 0; i < count; i++) fly(fliers, i, dt / steps, random, room, perches, shy.strayed, frame.time);
      }
      shy.step(dt, frame, place);
      if (dt) for (let pass = 0; pass < 3; pass++) keepApart([school], 0.5);
      pose();
    },
    poke(which) {
      // It starts up with a few quick strokes.
      const f = fliers[which];
      if (!f) return;
      leave(f, random, room);
      f.going.y += 0.8;
      f.left = 5;
      f.pace = 4.6;
    },
    dispose() {
      mesh.dispose();
      shape.dispose();
      material.dispose();
    },
  };
}

/** Somewhere in the room, more often near its edge than in the middle, so that they use all of it. */
function somewhere(random: Random, room: Vector3, into: Vector3) {
  const round = random() * Math.PI * 2;
  const up = random.between(-0.75, 0.75);
  const out = Math.sqrt(1 - up * up) * Math.sqrt(random.between(0.15, 1)) * 0.88;
  return into.set(Math.cos(round) * out, up * 0.88, Math.sin(round) * out).multiply(room);
}

/** Everybody in the air, with room between them, each caught at a different moment. */
function settle(count: number, random: Random, room: Vector3) {
  const fliers: Flier[] = [];
  for (let i = 0; i < count; i++) {
    const at = new Vector3();
    let [best, most] = [new Vector3(), -1];
    for (let tries = 0; tries < 24; tries++) {
      somewhere(random, room, at);
      const nearest = fliers.reduce((d, f) => Math.min(d, f.at.distanceTo(at)), 99);
      if (nearest > most) [best, most] = [at.clone(), nearest];
    }
    const yaw = random() * Math.PI * 2;
    fliers.push({
      at: best,
      going: new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(0.9),
      aim: somewhere(random, room, new Vector3()),
      patience: random.between(1, 4),
      doing: 'strokes',
      left: 2 + Math.floor(random() * 3),
      beat: random(),
      pace: random.between(2.6, 3.4),
      wing: [0.95, 0.35, 0.7, -0.1, 1.15][i % 5],
      flick: 0,
      yaw,
      pitch: -0.12,
      roll: random.between(-0.2, 0.2),
      size: random.between(0.9, 1.08),
      hue: random.between(-1, 1),
      tired: random.between(5, 30),
      perch: -1,
      settled: 0,
    });
  }
  return fliers;
}

function sitDown(f: Flier, perch: number, at: Vector3) {
  f.at.set(at.x, at.y + STAND * f.size, at.z);
  f.going.set(0, 0, 0);
  f.doing = 'rest';
  f.left = 9;
  f.perch = perch;
  f.settled = 1;
  f.wing = 1.47;
  f.pitch = -0.15;
  f.roll = 0;
}

function leave(f: Flier, random: Random, room: Vector3) {
  f.perch = -1;
  f.tired = random.between(16, 45);
  f.doing = 'strokes';
  f.left = 4;
  f.beat = 0;
  f.pace = 3.8;
  f.patience = random.between(3, 6);
  somewhere(random, room, f.aim);
}

/** One small step of one butterfly's own way, before anybody gets in it. */
function fly(all: readonly Flier[], i: number, h: number, random: Random, room: Vector3, perches: readonly Vector3[], strayed: Float32Array, time: number) {
  const f = all[i];
  const { at, going, aim } = f;
  const k = i * 3;
  const upset = Math.hypot(strayed[k], strayed[k + 1], strayed[k + 2]);
  const before = f.wing;

  if (f.doing === 'rest') {
    f.left -= h;
    const perch = perches[f.perch];
    going.set(perch.x - at.x, perch.y + STAND * f.size - at.y, perch.z - at.z).multiplyScalar(5);
    at.addScaledVector(going, h);
    f.settled = mix(f.settled, 1, 1 - Math.exp(-h * 5));
    // Closed, and now and then half opened and closed again.
    const peep = smooth(0.82, 1, Math.sin(time * 0.9 + i * 2.1)) * 0.75;
    f.wing = mix(f.wing, 1.47 - peep, 1 - Math.exp(-h * 4));
    f.flick = (f.wing - before) / h;
    f.pitch = mix(f.pitch, -0.15, 1 - Math.exp(-h * 4));
    f.roll = mix(f.roll, 0, 1 - Math.exp(-h * 4));
    if (f.left < 0 || upset > 0.05) leave(f, random, room);
    return;
  }
  f.settled = mix(f.settled, 0, 1 - Math.exp(-h * 5));

  // Where to?
  f.patience -= h;
  f.tired -= h;
  if (f.perch < 0 && perches.length && f.tired < 0) {
    const pick = Math.floor(random() * perches.length);
    if (all.every((o) => o.perch !== pick)) {
      f.perch = pick;
      f.patience = 14;
    } else f.tired = 4;
  }
  let near = 1;
  if (f.perch >= 0) {
    const perch = perches[f.perch];
    aim.set(perch.x, perch.y + STAND * f.size, perch.z);
    const far = at.distanceTo(aim);
    near = smooth(0.05, 1.1, far);
    if (upset > 0.25 || f.patience < 0) leave(f, random, room);
    else if (far < 0.06) {
      f.doing = 'rest';
      f.left = random.between(7, 16);
      return;
    }
  } else if (f.patience < 0 || at.distanceTo(aim) < 0.35) {
    somewhere(random, room, aim);
    f.patience = random.between(2, 5);
  }

  // The stroke: down fast, up a little slower, and higher above the back than below it.
  const landing = f.perch >= 0 && near < 0.95;
  let sink = 0;
  let want = f.wing;
  if (f.doing === 'strokes') {
    f.beat += h * f.pace;
    if (f.beat >= 1) {
      f.beat -= 1;
      f.left -= 1;
      f.pace = mix(f.pace, random.between(2.5, 3.5), 0.6);
      if (f.left <= 0 && !landing) {
        const high = at.y - aim.y;
        f.doing = high > 0.15 && random() < 0.55 ? 'drop' : 'glide';
        f.left = f.doing === 'drop' ? random.between(0.18, 0.4) : random.between(0.3, 1);
      }
    }
    const warped = f.beat < 0.42 ? (f.beat / 0.42) * 0.5 : 0.5 + ((f.beat - 0.42) / 0.58) * 0.5;
    want = 0.34 + 0.98 * Math.cos(warped * Math.PI * 2);
    // Each downstroke throws the light body up, and it falls back on the way up. That's the bounce.
    sink = clamp((aim.y - at.y) * 1.3 + 0.25, -0.1, 0.95) * (landing ? near : 1) + Math.sin(warped * Math.PI * 2) * 0.62 * mix(0.3, 1, near);
  } else {
    f.left -= h;
    const dropping = f.doing === 'drop';
    want = dropping ? 0.95 : 0.2 + 0.05 * Math.sin(time * 9 + i);
    sink = dropping ? -1.15 : -0.3;
    if (f.left < 0 || at.y < -room.y * 0.9) {
      f.doing = 'strokes';
      f.left = 1 + Math.floor(random() * 4);
      f.beat = 0.92;
    }
  }
  f.wing = mix(f.wing, want, 1 - Math.exp(-h * 26));
  f.flick = mix(f.flick, (f.wing - before) / h, 1 - Math.exp(-h * 30));

  // Steering: towards the aim, but always a little beside it, first one way and then the other.
  const [dx, dz] = [aim.x - at.x, aim.z - at.z];
  const far = Math.max(0.05, Math.hypot(dx, dz));
  const veer = (Math.sin(time * 1.9 + i * 2.4) * 0.8 + Math.sin(time * 3.7 + i * 5.1) * 0.65) * near;
  const [c, s] = [Math.cos(veer), Math.sin(veer)];
  const fast = (f.doing === 'strokes' ? 1.15 : 1.35) * mix(0.16, 1, near);
  let ax = ((dx * c - dz * s) / far) * fast - going.x;
  let az = ((dx * s + dz * c) / far) * fast - going.z;
  let ay = 0;
  // Give way to the others early, so nobody has to be pushed.
  for (let j = 0; j < all.length; j++) {
    if (j === i) continue;
    const o = all[j].at;
    const [x, y, z] = [at.x + strayed[k] - o.x - strayed[j * 3], at.y + strayed[k + 1] - o.y - strayed[j * 3 + 1], at.z + strayed[k + 2] - o.z - strayed[j * 3 + 2]];
    const d = Math.hypot(x, y, z);
    if (d > 1) continue;
    const push = ((1 - d) * 2.6) / (d + 0.05);
    ax += x * push;
    ay += y * push;
    az += z * push;
  }
  // The room has no walls. Near its edge the way back just looks better.
  const out = Math.hypot(at.x / room.x, at.y / room.y, at.z / room.z);
  if (out > 0.86 && f.perch < 0) {
    const back = (out - 0.86) * 9;
    ax -= (at.x / room.x) * back;
    ay -= (at.y / room.y) * back;
    az -= (at.z / room.z) * back;
  }
  going.x += ax * h * 2.8;
  going.z += az * h * 2.8;
  going.y += ((sink - going.y) * 9 + ay * 2.8) * h;
  at.addScaledVector(going, h);

  // It faces where it goes, and leans into the turns.
  const turnBy = Math.atan2(Math.sin(Math.atan2(going.x, going.z) - f.yaw), Math.cos(Math.atan2(going.x, going.z) - f.yaw));
  const brisk = clamp(Math.hypot(going.x, going.z) * 2);
  const step = clamp(turnBy * 5.5 * brisk, -5, 5);
  f.yaw += step * h;
  f.roll = mix(f.roll, clamp(-step * 0.2, -0.65, 0.65), 1 - Math.exp(-h * 7));
  f.pitch = mix(f.pitch, clamp(-0.14 - going.y * 0.36, -0.6, 0.45), 1 - Math.exp(-h * 9));
}
