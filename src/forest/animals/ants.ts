import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Sphere, Vector3 } from 'three';
import { type Air, clamp, createMould, createPaint, createRandom, type Creature, mix, smooth } from '../kit';

type V3 = readonly [number, number, number];

/** From jaws to tail, two and a half times life, so that they can be made out from across the clearing. */
const LONG = 0.027;
/** Metres a second, and how far one of them goes in two strides. */
const PACE = 0.062;
const STRIDE = 0.026;
/** The two lanes of their road: how far each lies from its middle. */
const LANE = 0.021;
const STEPS = 420;

/** Body, legs, feelers, and the piece of leaf that some of them carry. */
const [BODY, LEG, FEELER, LEAF] = [0, 1, 2, 3];

/**
 * One ant that walks along +z with the bark at y = 0. `a` is (kind, how far along a leg or a leaf, which leg or how far across, which side).
 * The one with the longest legs of all the ants: wide head, narrow waist, spines on its back.
 */
function antShape() {
  const m = createMould();
  const u = LONG;
  const [rust, dark, pale] = ['#8a3f1c', '#5d2811', '#a9572a'];
  const own = (from: number, numbers: readonly [number, number, number, number]) => {
    for (; from < m.corners; from++) marks[from] = numbers;
  };
  const marks: (readonly [number, number, number, number])[] = [];
  const blob = (at: V3, wide: number, high: number, long: number, paint: string) => {
    const first = m.corners;
    m.loft(
      [-1, -0.72, 0, 0.72, 1].map((k) => {
        const r = Math.sqrt(Math.max(0.0004, 1 - k * k));
        return { at: [at[0], at[1], at[2] + k * long] as V3, wide: wide * r, high: high * r, paint };
      }),
      6,
    );
    own(first, [BODY, 0, 0, 0]);
  };
  blob([0, 0.3 * u, -0.36 * u], 0.13 * u, 0.125 * u, 0.17 * u, dark);
  blob([0, 0.27 * u, -0.155 * u], 0.045 * u, 0.055 * u, 0.045 * u, rust);
  blob([0, 0.3 * u, 0.03 * u], 0.072 * u, 0.08 * u, 0.16 * u, rust);
  // The head is a heart: two lobes at the back, and the jaws in front.
  for (const side of [-1, 1]) {
    blob([side * 0.055 * u, 0.33 * u, 0.265 * u], 0.085 * u, 0.085 * u, 0.12 * u, pale);
    const first = m.corners;
    const jaw = (x: number, z: number): V3 => [side * x * u, 0.295 * u, z * u];
    m.face(...[jaw(0.09, 0.35), jaw(0.1, 0.4), jaw(0.02, 0.45), jaw(0.03, 0.37)].map((p) => m.corner(p, [0, 1, 0.3], dark)));
    // Spines on its back.
    for (const z of [0.1, 0.02, -0.07]) m.face(...([[0.03, 0.36, z], [0.055, 0.35, z - 0.02], [0.075, 0.45, z - 0.01]] as const).map(([x, y, w]) => m.corner([side * x * u, y * u, w * u], [side * 0.5, 0.8, 0], dark)));
    own(first, [BODY, 0, 0, 0]);
  }
  /** A thin limb through three places, three-sided. */
  const limb = (places: readonly V3[], thick: number, kind: number, which: number, side: number, paint: string) => {
    const first = m.corners;
    places.forEach((p, i) => {
      for (let s = 0; s < 3; s++) {
        const t = (s / 3) * Math.PI * 2 + 0.5;
        const n: V3 = [0, Math.cos(t), Math.sin(t)];
        const r = thick * (1 - 0.6 * (i / (places.length - 1)));
        marks[m.corner([p[0] * u, p[1] * u + n[1] * r * u, p[2] * u + n[2] * r * u], n, paint)] = [kind, i / (places.length - 1), which, side];
        if (i) {
          const [a, b] = [first + (i - 1) * 3 + s, first + (i - 1) * 3 + ((s + 1) % 3)];
          m.face(a, b, b + 3, a + 3);
        }
      }
    });
  };
  for (const side of [-1, 1]) {
    ([[0.12, 0.34], [0.03, 0.02], [-0.06, -0.38]] as const).forEach(([z, foot], k) =>
      limb([[side * 0.05, 0.26, z], [side * 0.24, 0.47, mix(z, foot, 0.5)], [side * 0.36, 0.2, mix(z, foot, 0.8)], [side * 0.45, 0, foot]], 0.022, LEG, k, side, '#74351a'),
    );
    limb([[side * 0.08, 0.37, 0.35], [side * 0.22, 0.47, 0.42], [side * 0.2, 0.36, 0.62]], 0.016, FEELER, 0, side, rust);
  }
  // A round bite out of a leaf, held up in its jaws like a sail.
  const rim = Array.from({ length: 12 }, (_, i) => {
    const t = (i / 11) * Math.PI;
    return [Math.cos(t) * 0.62 + 0.04 * Math.sin(t * 5), Math.sin(t) * 0.74 + 0.05 * Math.sin(t * 7)] as const;
  });
  const put = ([z, y]: readonly [number, number]) => {
    const bow = 0.12 * Math.sin(z * 2.4) + 0.1 * y * y;
    return m.corner([bow * u, (0.44 + y) * u, (0.3 + z - 0.35 * y) * u], [1, 0.1, 0], '#ffffff');
  };
  const root = put([0, 0.02]);
  const edge = rim.map(put);
  for (let i = 1; i < edge.length; i++) m.face(root, edge[i - 1], edge[i]);
  rim.forEach(([z, y], i) => (marks[edge[i]] = [LEAF, y, z, 1]));
  marks[root] = [LEAF, 0, 0, 0];
  const geometry = m.build();
  const a = geometry.getAttribute('a');
  marks.forEach((four, i) => a.setXYZW(i, ...four));
  return geometry;
}

const BEND = /* glsl */ `
vOwn = a;
vWalk = walk;
if (a.x > 0.5 && a.x < 1.5) {
  // Three feet stand while the other three swing: front and back on one side, with the middle one on the other.
  float step = walk.x + (mod(a.z + (a.w > 0.0 ? 1.0 : 0.0), 2.0) < 0.5 ? 0.0 : 3.1416);
  p.z += a.y * ${(STRIDE / 4).toFixed(4)} * cos(step);
  p.y += a.y * ${(LONG * 0.16).toFixed(4)} * max(0.0, sin(step));
} else {
  p.y += ${(LONG * 0.015).toFixed(5)} * sin(walk.x * 2.0);
  if (a.x > 1.5 && a.x < 2.5) p += vec3(a.w * 0.14 * sin(walk.x * 0.7 + a.w + walk.w * 9.0), 0.12 * sin(walk.x * 0.9 + walk.w * 20.0), 0.0) * a.y * ${LONG.toFixed(3)};
  if (a.x > 2.5) {
    // The sail sways, and everybody has cut a piece of another size.
    vec3 jaws = vec3(0.0, ${(LONG * 0.42).toFixed(4)}, ${(LONG * 0.4).toFixed(4)});
    vec3 o = (p - jaws) * walk.y;
    float lean = 0.2 * sin(walk.x * 0.5 + walk.w * 30.0) + (walk.w - 0.5) * 0.9;
    p = jaws + vec3(o.x * cos(lean) + o.y * sin(lean), o.y * cos(lean) - o.x * sin(lean), o.z);
    n = vec3(cos(lean), -sin(lean), 0.15);
  }
}`;

const PAINT = /* glsl */ `
if (vOwn.x > 2.5) {
  float vein = smoothstep(0.1, 0.03, abs(vOwn.z * 0.8 + vOwn.y * 0.3)) + 0.5 * smoothstep(0.14, 0.04, abs(fract(vOwn.y * 4.0 + abs(vOwn.z) * 2.0) - 0.5));
  base = mix(vec3(0.2, 0.42, 0.12), vec3(0.42, 0.55, 0.16), vWalk.w) * (1.0 + 0.35 * vein);
  through = vec3(0.68, 0.84, 0.24);
  leafy = 1.0;
} else {
  n = normalize(vNormalW);
  vec3 e = normalize(uEye - vWorld);
  base += vec3(0.5, 0.42, 0.34) * 0.35 * pow(max(0.0, dot(n, normalize(e + vec3(0.1, 1.0, 0.1)))), 10.0);
}
// Living things keep some colour even where little light comes down.
base *= 1.0 + (vOwn.x > 2.5 ? 1.6 : 0.9) * (1.0 - smoothstep(2.0, 36.0, vWorld.y)) + 0.5 * uNight;`;

/** A way over the ground: where it goes at u (0 to 1), and which way is up there. */
export type Road = (u: number, at: Vector3, up: Vector3) => void;

/**
 * Leafcutter ants on their road, in two lanes that never stop: out with empty jaws, and home with a piece of leaf as large as themselves.
 * Where one comes from and where it goes is round the corner, at both ends of the road.
 */
export function createAnts(air: Air, { count, seed, road, seen }: { count: number; seed: number; road: Road; /** Where on the road its name is written, and where it can be clicked. */ seen: number }): Creature {
  const random = createRandom(seed);
  // The road in even steps, so that nobody hurries round a bend.
  const places: { at: Vector3; up: Vector3; way: Vector3; over: Vector3 }[] = [];
  const line = Array.from({ length: STEPS * 2 + 1 }, (_, i) => {
    const [at, up] = [new Vector3(), new Vector3()];
    road(i / (STEPS * 2), at, up);
    return { at, up };
  });
  const sums = [0];
  for (let i = 1; i < line.length; i++) sums.push(sums[i - 1] + line[i].at.distanceTo(line[i - 1].at));
  const long = sums[sums.length - 1];
  for (let i = 0, k = 0; i <= STEPS; i++) {
    const want = (i / STEPS) * long;
    while (k < line.length - 2 && sums[k + 1] < want) k++;
    const f = (want - sums[k]) / Math.max(1e-6, sums[k + 1] - sums[k]);
    places.push({ at: line[k].at.clone().lerp(line[k + 1].at, f), up: line[k].up.clone().lerp(line[k + 1].up, f).normalize(), way: new Vector3(), over: new Vector3() });
  }
  places.forEach((p, i) => {
    p.way.subVectors(places[Math.min(STEPS, i + 1)].at, places[Math.max(0, i - 1)].at);
    p.way.addScaledVector(p.up, -p.way.dot(p.up)).normalize();
    p.over.crossVectors(p.up, p.way);
  });

  const shape = antShape();
  const walk = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  walk.setUsage(DynamicDrawUsage);
  shape.setAttribute('walk', walk);
  const mesh = new InstancedMesh(shape, createPaint(air, { bend: BEND, paint: PAINT, declare: 'varying vec4 vOwn, vWalk;', attributes: 'attribute vec4 a, walk;' }), count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const middle = places.reduce((sum, p) => sum.add(p.at), new Vector3()).divideScalar(places.length);
  mesh.boundingSphere = new Sphere(middle, Math.max(...places.map((p) => p.at.distanceTo(middle))) + 0.1);

  /** Half of them go out and half come home, each in a place of its own in the line. */
  const ants = Array.from({ length: count }, (_, i) => {
    const home = i % 2 === 1;
    const lane = Math.floor(i / 2);
    const many = Math.ceil((count - (home ? 1 : 0)) / 2);
    return {
      home,
      from: ((lane + random.between(-0.2, 0.2)) / many) * long,
      room: long / many,
      aside: random.between(-0.005, 0.005),
      size: random.between(0.82, 1.14),
      load: home && random() < 0.86 ? random.between(0.95, 1.6) : 0,
      luck: random(),
      phase: random() * 6.28,
    };
  });

  /** How far the line has come, how quickly it goes, and for how much longer they're startled. */
  let gone = 0;
  let clock = 0;
  let pace = 1;
  let startled = 0;
  const matrix = new Matrix4();
  const [at, up, way, over] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const pose = () => {
    ants.forEach((ant, i) => {
      // One hesitates now and then and catches up again, but nobody climbs over the one in front.
      const falter = 0.12 * ant.room * Math.sin(clock * 0.31 + ant.phase) + 0.06 * ant.room * Math.sin(clock * 0.83 + ant.phase * 3);
      const s = (((ant.from + gone + falter) % long) + long) % long;
      const u = (ant.home ? long - s : s) / long;
      const k = Math.min(STEPS - 1, Math.floor(u * STEPS));
      const f = u * STEPS - k;
      const [a, b] = [places[k], places[k + 1]];
      up.lerpVectors(a.up, b.up, f).normalize();
      way.lerpVectors(a.way, b.way, f);
      // They wander a little, and weave round one another.
      const drift = 0.0035 * Math.sin(s * 37 + ant.phase) + 0.002 * Math.sin(s * 91 + ant.phase * 2);
      const slant = 0.13 * Math.cos(s * 37 + ant.phase) + 0.18 * Math.cos(s * 91 + ant.phase * 2);
      over.lerpVectors(a.over, b.over, f);
      at.lerpVectors(a.at, b.at, f).addScaledVector(over, (ant.home ? LANE : -LANE) + ant.aside + drift);
      if (ant.home) way.negate();
      way.addScaledVector(over, slant * 0.6);
      way.addScaledVector(up, -way.dot(up)).normalize();
      over.crossVectors(up, way);
      const size = ant.size * smooth(0, 0.012, u) * smooth(1, 0.988, u);
      matrix.makeBasis(over, up, way).scale(over.setScalar(size)).setPosition(at);
      mesh.setMatrixAt(i, matrix);
      walk.setXYZW(i, (s / STRIDE) * Math.PI * 2 * 0.5 + ant.phase, ant.load, 0, ant.luck);
    });
    mesh.instanceMatrix.needsUpdate = true;
    walk.needsUpdate = true;
  };
  pose();

  const here = places[Math.round(clamp(seen) * STEPS)].at;
  return {
    name: 'Leafcutter ant',
    latin: 'Atta cephalotes',
    group: mesh,
    bodies: [{ x: here.x, y: here.y, z: here.z, r: 0.1 }],
    /** They stop, feel the air, and then hurry on. */
    poke() {
      startled = 2.6;
    },
    step(frame) {
      const dt = Math.min(frame.dt, 0.1);
      if (!dt) return;
      clock += dt;
      startled = Math.max(0, startled - dt);
      const want = startled > 1.9 ? 0 : startled > 0 ? 1.9 : 1;
      pace = mix(pace, want, 1 - Math.exp(-7 * dt));
      gone += PACE * pace * dt;
      pose();
    },
    dispose() {
      shape.dispose();
      mesh.material.dispose();
      mesh.dispose();
    },
  };
}
