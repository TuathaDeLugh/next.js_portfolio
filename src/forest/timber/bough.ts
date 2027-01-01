import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { Planting } from '../foliage';
import { type Air, clamp, COMMON, createRandom, LIGHT, mix, type Random, smooth } from '../kit';
import type { BoughOptions, LianaItem } from '../trees';
import { BARK, FADE } from './bark';
import { crownsOf } from './crown';
import { shared } from './material';
import { BARK_TILE } from './pictures';

type Four = readonly [number, number, number, number];
/** What a corner belongs to. Bark is anything from 0, furrowed, to 1, smooth. */
const MOSS = 2;
const LEAF = 3;
const DOWN = new Vector3(0, -1, 0);

/** Collects wood that's built where it stands, with the moss and the leaves on it. */
function createWood() {
  const position: number[] = [];
  const normal: number[] = [];
  const along: number[] = [];
  const skin: number[] = [];
  const own: number[] = [];
  const root: number[] = [];
  const index: number[] = [];
  /** `way` is the direction the wood runs in, `on` the place on the picture of bark, and on a leaf how far along and across. */
  const corner = (p: Vector3, n: Vector3, way: Vector3, on: readonly [number, number], traits: Four, r: Vector3) => {
    position.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    along.push(way.x, way.y, way.z);
    skin.push(...on);
    own.push(...traits);
    root.push(r.x, r.y, r.z);
    return position.length / 3 - 1;
  };
  const d = new Vector3();
  const u = new Vector3();
  const v = new Vector3();
  const last = new Vector3();
  const self = {
    index,
    /** A round or flattened stem along `path`. `thick` gives its half widths and may lift the bark at an angle. `seed` moves the picture on it. */
    tube(path: readonly Vector3[], sides: number, root: Vector3, thick: (t: number, angle: number) => readonly [number, number], traits: (t: number, angle: number) => Four, seed: number) {
      const first = position.length / 3;
      let far = seed * 11;
      const [w0, h0] = thick(0.3, 0);
      const tiles = Math.max(0.34, Math.round((Math.PI * (w0 + h0)) / BARK_TILE[0]));
      path.forEach((at, i) => {
        d.copy(path[Math.min(path.length - 1, i + 1)]).sub(path[Math.max(0, i - 1)]).normalize();
        // The frame is carried along the stem, so that it never spins.
        if (!i) u.crossVectors(d, Math.abs(d.y) < 0.9 ? v.set(0, 1, 0) : v.set(1, 0, 0));
        else far += at.distanceTo(last);
        u.addScaledVector(d, -u.dot(d)).normalize();
        v.crossVectors(u, d).normalize();
        last.copy(at);
        const t = i / (path.length - 1);
        for (let c = 0; c <= sides; c++) {
          const a = (c / sides) * Math.PI * 2;
          const [x, y] = [Math.cos(a), Math.sin(a)];
          const [wide, high] = thick(t, c === sides ? 0 : a);
          const p = new Vector3().addScaledVector(u, x * wide).addScaledVector(v, y * high);
          const n = new Vector3().addScaledVector(u, x / Math.max(wide, 1e-4)).addScaledVector(v, y / Math.max(high, 1e-4)).normalize();
          corner(p.add(at), n, d, [(c / sides) * tiles + seed * 0.31, far / BARK_TILE[1]], traits(t, a), root);
          if (!i || !c) continue;
          const q = first + i * (sides + 1) + c;
          index.push(q - sides - 2, q - 1, q - sides - 1, q - sides - 1, q - 1, q);
        }
      });
    },
    /** A thin curved blade of moss, or a rootlet, from a place on the bark. `age` is how pale its tip is. */
    blade(at: Vector3, way: Vector3, flat: Vector3, size: number, wide: number, drop: number, age: number, root: Vector3, rows = 3) {
      const n = new Vector3().crossVectors(way, flat).normalize();
      let before: number[] = [];
      for (let r = 0; r <= rows; r++) {
        const t = r / rows;
        const p = at.clone().addScaledVector(way, size * t).addScaledVector(DOWN, drop * t * t);
        const half = wide * (1 - t * 0.55);
        const traits = [MOSS, 0.55 + 0.45 * t, t * Math.min(1, size * 1.6), age * t] as const;
        const now = r === rows ? [corner(p, n, way, [0, t], traits, root)] : [-1, 1].map((s) => corner(p.clone().addScaledVector(flat, s * half), n, way, [s, t], traits, root));
        if (r) {
          index.push(before[0], before[1], now[0]);
          if (now.length > 1) index.push(before[1], now[1], now[0]);
        }
        before = now;
      }
    },
    /** A small leaf on a short stalk, folded along its rib, with a drip tip. */
    leaf(at: Vector3, way: Vector3, face: Vector3, size: number, chance: number, root: Vector3) {
      const side = new Vector3().crossVectors(way, face).normalize();
      const n = new Vector3().crossVectors(side, way).normalize();
      const first = position.length / 3;
      for (const [t, s] of [[-0.25, 0], [0.02, 0], [0.24, -0.36], [0.24, 0], [0.24, 0.36], [0.62, -0.27], [0.62, 0], [0.62, 0.27], [1, 0]] as const) {
        const p = at.clone().addScaledVector(way, size * (t + 0.25)).addScaledVector(side, size * s).addScaledVector(n, size * (Math.abs(s) * 0.35 - 0.24 * t * t));
        corner(p, n.clone().addScaledVector(side, -s).normalize(), way, [Math.max(0, t), s * 2.6], [LEAF, 0.9, 0.25 + 0.75 * Math.max(0, t), chance], root);
      }
      for (const [a, b, c] of [[1, 2, 3], [1, 3, 4], [2, 5, 6], [2, 6, 3], [3, 6, 7], [3, 7, 4], [5, 8, 6], [6, 8, 7]]) index.push(first + a, first + b, first + c);
    },
    build(air: Air) {
      const geometry = new BufferGeometry();
      for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['along', along, 3], ['skin', skin, 2], ['own', own, 4], ['root', root, 3]] as const) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      geometry.boundingSphere!.radius += 0.6;
      return new Mesh(geometry, shared(air, 'wood', () => woodShaders));
    },
  };
  return self;
}

const woodShaders = {
  vertexShader: /* glsl */ `${COMMON}
attribute vec3 along, root;
attribute vec2 skin;
// Its sort (0 furrowed bark, 1 smooth bark, 2 moss, 3 a leaf), how open to the light, how freely it moves, and how mossy it is, or a leaf's own chance.
attribute vec4 own;
varying vec3 vWorld, vRest, vNormalW, vAlong;
varying vec2 vUv;
varying vec4 vOwn;
varying float vMist;
void main() {
  vec3 w = (modelMatrix * vec4(position, 1.0)).xyz, r = (modelMatrix * vec4(root, 1.0)).xyz;
  vRest = w;
  float g = gust(r.xz), beat = r.x * 1.7 + r.z * 2.3;
  // Long things swing slowly. Moss trembles at its tips, and leaves flutter.
  vec3 swing = vec3(sin(uTime * 0.37 + beat), 0.0, cos(uTime * 0.29 + beat * 1.3)) * (0.10 + 0.22 * g);
  swing += vec3(0.83, 0.0, 0.31) * g * 0.25;
  if (own.x > 1.5) swing = swing * 0.35 + vec3(sin(uTime * 1.1 + position.x * 5.0), 0.1, cos(uTime * 0.9 + position.z * 5.0)) * (0.02 + 0.06 * g);
  if (own.x > 2.5) swing *= 0.5;
  w += swing * own.z;
  vUv = skin;
  vWorld = w;
  vNormalW = mat3(modelMatrix) * normal;
  vAlong = mat3(modelMatrix) * along;
  vOwn = own;
  vMist = mistFor(r, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
  fragmentShader: /* glsl */ `${COMMON}${LIGHT}${FADE}${BARK}
varying vec3 vWorld, vRest, vNormalW, vAlong;
varying vec2 vUv;
varying vec4 vOwn;
varying float vMist;
void main() {
  vec3 n = normalize(vNormalW), along = normalize(vAlong);
  float side = gl_FrontFacing ? 1.0 : -1.0;
  float grown = step(1.5, vOwn.x), leafy = step(2.5, vOwn.x);
  // Every sort is worked out, because the look-ups can't stand in a branch.
  Wood w = barkAt(vUv, n, normalize(cross(n, along)), along, clamp(vOwn.x, 0.0, 1.0), 0.2, vOwn.w * (0.95 + 0.95 * n.y), vOwn.y, vRest);
  vec3 c = litWood(w, vWorld);
  float speck = noise3(vRest * 11.0);
  if (leafy > 0.5) {
    float rib = 1.0 - smoothstep(0.03, 0.16, abs(vUv.y));
    vec3 blade = mix(vec3(0.20, 0.38, 0.17), vec3(0.45, 0.58, 0.25), vOwn.w) * (1.0 + 0.25 * rib) * (0.9 + 0.1 * sign(vUv.y));
    c = lit(blade, vec3(0.60, 0.68, 0.18), n * side, vOwn.y, 1.0, vWorld);
  } else if (grown > 0.5) {
    // A wisp of moss: grey-green, paler towards its tip.
    vec3 wisp = mix(mix(vec3(0.20, 0.31, 0.19), vec3(0.50, 0.57, 0.24), speck), vec3(0.52, 0.57, 0.40), vOwn.w);
    c = lit(wisp, vec3(0.62, 0.66, 0.30), n * side, vOwn.y, 0.8, vWorld);
  }
  gl_FragColor = air(c, vMist, behind(vWorld));
}`,
};

/** A point on a bough, the way it runs there, and how thick it is. */
const boughCurve = (points: readonly Vector3[]) => new CatmullRomCurve3([...points], false, 'centripetal');

/** A great limb along a curve, mossy on top, with wisps hanging below. Both its ends run out into twigs. Built in the coordinates of its points. One draw call. */
export function createBough(air: Air, points: readonly Vector3[], radius: number, { moss = 0.8, wisps = 9, end = 0.3, seed = 5 }: BoughOptions = {}) {
  const rich = air.quality === 'rich';
  const random = createRandom(seed);
  const wood = createWood();
  const curve = boughCurve(points);
  const long = curve.getLength();
  const steps = Math.round(rich ? clamp(long / (radius * 0.42), 28, 150) : clamp(long / (radius * 1.1), 12, 44));
  const root = curve.getPointAt(0.5);
  // Never quite straight: it kinks where side branches once left it.
  const bends = Array.from({ length: 14 }, () => new Vector3(random.between(-1, 1), random.between(-1, 1), random.between(-1, 1)));
  const path = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const at = curve.getPointAt(t);
    const k = t * 12;
    const held = radius * 0.22 * smooth(0, 0.08, t) * smooth(1, 0.92, t);
    return at.addScaledVector(bends[Math.floor(k)], (1 - smooth(0, 1, k % 1)) * held).addScaledVector(bends[Math.floor(k) + 1], smooth(0, 1, k % 1) * held);
  });
  // The last stretch at each end narrows to a twig, so there's never a cut end to look at.
  const narrow = Math.min(0.3, Math.max(0.5, radius * 7) / long);
  const thickAt = (t: number) => radius * mix(1, end, Math.pow(t, 0.8)) * (1 + 0.5 * Math.exp(-t * 16)) * mix(0.03, 1, Math.pow(smooth(1, 1 - narrow, t), 0.6));
  // A great bough starts inside a trunk. A small one may start anywhere, so it begins as a twig too.
  const startAt = (t: number) => Math.sqrt(smooth(-0.002, Math.min(0.3, (radius * (radius < 0.25 ? 9 : 1.3)) / long), t));
  const sides = rich ? 22 : 10;
  const lumps = Array.from({ length: 24 }, () => random.between(-1, 1));
  const lumpAt = (v: number) => mix(lumps[Math.floor(v) % 24], lumps[(Math.floor(v) + 1) % 24], smooth(0, 1, v % 1));
  const knots = Array.from({ length: Math.round(clamp(long * 1.1, 2, 12)) }, () => ({ t: random(), a: random.between(-0.4, 3.6), big: random.between(0.1, 0.3) }));
  wood.tube(
    path,
    sides,
    root,
    (t, a) => {
      // Cushions of moss swell the upper side.
      const lump = lumpAt(t * long * 2.2 + 5 + Math.sin(a) * 1.7);
      const top = Math.max(0, Math.sin(a)) * moss;
      let r = thickAt(t) * startAt(t) * (1 + 0.06 * lump + 0.05 * Math.sin(a * 2 + t * 9));
      if (rich) for (const k of knots) r += thickAt(t) * k.big * Math.exp(-(((t - k.t) * long) ** 2) / (radius * radius * 0.5) - (1 - Math.cos(a - k.a)) * 5);
      return [r, r + top * thickAt(t) * (0.1 + 0.1 * lump)];
    },
    (_, a) => [0.6, 0.62 + 0.38 * smooth(-0.9, 0.4, Math.sin(a)), 0, moss],
    seed,
  );
  const [d, side] = [new Vector3(), new Vector3()];
  const sideways = () => {
    side.crossVectors(d, DOWN);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    return side.normalize();
  };
  // Side twigs that fork off towards the end, each with a few leaves of its own.
  const forks = Math.round(clamp(long * (rich ? 1.6 : 0.7), 2, rich ? 16 : 6));
  for (let i = 0; i < forks; i++) {
    const t = i % 4 === 3 && radius < 0.25 ? random.between(0.01, 0.12) : mix(0.3, 0.985, Math.pow((i + random()) / forks, 0.6));
    curve.getTangentAt(t, d);
    sideways();
    const a = (i % 2 ? 1 : -1) * random.between(0.5, 1.4);
    const way = d.clone().multiplyScalar(0.9).addScaledVector(DOWN, -Math.cos(a) * 0.8).addScaledVector(side, Math.sin(a)).normalize();
    const size = random.between(0.35, 0.8) * (0.4 + radius * 1.5);
    const from = curve.getPointAt(t);
    const bend = new Vector3(random.between(-1, 1), random.between(-0.6, 0.6), random.between(-1, 1)).multiplyScalar(size * 0.14);
    const at = (k: number) => from.clone().addScaledVector(way, size * k).addScaledVector(DOWN, size * 0.16 * k * k).addScaledVector(bend, Math.sin(k * 4.4));
    const thick = Math.min(0.02 + radius * 0.06, thickAt(t) * 0.6);
    const rows = rich ? 8 : 4;
    wood.tube(Array.from({ length: rows + 1 }, (_, k) => at(k / rows)), rich ? 6 : 3, root, (k) => [thick * (1 - 0.86 * k), thick * (1 - 0.86 * k)], (k) => [0.8, 0.9, k * 0.2, moss * 0.5 * (1 - k)], seed + i);
    const leaves = rich ? 7 : 3;
    for (let l = 0; l < leaves; l++) {
      const k = mix(0.35, 1, (l + 1) / leaves);
      const s = l === leaves - 1 ? 0 : l % 2 ? 1 : -1;
      const out = way.clone().addScaledVector(side, s * 0.9).addScaledVector(DOWN, random.between(-0.35, 0.15)).normalize();
      wood.leaf(at(k), out, new Vector3(random.between(-0.4, 0.4), 1, random.between(-0.4, 0.4)).normalize(), random.between(0.09, 0.15), random(), root);
    }
  }
  let t = 0.02;
  while (t < 0.98 && wisps) {
    // They hang in clumps, with bare bark between.
    const clump = Math.round(random.between(3, 9));
    const size = random.between(0.35, 1) * (0.25 + radius * 1.4);
    for (let i = 0; i < clump * (rich ? 5 : 1); i++) {
      const k = clamp(t + random.between(-0.18, 0.18) / long);
      curve.getTangentAt(k, d);
      sideways();
      const a = random.between(-1.1, 1.1);
      const r = thickAt(k) * 0.93;
      const at = curve.getPointAt(k).addScaledVector(DOWN, Math.cos(a) * r).addScaledVector(side, Math.sin(a) * r);
      const way = new Vector3().copy(DOWN).addScaledVector(side, Math.sin(a) * 0.25 + random.between(-0.1, 0.1)).addScaledVector(d, random.between(-0.15, 0.15)).normalize();
      wood.blade(at, way, d.clone().applyAxisAngle(DOWN, random.between(-0.8, 0.8)), size * random.between(0.25, 1), random.between(0.008, 0.02) * (rich ? 0.34 : 0.8), 0, 1, root, rich ? 5 : 3);
    }
    t += clump / wisps / long;
  }
  // A short fringe of moss softens the outline on top.
  const many = Math.min(rich ? 1600 : 1e9, long * (rich ? 110 : 14) * moss);
  for (let i = 0; i < many; i++) {
    const k = random();
    curve.getTangentAt(k, d);
    sideways();
    const a = random.between(-1.7, 1.7);
    const r = thickAt(k) * (0.98 + 0.12 * moss * Math.max(0, Math.cos(a)));
    const out = new Vector3().addScaledVector(DOWN, -Math.cos(a)).addScaledVector(side, Math.sin(a));
    const at = curve.getPointAt(k).addScaledVector(out, r);
    const way = out.clone().addScaledVector(d, random.between(-0.7, 0.7)).addScaledVector(side, random.between(-0.4, 0.4)).normalize();
    wood.blade(at, way, d.clone().applyAxisAngle(out, random() * 3), random.between(0.03, 0.1), random.between(0.006, 0.014) * (rich ? 0.7 : 1), random.between(0, 0.05), 0.25, root, rich ? 2 : 3);
  }
  return wood.build(air);
}

/** Places along and round a bough for leafy twigs, which grow outward and up with their faces to the light. `radius` and `end` are the bough's own. */
export function twigs(random: Random, points: readonly Vector3[], count: number, radius = 0.2, end = 0.3): Planting[] {
  const curve = boughCurve(points);
  const up = new Vector3(0, 1, 0);
  return Array.from({ length: count }, (_, i) => {
    // Few near the trunk, more towards the end, where the light is.
    const t = clamp(mix(0.12, 1, Math.pow((i + random()) / count, 0.75)), 0, 0.995);
    const d = curve.getTangentAt(t);
    const side = new Vector3().crossVectors(d, up).normalize();
    const over = new Vector3().crossVectors(side, d).normalize();
    // Left and right in turn, seldom straight up, never down.
    const a = (i % 2 ? 1 : -1) * random.between(0.35, 1.75);
    const out = new Vector3().addScaledVector(over, Math.cos(a)).addScaledVector(side, Math.sin(a));
    const at = curve.getPointAt(t).addScaledVector(out, radius * mix(1, end, Math.pow(t, 0.8)) * 0.85 * smooth(1.02, 0.86, t));
    const way = out.clone().addScaledVector(d, mix(0.35, 1.5, t) * random.between(0.7, 1.2)).addScaledVector(up, 0.45).normalize();
    const face = up.clone().addScaledVector(out, 0.25).addScaledVector(way, -way.dot(up) - 0.25 * way.dot(out)).normalize();
    const across = new Vector3().crossVectors(way, face).normalize();
    face.crossVectors(across, way);
    return {
      at: [at.x, at.y, at.z],
      turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across, way, face)),
      size: random.between(0.7, 1.15),
      hue: random.between(-0.5, 0.7),
      value: random.between(0.82, 1.15),
    };
  });
}

/** Lianas that hang from one place to another. Most are ropes of two or three strands, and some are flat and wavy like a ladder. One draw call. */
export function createLianas(air: Air, items: readonly LianaItem[]) {
  const rich = air.quality === 'rich';
  const wood = createWood();
  items.forEach(({ from, to, sag, radius }, i) => {
    const random = createRandom(i * 97 + 13);
    // It comes down out of the nearest crown, and only then hangs from one place to the other.
    const host = crownsOf(air).reduce<{ cost: number; at?: Vector3 }>((best, c) => {
      const way = new Vector3(from.x - c.at[0], 0, from.z - c.at[2]);
      const cost = way.length() - c.radius * 0.8;
      if (cost >= best.cost) return best;
      way.setLength(Math.min(way.length(), c.radius * 0.6));
      return { cost, at: new Vector3(c.at[0] + way.x, Math.max(from.y + 1, c.at[1] + c.radius * (c.tall ?? 1) * 0.34), c.at[2] + way.z) };
    }, { cost: 9 }).at;
    const above = host ? from.distanceTo(host) : 0;
    const hung = from.distanceTo(to) + sag;
    const long = hung + above;
    const split = above / long;
    const knee = host?.clone().lerp(from, 0.3).setY(mix(from.y, host.y, 0.4));
    const sort = i % 5 === 1 ? 'wound' : i % 5 === 3 ? 'ladder' : 'plain';
    const steps = rich ? Math.round(clamp(long / (sort === 'ladder' ? 0.13 : 0.2), 20, 230)) : Math.round(clamp(long / (sort === 'plain' ? 0.9 : 0.5), 10, sort === 'plain' ? 24 : 40));
    const bends = Array.from({ length: 4 }, () => random.between(-1, 1));
    const wander = Math.min(0.28, long * 0.018);
    const root = from.clone().lerp(to, 0.5);
    const middle = (whole: number) => {
      if (host && knee && whole < split) {
        const k = whole / split;
        return new Vector3().addScaledVector(host, (1 - k) * (1 - k)).addScaledVector(knee, 2 * k * (1 - k)).addScaledVector(from, k * k);
      }
      const t = (whole - split) / (1 - split);
      const held = Math.sin(Math.PI * t);
      const p = from.clone().lerp(to, t);
      p.y -= sag * 4 * t * (1 - t);
      p.x += held * wander * (bends[0] * Math.sin(t * 7 + bends[1] * 3) + 0.4 * Math.sin(t * 17 + bends[2] * 5));
      p.z += held * wander * (bends[2] * Math.sin(t * 6 + bends[3] * 3) + 0.4 * Math.cos(t * 15 + bends[1] * 5));
      return p;
    };
    const flex = Math.min(1.4, long * 0.09);
    const traits = (t: number) => [i % 3 === 0 ? 0 : 0.7, 0.9, Math.sin(Math.PI * t) * flex, 0.35 + 0.25 * bends[3]] as const;
    /** It thins out at both ends, where it winds into a crown or hangs free. */
    const ends = (t: number) => Math.sqrt(smooth(-0.004, 0.03, t) * smooth(1.004, 0.86, t));
    const line = (way: (t: number) => Vector3) => Array.from({ length: steps + 1 }, (_, s) => way(s / steps));
    const rope = (strands: number, part: number, turns: number) => {
      for (let s = 0; s < strands; s++) {
        const half = (s / strands) * Math.PI * 2;
        const thick = radius * part * (1 - 0.14 * s);
        // Here and there a strand works itself loose from the others.
        const loose = (t: number) => radius * 0.68 * (1 + (rich ? 1.5 : 0) * Math.pow(Math.max(0, Math.sin(t * long * 0.8 + s * 2.4)), 8)) * ends(t);
        wood.tube(line((t) => middle(t).add(new Vector3(Math.cos(t * turns * 6.283 + half), 0, Math.sin(t * turns * 6.283 + half)).multiplyScalar(loose(t)))), rich ? 7 : 5, root, (t) => [thick * ends(t), thick * ends(t)], traits, i + half);
      }
    };
    if (sort === 'wound') rope(2, 0.7, long * (rich ? 0.72 : 0.55));
    else if (sort === 'ladder') {
      // Its flat stem waves from side to side, as Bauhinia's does.
      const axis = new Vector3(bends[0], 0, bends[1] + 0.01).normalize();
      wood.tube(line((t) => middle(t).addScaledVector(axis, Math.sin(t * long * 7.5) * radius * 0.9 * ends(t))), rich ? 9 : 6, root, (t, a) => [radius * 1.5 * ends(t), radius * (0.45 + (rich ? 0.14 * Math.cos(a * 2) : 0)) * ends(t)], traits, i);
    } else if (rich) rope(3, 0.58, long * 0.5);
    else wood.tube(line(middle), 6, root, (t) => { const r = radius * (1 + 0.1 * Math.sin(t * long * 3)) * ends(t); return [r, r]; }, traits, i);
    if (!rich) return;
    // Rootlets in tufts, and small leaves in pairs.
    const way = new Vector3();
    for (let k = 0; k < long * 7; k++) {
      const t = clamp(Math.floor(random() * long * 0.8) / (long * 0.8) + random.between(0, 0.3) / long, 0.03, 0.97);
      way.set(random.between(-1, 1), random.between(-1.6, -0.3), random.between(-1, 1)).normalize();
      wood.blade(middle(t).addScaledVector(way, radius * 0.9), way, new Vector3(way.z, 0, -way.x).normalize(), random.between(0.05, 0.32), 0.0035, random.between(0.02, 0.16), 0.5, root, 4);
    }
    for (let k = 0; k < long * 1.5; k++) {
      const t = random.between(0.03, 0.97);
      const turn = random() * 6.28;
      for (const s of [0, Math.PI]) {
        way.set(Math.cos(turn + s), random.between(-0.5, 0.35), Math.sin(turn + s)).normalize();
        wood.leaf(middle(t).addScaledVector(way, radius * 0.8), way.clone(), new Vector3(random.between(-0.4, 0.4), 1, random.between(-0.4, 0.4)).normalize(), random.between(0.07, 0.15), random(), root);
      }
    }
  });
  return wood.build(air);
}
