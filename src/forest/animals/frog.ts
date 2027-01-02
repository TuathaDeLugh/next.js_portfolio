import { BufferAttribute, type BufferGeometry, Euler, Group, Matrix4, Mesh, Quaternion, Sphere, Vector3 } from 'three';
import { type Air, clamp, createMould, createPaint, createRandom, type Creature, type Frame, mix, smooth } from '../kit';
import type { Quality } from '../quality';
import type { Ball } from '../shy';

// The frog's own space: +z is where it looks, +y is up, and its back is level. `BODY` tips it up on its arms.
const EYE = { x: 0.0345, y: 0.0235, z: 0.0605, r: 0.0192 } as const;
const PITCH = 0.44;
/** The middle of its body above the leaf. */
const STANDS = 0.0565;

/* ---------- the shape of its body ---------- */

/** A distance to an egg: its middle and its three half sizes. Close enough near the surface. */
const egg = (x: number, y: number, z: number, [cx, cy, cz, rx, ry, rz]: readonly number[]) => {
  const [a, b, c] = [x - cx, y - cy, z - cz];
  const near = Math.hypot(a / rx, b / ry, c / rz);
  return (near * (near - 1)) / Math.max(1e-6, Math.hypot(a / rx ** 2, b / ry ** 2, c / rz ** 2));
};
/** The two surfaces flow into each other over a distance of about k. */
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const EGGS: readonly (readonly [readonly number[], number])[] = [
  // Belly, chest, the hump over the hips, the end of the back.
  [[0, -0.003, -0.034, 0.035, 0.0285, 0.056], 0],
  [[0, 0, 0.018, 0.0375, 0.029, 0.043], 0.03],
  [[0, 0.011, -0.056, 0.0215, 0.0215, 0.03], 0.024],
  [[0, 0, -0.1, 0.014, 0.0115, 0.019], 0.03],
  // Skull, snout, lower jaw.
  [[0, 0.0055, 0.06, 0.0405, 0.0195, 0.037], 0.022],
  [[0, 0.0048, 0.091, 0.0215, 0.0118, 0.0155], 0.022],
  [[0, -0.0075, 0.062, 0.032, 0.014, 0.036], 0.014],
];
function body(x: number, y: number, z: number) {
  let d = 9;
  for (const [shape, k] of EGGS) d = k ? melt(d, egg(x, y, z, shape), k) : egg(x, y, z, shape);
  // The sockets of the eyes stand out from the head.
  const socket = Math.hypot(Math.abs(x) - EYE.x + 0.0042, y - EYE.y + 0.0012, z - EYE.z + 0.0022) - EYE.r * 0.995;
  d = melt(d, socket, 0.012);
  // A ridge from the eye to the nostril.
  const k = clamp((z - 0.066) / 0.03);
  const ridge = Math.hypot(Math.abs(x) - mix(0.022, 0.009, k), y - mix(0.021, 0.0125, k), z - mix(0.066, 0.096, k)) - 0.005;
  return melt(d, ridge, 0.014);
}

/** Wraps a skin round wherever `field` is below 0: one corner in each cell the surface passes through, pulled onto the surface. */
function skinOf(field: (x: number, y: number, z: number) => number, from: readonly number[], cells: readonly number[], cell: number) {
  const [nx, ny, nz] = cells;
  const at = (i: number, j: number, k: number) => i + (nx + 1) * (j + (ny + 1) * k);
  const value = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; ) {
    const d = field(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell);
    // Far from the skin, the next few cells can't hold any of it.
    for (let skip = Math.max(1, Math.floor((Math.abs(d) * 0.5) / cell)); skip && i <= nx; skip--, i++) value[at(i, j, k)] = d;
  }
  const corner = new Int32Array(value.length).fill(-1);
  const points: Vector3[] = [];
  const normals: Vector3[] = [];
  const slope = (p: Vector3) => {
    const e = 0.0006;
    return new Vector3(field(p.x + e, p.y, p.z) - field(p.x - e, p.y, p.z), field(p.x, p.y + e, p.z) - field(p.x, p.y - e, p.z), field(p.x, p.y, p.z + e) - field(p.x, p.y, p.z - e)).divideScalar(2 * e);
  };
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const p = new Vector3();
        let crossings = 0;
        for (let axis = 0; axis < 3; axis++)
          for (const u of [0, 1])
            for (const v of [0, 1]) {
              const a = [u, v];
              a.splice(axis, 0, 0);
              const b = [u, v];
              b.splice(axis, 0, 1);
              const [da, db] = [value[at(i + a[0], j + a[1], k + a[2])], value[at(i + b[0], j + b[1], k + b[2])]];
              if (da < 0 === db < 0) continue;
              const t = da / (da - db);
              p.add(new Vector3(i + mix(a[0], b[0], t), j + mix(a[1], b[1], t), k + mix(a[2], b[2], t)));
              crossings++;
            }
        if (!crossings) continue;
        p.multiplyScalar(cell / crossings).add(new Vector3(from[0], from[1], from[2]));
        for (let pull = 0; pull < 3; pull++) {
          const g = slope(p);
          p.addScaledVector(g, (-0.9 * field(p.x, p.y, p.z)) / Math.max(0.2, g.lengthSq()));
        }
        corner[at(i, j, k)] = points.length;
        points.push(p);
        normals.push(slope(p).normalize());
      }
  const faces: number[][] = [];
  for (let k = 1; k < nz; k++)
    for (let j = 1; j < ny; j++)
      for (let i = 1; i < nx; i++) {
        const here = value[at(i, j, k)] < 0;
        const quad = (next: number, a: number, b: number, c: number, d: number) => {
          if (here !== value[next] < 0) faces.push(here ? [a, b, c, d] : [d, c, b, a]);
        };
        quad(at(i + 1, j, k), corner[at(i, j - 1, k - 1)], corner[at(i, j, k - 1)], corner[at(i, j, k)], corner[at(i, j - 1, k)]);
        quad(at(i, j + 1, k), corner[at(i - 1, j, k - 1)], corner[at(i - 1, j, k)], corner[at(i, j, k)], corner[at(i, j, k - 1)]);
        quad(at(i, j, k + 1), corner[at(i - 1, j - 1, k)], corner[at(i, j - 1, k)], corner[at(i, j, k)], corner[at(i - 1, j, k)]);
      }
  return { points, normals, faces };
}

/* ---------- its legs ---------- */

/** Arms first, then legs; left (+x) and right (-x). */
interface Limb {
  /** In the body's space. */
  root: Vector3;
  /** At rest, in the space of the seat: the middle joint, the wrist or heel, and the foot. */
  knee: Vector3;
  heel: Vector3;
  foot: Vector3;
  /** Which way its toes point, from straight ahead. */
  splay: number;
  back: boolean;
}
const limbOf = (side: number, back: boolean): Limb =>
  back
    ? { root: new Vector3(side * 0.018, -0.001, -0.083), knee: new Vector3(side * 0.086, 0.052, 0.018), heel: new Vector3(side * 0.05, 0.014, -0.086), foot: new Vector3(side * 0.088, 0.0065, -0.034), splay: side * 0.78, back }
    : { root: new Vector3(side * 0.029, -0.01, 0.026), knee: new Vector3(side * 0.064, 0.038, 0.014), heel: new Vector3(side * 0.052, 0.016, 0.064), foot: new Vector3(side * 0.053, 0.0065, 0.079), splay: side * 0.3, back };
const LIMBS = [limbOf(1, false), limbOf(-1, false), limbOf(1, true), limbOf(-1, true)];

/** How thick a leg is from its root (0) over knee (1) and heel (2) to the foot (3): across its hinge, and along it. */
const THICK_BACK = [
  [0, 0.016, 0.0135],
  [0.25, 0.0182, 0.0148],
  [0.55, 0.0162, 0.0134],
  [0.82, 0.0114, 0.0102],
  [1, 0.0092, 0.0092],
  [1.16, 0.0098, 0.0094],
  [1.4, 0.012, 0.0104],
  [1.68, 0.0089, 0.0082],
  [1.9, 0.0056, 0.0056],
  [2.1, 0.0056, 0.0056],
  [2.5, 0.0048, 0.005],
  [2.82, 0.0052, 0.0066],
  [3, 0.0044, 0.0078],
] as const;
const THICK_FRONT = [
  [0, 0.0108, 0.0098],
  [0.4, 0.0086, 0.0082],
  [0.8, 0.0067, 0.0067],
  [1, 0.0066, 0.0066],
  [1.2, 0.0074, 0.0072],
  [1.5, 0.0078, 0.0074],
  [1.8, 0.0056, 0.0056],
  [2.05, 0.0048, 0.005],
  [2.5, 0.0049, 0.0062],
  [3, 0.0042, 0.0072],
] as const;

/** How far along bone `k` the point `s` of a leg is, with the corners rounded off, and how fast it gets there. */
function share(s: number, k: number): [number, number] {
  const u = s - k;
  const w = 0.2;
  if (k > 0 && u < w) return u <= -w ? [0, 0] : [(u + w) ** 2 / (4 * w), (u + w) / (2 * w)];
  if (k < 2 && u > 1 - w) return u >= 1 + w ? [1, 0] : [1 - (1 + w - u) ** 2 / (4 * w), (1 + w - u) / (2 * w)];
  return [u, 1];
}

/** The toes: which way each points, and how long it is. */
const TOES = {
  front: [[-0.95, 0.023], [-0.28, 0.029], [0.3, 0.039], [0.88, 0.031]],
  back: [[-0.92, 0.023], [-0.5, 0.031], [-0.1, 0.041], [0.28, 0.05], [0.72, 0.04]],
} as const;

/**
 * The whole frog but for its eyes. `a` is (0 body, 1 leg, 2 foot; which leg; two numbers of its own) and `b` is (slope, green, along, pad).
 * In a leg, position and normal hold how far along each bone a corner is and which way the leg runs there, so that the legs can bend anywhere.
 */
function frogShape(rich: boolean) {
  const m = createMould();
  const [a, b]: number[][] = [[], []];
  type Four = [number, number, number, number];
  /** Gives the same numbers to every corner made since the last time. */
  const note = (forA: Four, forB: Four) => {
    while (b.length < m.corners * 4) {
      a.push(...forA);
      b.push(...forB);
    }
  };
  const cell = rich ? 0.0054 : 0.0086;
  const wide = rich ? 22 : 14;
  const skin = skinOf(body, [(-wide * cell) / 2, -0.0465, -0.131], rich ? [wide, 20, 48] : [wide, 12, 30], cell);
  skin.points.forEach((p, i) => {
    const n = skin.normals[i];
    m.corner([p.x, p.y, p.z], [n.x, n.y, n.z]);
    const throat = smooth(0.02, 0.05, p.z) * smooth(0.1, 0.075, p.z) * smooth(-0.001, -0.014, p.y);
    const side = smooth(0.03, 0, p.z) * smooth(-0.09, -0.05, p.z) * Math.abs(n.x);
    note([0, 0, throat, side], [0, 0, 0, 0]);
  });
  skin.faces.forEach((f) => m.face(...f));

  LIMBS.forEach((limb, which) => {
    const side = Math.sign(limb.foot.x);
    // The same bones as at rest, to find out which side of the leg the sky sees.
    const bones = [limb.knee.clone().sub(rootAtRest(limb)), limb.heel.clone().sub(limb.knee), limb.foot.clone().sub(limb.heel)];
    const hinge = new Vector3().crossVectors(bones[0], bones[1]).normalize();
    const sides = rich ? 18 : limb.back ? 9 : 8;
    const first = m.corners;
    const rings = rich ? rounder(limb.back ? THICK_BACK : THICK_FRONT) : limb.back ? THICK_BACK : THICK_FRONT;
    rings.forEach(([s, high, across], r) => {
      const parts = [0, 1, 2].map((k) => share(s, k));
      const run = new Vector3();
      parts.forEach(([, speed], k) => run.addScaledVector(bones[k], speed));
      run.normalize();
      const u = hinge.clone().addScaledVector(run, -hinge.dot(run)).normalize();
      const v = new Vector3().crossVectors(run, u);
      const [before, after] = [rings[Math.max(0, r - 1)], rings[Math.min(rings.length - 1, r + 1)]];
      const slope = (after[1] - before[1]) / ((after[0] - before[0]) * (limb.back ? 0.085 : 0.045));
      for (let q = 0; q <= sides; q++) {
        const t = (q / sides) * Math.PI * 2;
        const out = new Vector3().addScaledVector(u, Math.cos(t)).addScaledVector(v, Math.sin(t));
        // Green where the sky and the passer-by see it, and bright where it hides them when it sits.
        const green = out.dot(new Vector3(side * 0.5, 0.86, limb.back ? -0.1 : 0.1));
        m.corner([parts[0][0], parts[1][0], parts[2][0]], [parts[0][1], parts[1][1], parts[2][1]]);
        note([1, which, Math.cos(t) * across, Math.sin(t) * high], [slope, green, s, 0]);
        if (!r || q === sides) continue;
        const c = first + (r - 1) * (sides + 1) + q;
        m.face(c, c + 1, c + sides + 2, c + sides + 1);
      }
    });
    // Toes with round pads, and a little web between them. They lie in the space of the foot.
    const toes = limb.back ? TOES.back : TOES.front;
    const tip = (angle: number, far: number, y: number) => [side * Math.sin(angle) * far, y, Math.cos(angle) * far] as const;
    const thick = limb.back ? 1 : 1.08;
    toes.forEach(([angle, long], t) => {
      if (rich) {
        // A thin toe with a knuckle or two, and at its end a soft round pad that spreads on the leaf.
        m.loft(
          Array.from({ length: 19 }, (_, i) => {
            const k = mix(-0.08, 1.27, Math.sin((i / 18) * 1.5708));
            const pad = smooth(0.86, 1.0, k);
            const end = Math.sqrt(Math.max(0, 1 - clamp((k - 1.03) / 0.24) ** 2));
            const knuckle = 1 + 0.16 * Math.exp(-(((k - 0.45) / 0.07) ** 2)) + 0.14 * Math.exp(-(((k - 0.72) / 0.05) ** 2));
            const thin = mix(0.0043, 0.0027, smooth(0, 0.8, k)) * knuckle;
            const y = mix(0.0008 + 0.0034 * Math.sin(Math.PI * clamp(k / 0.85)), -0.0034, pad);
            return { at: tip(angle * mix(0.55, 1, smooth(0, 0.45, k)), long * k, y), wide: (mix(thin, 0.0071 * end + 0.0002, pad) + 0.0001) * thick, high: mix(thin * 0.92, 0.0031 * end + 0.0002, pad) };
          }),
          12,
        );
      } else m.loft(
        [
          { at: tip(angle * 0.5, -0.003, 0.0005), wide: 0.0044 * thick, high: 0.004 },
          { at: tip(angle, long * 0.42, 0.0034), wide: 0.0035 * thick, high: 0.0032 },
          { at: tip(angle, long * 0.79, 0.0004), wide: 0.0028 * thick, high: 0.0026 },
          { at: tip(angle, long * 0.93, -0.002), wide: 0.0054 * thick, high: 0.0032 },
          { at: tip(angle, long * 1.06, -0.0028), wide: 0.0068 * thick, high: 0.0035 },
          { at: tip(angle, long * 1.2, -0.0033), wide: 0.0049 * thick, high: 0.0026 },
          { at: tip(angle, long * 1.27, -0.0038), wide: 0.0006, high: 0.0004 },
        ],
        5,
      );
      note([2, which, 0, 0], [0, 0, long, 1]);
      if (!t) return;
      const [beside, short] = toes[t - 1];
      const up = [0, 1, 0] as const;
      const corners = [[0, 0.001, 0] as const, tip(beside, short * 0.55, 0.002), tip((angle + beside) / 2, (long + short) * 0.17, 0), tip(angle, long * 0.55, 0.002)];
      m.face(...corners.map((c) => m.corner(c, up)));
      note([2, which, 0, 0], [0, 0, 0, 0]);
    });
  });
  const geometry = m.build();
  geometry.setAttribute('a', new BufferAttribute(new Float32Array(a), 4));
  geometry.setAttribute('b', new BufferAttribute(new Float32Array(b), 4));
  return geometry;
}

/** The same leg with two more rings between every two, on a smooth curve. */
function rounder(rings: readonly (readonly [number, number, number])[]) {
  return Array.from({ length: (rings.length - 1) * 3 + 1 }, (_, i): [number, number, number] => {
    const at = Math.min(rings.length - 2, Math.floor(i / 3));
    const f = i / 3 - at;
    const [a, b, c, d] = [-1, 0, 1, 2].map((j) => rings[clamp(at + j, 0, rings.length - 1)]);
    const through = (k: number) => b[k] + 0.5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + f * (3 * (b[k] - c[k]) + d[k] - a[k])));
    return [mix(b[0], c[0], f), through(1), through(2)];
  });
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const rootAtRest = (limb: Limb) => limb.root.clone().applyAxisAngle(X, -PITCH).add(new Vector3(0, STANDS, 0));

/** Both eyes. `a` is where a corner is, seen along the eye's own axis: across, up, and towards you. */
function eyeShape(rich: boolean) {
  const m = createMould();
  for (const side of [-1, 1]) {
    const axis = new Vector3(side * 0.83, 0.17, 0.5).normalize();
    const across = new Vector3().crossVectors(Y, axis).normalize();
    const up = new Vector3().crossVectors(axis, across);
    const [rings, sides] = rich ? [18, 36] : [7, 14];
    const first = m.corners;
    const d = new Vector3();
    for (let r = 0; r <= rings; r++)
      for (let s = 0; s <= sides; s++) {
        const [down, round] = [(r / rings) * 1.95, (s / sides) * Math.PI * 2];
        const [x, y, z] = [Math.sin(down) * Math.cos(round), Math.sin(down) * Math.sin(round), Math.cos(down)];
        d.set(0, 0, 0).addScaledVector(across, x).addScaledVector(up, y).addScaledVector(axis, z);
        m.corner([side * EYE.x + d.x * EYE.r, EYE.y + d.y * EYE.r, EYE.z + d.z * EYE.r], [d.x, d.y, d.z], '#ffffff', [x, y, z, side]);
        if (!r || s === sides) continue;
        const c = first + (r - 1) * (sides + 1) + s;
        if (r === 1) m.face(c, c + sides + 1, c + sides + 2);
        else m.face(c, c + sides + 1, c + sides + 2, c + 1);
      }
  }
  return m.build();
}

/* ---------- the leaves it sits on ---------- */

const BLADE = { from: -0.5, to: 0.62 } as const;
/** How high a blade is above the seat, `x` to the right of its rib and `z` towards its tip. */
const swell = (x: number, z: number) => (z > 0 ? -0.42 : -0.3) * z * z + 0.16 * Math.sqrt(x * x + 0.0001) - 0.0016 - 1.15 * x * x;
const halfWide = (t: number) => 0.168 * Math.sin(Math.PI * t ** 0.84) ** 0.66 * (1 - 0.5 * t ** 4);
/** How freely the plant moves: 0 where the stalk leaves the ground, 1 under the frog. */
const give = (z: number) => ((z + 1.15) / 1.15) ** 1.7;

interface Seat {
  at: Vector3;
  /** How the leaf lies there, and how the frog faces on it. */
  leaf: Quaternion;
  facing: Quaternion;
  feet: { at: Vector3; turn: Quaternion }[];
}
const seatOf = (at: Vector3, [tilt, yaw, roll]: [number, number, number], look: number): Seat => {
  const leaf = new Quaternion().setFromEuler(new Euler(tilt, yaw, roll, 'YXZ'));
  const turn = new Quaternion().setFromAxisAngle(Y, look);
  const facing = leaf.clone().multiply(turn);
  const feet = LIMBS.map(({ foot, splay }) => {
    const on = foot.clone().applyQuaternion(turn);
    on.y += swell(on.x, on.z);
    // Each foot lies along the slope it stands on.
    const e = 0.004;
    const up = new Vector3(swell(on.x - e, on.z) - swell(on.x + e, on.z), 2 * e, swell(on.x, on.z - e) - swell(on.x, on.z + e)).normalize();
    const lie = new Quaternion().setFromUnitVectors(Y, up);
    return { at: on.applyQuaternion(leaf).add(at), turn: leaf.clone().multiply(lie).multiply(turn).multiply(new Quaternion().setFromAxisAngle(Y, splay)) };
  });
  return { at, leaf, facing, feet };
};

/** Two broad leaves on their stalks. `a` is (how freely it moves, how far across -1 to 1, which leaf, how far along). A stalk has 2 for across. */
function leafShape(seats: readonly Seat[], rich: boolean) {
  const m = createMould();
  seats.forEach(({ at, leaf }, which) => {
    const size = which ? 0.86 : 1;
    const put = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(leaf).add(at);
    const [rows, columns] = rich ? [84, [-1, -0.8, -0.6, -0.4, -0.2, -0.07, 0, 0.07, 0.2, 0.4, 0.6, 0.8, 1]] : [26, [-1, -0.5, 0, 0.5, 1]];
    const first = m.corners;
    const surface = (t: number, across: number) => {
      const z = mix(BLADE.from, BLADE.to, t) * size;
      const x = across * Math.max(0.003, halfWide(t)) * size;
      // The edge waves a little.
      return put(x, swell(x, z) + 0.007 * across ** 4 * Math.sin(t * 27 + across * 2), z - Math.abs(across) * 0.012);
    };
    for (let r = 0; r <= rows; r++) {
      // Closer together near both ends, where the outline bends.
      const t = mix(r / rows, smooth(0, 1, r / rows), 0.45);
      for (let c = 0; c < columns.length; c++) {
        const across = columns[c];
        const p = surface(t, across);
        const [e, f] = [0.004, 0.02];
        const n = new Vector3().crossVectors(surface(Math.min(1, t + e), across).sub(surface(Math.max(0, t - e), across)), surface(clamp(t, 0.02, 0.98), across + f).sub(surface(clamp(t, 0.02, 0.98), across - f))).normalize();
        m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], '#ffffff', [give(mix(BLADE.from, BLADE.to, t)), across, which, t]);
        if (!r || !c) continue;
        const q = first + r * columns.length + c;
        m.face(q - columns.length - 1, q - 1, q, q - columns.length);
      }
    }
    // The stalk leaves the blade along its rib, and bends down and back.
    const z = BLADE.from * size;
    const [root, away] = [put(0, swell(0, z) - 0.004, z + 0.05), put(0, swell(0, z) + 0.01, z - 0.16)];
    const foot = new Vector3(0.04 + which * 0.12, -1.2, -2.2 + which * 0.08);
    const bend = away.clone().lerp(foot, 0.18).addScaledVector(away.clone().sub(root), 0.25);
    const from = m.corners;
    const [steps, sides] = rich ? [24, 12] : [9, 5];
    const spine = Array.from({ length: steps + 1 }, (_, i) => {
      // The last stretch goes straight on, down out of the picture and back, behind the next project's leaf.
      if (i === steps) return new Vector3(0.32 + which * 0.04, -7.5, -3.2 + which * 0.1);
      const k = i / (steps - 1);
      const q = 1 - k;
      return root.clone().multiplyScalar(q ** 3).addScaledVector(away, 3 * q * q * k).addScaledVector(bend, 3 * q * k * k).addScaledVector(foot, k ** 3);
    });
    for (let i = 0; i <= steps; i++) {
      const run = spine[Math.min(steps, i + 1)].clone().sub(spine[Math.max(0, i - 1)]).normalize();
      const u = new Vector3().crossVectors(run, X).normalize();
      const v = new Vector3().crossVectors(run, u);
      const thick = mix(0.0055, 0.0125, smooth(0, 0.8, i / (steps - 1))) + (i === steps ? 0.008 : 0);
      for (let s = 0; s <= sides; s++) {
        const t = (s / sides) * Math.PI * 2;
        const n = new Vector3().addScaledVector(u, Math.cos(t)).addScaledVector(v, Math.sin(t));
        const p = spine[i].clone().addScaledVector(n, thick);
        m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], '#ffffff', [give(BLADE.from) * Math.max(0, 1 - i / (steps - 1)) ** 1.5, 2, which, i / steps]);
        if (!i || s === sides) continue;
        const c = from + (i - 1) * (sides + 1) + s;
        m.face(c, c + 1, c + sides + 2, c + sides + 1);
      }
    }
  });
  return m.build();
}

/* ---------- its looks ---------- */

const BEND = /* glsl */ `
vOwn = a;
vMore = b;
vRest = normal;
if (a.x < 0.5) {
  p += n * (uBreath * a.z * 0.0048 - uBreath * a.w * 0.0012);
  p = (uBody * vec4(p, 1.0)).xyz;
  n = mat3(uBody) * n;
} else if (a.x < 1.5) {
  int k = int(a.y + 0.5);
  vec3 j = uJoint[k * 4], d0 = uJoint[k * 4 + 1] - j, d1 = uJoint[k * 4 + 2] - uJoint[k * 4 + 1], d2 = uJoint[k * 4 + 3] - uJoint[k * 4 + 2];
  vec3 run = normalize(d0 * n.x + d1 * n.y + d2 * n.z + 1e-6);
  vec3 u = normalize(uHinge[k] - run * dot(uHinge[k], run));
  vec3 v = cross(run, u);
  vec3 out_ = u * a.z + v * a.w;
  p = j + d0 * p.x + d1 * p.y + d2 * p.z + out_;
  n = normalize(normalize(out_) - run * b.x);
} else {
  int k = int(a.y + 0.5);
  p = uJoint[k * 4 + 3] + turned(uTurn[k], p);
  n = turned(uTurn[k], n);
}`;

const PAINT = /* glsl */ `
n = normalize(vNormalW);
vec3 e = normalize(uEye - vWorld);
vec3 spot = vOwn.x < 0.5 ? vLocal * 48.0 : vec3(vMore.z * 3.0, vMore.y * 1.5, vOwn.y * 5.0);
vec3 green = mix(vec3(0.36, 0.71, 0.13), vec3(0.5, 0.82, 0.19), noise3(spot));
vec3 orange = vec3(0.98, 0.45, 0.1), cream = vec3(1.02, 0.98, 0.8), blue = vec3(0.16, 0.3, 0.74);
if (vOwn.x < 0.5) {
  vec3 q = vLocal;
  float rough = (noise(q.zy * vec2(130.0, 90.0) + q.x * 40.0) - 0.5) * 0.0036;
  // The green comes down to the lip on the head, and stops higher on the flank.
  float edge = mix(0.0055, -0.0035, smoothstep(0.018, 0.05, q.z));
  edge = mix(edge, 0.001, smoothstep(-0.07, -0.095, q.z));
  float d = q.y - edge + rough;
  float flank = smoothstep(0.036, 0.024, q.z);
  float low = smoothstep(-0.0275, -0.0205, d);
  // Cream bars on blue, from the armpit to the groin.
  float bar = smoothstep(0.17, 0.3, abs(fract(q.z * 74.0 + q.y * 9.0 + 0.5 * noise(q.zy * 60.0)) - 0.5));
  vec3 side = mix(mix(blue, vec3(0.3, 0.2, 0.58), smoothstep(-0.006, -0.02, d)), cream, bar * 0.95);
  base = mix(cream, side, flank * low);
  base = mix(base, vec3(0.95, 0.9, 0.5), smoothstep(-0.0026, -0.0012, d) * mix(0.55, 1.0, flank));
  base = mix(base, green, smoothstep(-0.0006, 0.0008, d));
  // The mouth, and two small nostrils.
  float mouth = smoothstep(0.0012, 0.0004, abs(q.y + 0.0052 - 0.0016 * smoothstep(0.1, 0.08, q.z))) * smoothstep(0.034, 0.05, q.z);
  base = mix(base, vec3(0.24, 0.3, 0.14), mouth * 0.7);
  base = mix(base, vec3(0.1, 0.16, 0.06), 1.0 - smoothstep(0.0008, 0.0017, distance(vec3(abs(q.x), q.yz), vec3(0.0078, 0.0132, 0.1005))));
  shade = 0.68 + 0.32 * smoothstep(-0.9, 0.3, vRest.y);
  // The head shades its own throat, and the legs the flanks.
  shade *= 1.0 - 0.3 * flank * smoothstep(0.006, -0.02, q.y);
} else if (vOwn.x < 1.5) {
  bool hind = vOwn.y > 1.5;
  float s = vMore.z;
  float rough = (noise(vec2(s * 6.0, vMore.y * 2.0 + vOwn.y * 7.0)) - 0.5) * 0.3;
  // Only a strip on the thigh is green, and nearly all of the shank.
  float from = hind ? mix(0.5, -0.1, smoothstep(0.85, 1.1, s)) : mix(0.35, -0.05, smoothstep(0.9, 1.15, s));
  from = mix(from, 0.35, smoothstep(1.9, 2.5, s));
  float g = vMore.y + rough - from;
  vec3 hidden = mix(blue, orange, hind ? smoothstep(0.55, 1.0, s) : smoothstep(0.5, 1.15, s));
  base = mix(hidden, vec3(0.97, 0.86, 0.42), smoothstep(-0.16, -0.06, g) * 0.8);
  base = mix(base, green, smoothstep(-0.05, 0.05, g));
  base = mix(base, orange, smoothstep(hind ? 2.5 : 2.1, hind ? 2.95 : 2.6, s));
  shade = 0.62 + 0.38 * smoothstep(-0.7, 0.4, vMore.y);
} else {
  base = mix(orange * vec3(0.96, 0.9, 0.9), vec3(1.0, 0.56, 0.2), vMore.w * smoothstep(0.7, 1.0, length(vLocal.xz) / max(vMore.z, 0.01)));
  shade = 0.6 + 0.4 * smoothstep(-0.3, 0.6, n.y);
}
through = base;
vec3 half_ = normalize(e + normalize(vec3(0.25, 1.35, 0.2) + e * 0.35));
#ifdef RICH
  // Fine grains, like the skin of a grape, with water between them. Nearly smooth on top, and coarser below.
  float near = smoothstep(0.003, 0.001, distance(uEye, vWorld) / uScreen.y);
  vec3 g = vOwn.x < 0.5 ? vLocal : vOwn.x < 1.5 ? vec3(vMore.z * 0.06, vOwn.z, vOwn.w) : vLocal;
  float below = vOwn.x < 0.5 ? smoothstep(0.0, -0.02, g.y) : 0.25;
  float size = mix(620.0, 430.0, step(0.5, below));
  vec3 bump = vec3(noise3(g * size), noise3(g * size + 31.0), noise3(g * size + 67.0)) - 0.5;
  base *= 1.0 + near * mix(0.1, 0.34, below) * (noise3(g * size) - 0.5) + 0.12 * (noise3(g * 120.0) - 0.5);
  // A few pale flecks on the back.
  if (vOwn.x < 0.5) base = mix(base, vec3(0.78, 0.9, 0.5), 0.7 * near * smoothstep(0.76, 0.82, noise3(g * 150.0 + 9.0)) * smoothstep(0.008, 0.016, g.y));
  vec3 m = normalize(n + bump * near * mix(0.28, 0.5, below));
  float wet = max(0.0, dot(m, half_)), film = max(0.0, dot(n, half_));
  base = base * (0.94 + 0.26 * smoothstep(0.7, 1.0, film)) + vec3(0.8, 0.95, 0.9) * (0.1 * smoothstep(0.84, 0.985, wet) + 0.34 * smoothstep(0.962, 0.998, wet) * (0.4 + 0.6 * smoothstep(0.9, 0.99, film)));
  base += vec3(0.5, 0.65, 0.5) * pow(1.0 - max(0.0, dot(n, e)), 3.0) * 0.2 * (0.4 + 0.6 * n.y);
  // Light comes through its thin throat and its toes.
  through = base * vec3(1.15, 1.05, 0.7);
  leafy = vOwn.x < 0.5 ? 0.45 * vOwn.z : vOwn.x > 1.5 ? 0.45 : 0.0;
#else
// Wet skin: the sky lies on it, softly, with a small bright patch where it bends most.
float wet = max(0.0, dot(n, half_));
base = base * (0.94 + 0.3 * smoothstep(0.7, 1.0, wet)) + vec3(0.8, 0.95, 0.9) * (0.09 * smoothstep(0.86, 0.985, wet) + 0.3 * smoothstep(0.975, 0.997, wet));
base += vec3(0.5, 0.65, 0.5) * pow(1.0 - max(0.0, dot(n, e)), 3.0) * 0.16 * (0.4 + 0.6 * n.y);
#endif`;

const EYES = /* glsl */ `
n = normalize(vNormalW);
vec3 e = normalize(uEye - vWorld);
float u = vOwn.x, v = vOwn.y, r = length(vOwn.xy);
if (vOwn.z < 0.0) r = 2.0 - r;
// Scarlet, deeper at the rim, with fine threads towards the pupil.
float thread = noise(vec2(atan(v, u) * 16.0, r * 3.0));
base = mix(vec3(1.25, 0.13, 0.08), vec3(0.86, 0.03, 0.06), smoothstep(0.35, 0.95, r)) * (0.84 + 0.3 * thread);
#ifdef RICH
  // Finer threads, and a thin line of gold round the pupil.
  float fine = noise(vec2(atan(v, u) * 52.0, r * 7.0)) * 0.6 + noise(vec2(atan(v, u) * 110.0, r * 12.0)) * 0.4;
  base *= 0.72 + 0.56 * fine;
  base = mix(base, vec3(0.5, 0.0, 0.03), 0.4 * smoothstep(0.5, 0.95, r));
#endif
float slit = abs(u) / (0.2 * (1.0 - pow(abs(v) / 0.64, 2.2)) + 0.0001);
float pupil = (1.0 - smoothstep(0.86, 1.06, slit)) * step(abs(v), 0.64);
#ifdef RICH
  base = mix(base, vec3(1.1, 0.5, 0.12), 0.55 * smoothstep(1.35, 1.08, slit) * step(abs(v), 0.66));
#endif
base = mix(base, vec3(0.035, 0.01, 0.02), pupil);
// The lower lid is a clear skin with a net of gold in it. It slides up over the eye.
float lid = mix(-0.8, 1.15, uLid) + 0.22 * u * u;
float under = 1.0 - smoothstep(lid - 0.035, lid + 0.035, v);
float net = smoothstep(0.1, 0.03, abs(noise(vec2(u, v) * 7.0) - 0.5)) + 0.7 * smoothstep(0.09, 0.02, abs(noise(vec2(v, u) * 12.0 + 4.0) - 0.5));
vec3 veil = mix(base * 0.3 + vec3(0.42, 0.42, 0.2), vec3(0.93, 0.8, 0.38), clamp(net, 0.0, 1.0));
base = mix(base, veil, under);
base = mix(base, vec3(0.9, 0.84, 0.45), smoothstep(0.05, 0.02, abs(v - lid)) * 0.8);
// Where the skin closes round it.
float rim = smoothstep(0.93, 1.0, r + 0.02 * thread) + smoothstep(0.8, 0.86, v + 0.16 * u * u);
base = mix(base, vec3(0.07, 0.05, 0.04), smoothstep(0.88, 0.94, r) * 0.7 * (1.0 - under));
base = mix(base, vec3(0.42, 0.76, 0.16), clamp(rim, 0.0, 1.0));
through = base;
shade = 0.75 + 0.25 * v;
float wet = max(0.0, dot(n, normalize(e + normalize(vec3(0.25, 1.1, 0.2) + e * 0.5))));
base = base * 1.12 + vec3(0.85, 0.95, 1.0) * (0.14 * smoothstep(0.84, 0.97, wet) + 0.7 * smoothstep(0.976, 0.991, wet));`;

const LEAF = /* glsl */ `
vec3 e = normalize(uEye - vWorld);
float soft = max(0.0008, length(fwidth(vOwn.yw)));
if (vOwn.y < 1.5) {
  float across = abs(vOwn.y), t = vOwn.w;
  // Close side veins run out from the rib and sweep towards the tip.
  float row = t * 46.0 - across * across * 5.0 - across * 1.5;
  float vein = smoothstep(0.3, 0.5, abs(fract(row) - 0.5)) * smoothstep(0.05, 0.014, soft);
  float fold = sin(row * 1.2566) * 0.5;
  n = normalize(n + 0.05 * fold * vec3(0.0, 0.3, 1.0));
  float patch_ = noise(vLocal.xz * 7.0 + vOwn.z * 9.0);
  base = mix(vec3(0.17, 0.42, 0.17), vec3(0.3, 0.57, 0.2), patch_ * 0.7 + 0.25 * smoothstep(0.0, 1.0, t));
  base *= 1.0 - 0.12 * vein + 0.08 * fold;
  through = mix(vec3(0.5, 0.74, 0.16), vec3(0.72, 0.82, 0.24), patch_) * (1.0 - 0.22 * vein);
  float rib = 1.0 - smoothstep(0.022, 0.045 + soft, across);
  base = mix(base, vec3(0.62, 0.72, 0.38), rib * 0.85);
  through = mix(through, vec3(0.5, 0.6, 0.3), rib);
  // Dry at the very edge.
  base = mix(base, vec3(0.5, 0.42, 0.2), smoothstep(0.965, 0.99, across + 0.02 * (noise(vec2(t * 60.0, vOwn.z)) - 0.5)) * 0.7);
  shade = gl_FrontFacing ? 1.0 : 0.72;
  // The frog's own shade.
  vec3 d = (vLocal - uFrog.xyz) * vec3(1.0, 1.0, 1.0);
  shade *= 1.0 - uFrog.w * 0.72 * exp(-dot(d, d) * 130.0);
  base *= 1.0 - uFrog.w * 0.5 * exp(-dot(d, d) * 210.0);
  if (gl_FrontFacing) {
    float wet = max(0.0, dot(n, normalize(e + normalize(vec3(0.25, 1.35, 0.2)))));
    base += vec3(0.5, 0.62, 0.52) * 0.24 * smoothstep(0.86, 1.0, wet) * (1.0 - 0.4 * vein);
  }
} else {
  n = normalize(vNormalW);
  base = mix(vec3(0.42, 0.55, 0.24), vec3(0.3, 0.33, 0.17), smoothstep(0.3, 1.0, vOwn.w));
  base *= 0.9 + 0.2 * noise(vLocal.xy * vec2(160.0, 12.0));
  through = base;
  leafy = 0.0;
}`;

/* ---------- its life ---------- */

/** Its skin. The rich one is made in the worker, and put on with `wear`. */
export function sculptFrog(quality: Quality = 'plain') {
  const shape = frogShape(quality === 'rich');
  shape.boundingSphere = new Sphere(new Vector3(0.2, -0.4, -0.2), 1.3);
  return shape;
}

export interface Frog extends Creature {
  /** Puts on a finer skin of the same shape. */
  wear(coat: BufferGeometry): void;
}

export interface FrogOptions {
  seed: number;
  made?: BufferGeometry;
}

const HOP = 0.45;
const CROUCH = 0.08;
/** Where its feet go while it's in the air, in the body's space: arms tucked in, arms reaching out, legs trailing. */
const TUCK = new Vector3(0.046, -0.036, 0.004);
const GRASP = new Vector3(0.05, -0.05, 0.12);
const TRAIL = new Vector3(0.036, -0.06, -0.32);

/** A red-eyed tree frog on a broad leaf, with a second leaf beside it to hop to. It sits at the origin and looks along +z. */
export function createFrog(air: Air, { seed, made = sculptFrog() }: FrogOptions): Frog {
  const random = createRandom(seed);
  const seats = [seatOf(new Vector3(0, 0, 0), [0.2, -0.25, 0.05], 0.5), seatOf(new Vector3(0.47, -0.15, 0.1), [0.24, 0.55, -0.06], -0.95)];

  const uniforms = {
    uBody: { value: new Matrix4() },
    uJoint: { value: Array.from({ length: 16 }, () => new Vector3()) },
    uHinge: { value: LIMBS.map(() => new Vector3(1, 0, 0)) },
    uTurn: { value: LIMBS.map(() => new Quaternion()) },
    uBreath: { value: 0 },
    uLid: { value: 0 },
  };
  /** How far each leaf has been pushed, where the frog's shade falls and how dark it is. */
  const leafUniforms = { uPush: { value: [new Vector3(), new Vector3()] }, uFrog: { value: new Quaternion(0, 0, 0, 1) } };
  const rich = air.quality === 'rich';
  const define = rich ? '#define RICH\n' : '';
  const eyes = eyeShape(rich);
  const leaves = leafShape(seats, rich);
  const skin = createPaint(air, {
    uniforms,
    bend: BEND,
    paint: PAINT,
    declare: `${define}varying vec4 vOwn, vMore; varying vec3 vRest;`,
    attributes: `attribute vec4 a, b;
uniform mat4 uBody; uniform vec3 uJoint[16]; uniform vec3 uHinge[4]; uniform vec4 uTurn[4]; uniform float uBreath;
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`,
  });
  const look = createPaint(air, {
    uniforms,
    bend: 'vOwn = a; p = (uBody * vec4(p, 1.0)).xyz; n = mat3(uBody) * n;',
    paint: EYES,
    declare: `${define}varying vec4 vOwn; uniform float uLid;`,
    attributes: 'attribute vec4 a; uniform mat4 uBody;',
  });
  const green = createPaint(air, {
    uniforms: leafUniforms,
    bend: 'vOwn = a; p += uPush[int(a.z + 0.5)] * a.x;',
    paint: LEAF,
    leafy: 1,
    declare: 'varying vec4 vOwn; uniform vec4 uFrog;',
    attributes: 'attribute vec4 a; uniform vec3 uPush[2];',
  });
  const group = new Group();
  const frog = new Mesh(made, skin);
  for (const mesh of [new Mesh(leaves, green), frog, new Mesh(eyes, look)]) {
    mesh.geometry.boundingSphere = new Sphere(new Vector3(0.2, -0.4, -0.2), 1.3);
    group.add(mesh);
  }

  /* Bones. */
  const rest = LIMBS.map((limb) => {
    const root = rootAtRest(limb);
    const dir = limb.heel.clone().sub(root).normalize();
    const out = limb.knee.clone().sub(root);
    out.addScaledVector(dir, -out.dot(dir)).normalize();
    return {
      upper: limb.knee.distanceTo(root),
      lower: limb.heel.distanceTo(limb.knee),
      /** Which way the knee points, in the body's space. */
      pole: out.applyAxisAngle(X, PITCH),
      /** From the foot to the heel, in the space of the foot. */
      heel: limb.heel.clone().sub(limb.foot).applyAxisAngle(Y, -limb.splay),
    };
  });
  const [dir, pole, aim, heel, place, spare] = Array.from({ length: 6 }, () => new Vector3());
  const [facing, tip, over, footTurn, behind] = Array.from({ length: 5 }, () => new Quaternion());
  const euler = new Euler();
  const travel = [0, 1].map((from) => {
    const way = seats[1 - from].at.clone().sub(seats[from].at);
    return new Quaternion().setFromAxisAngle(Y, Math.atan2(way.x, way.z));
  });
  const big = new Vector3(1, 1, 1);

  /** Bends one leg so that its foot is at `aim`, or as near as it reaches. */
  const reach = (i: number) => {
    const { upper, lower, pole: own, heel: toHeel } = rest[i];
    const joints = uniforms.uJoint.value;
    const [root, knee, ankle, foot] = [joints[i * 4], joints[i * 4 + 1], joints[i * 4 + 2], joints[i * 4 + 3]];
    root.copy(LIMBS[i].root).applyMatrix4(uniforms.uBody.value);
    heel.copy(toHeel).applyQuaternion(footTurn);
    ankle.copy(aim).add(heel);
    dir.copy(ankle).sub(root);
    const far = Math.max(1e-4, dir.length());
    const most = (upper + lower) * 0.985;
    dir.divideScalar(far);
    const d = Math.min(far, most);
    ankle.copy(root).addScaledVector(dir, d);
    foot.copy(ankle).sub(heel);
    const along = clamp((upper * upper - lower * lower + d * d) / (2 * d), -upper, upper);
    pole.copy(own).applyQuaternion(tip);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    knee.copy(root).addScaledVector(dir, along).addScaledVector(pole, Math.sqrt(upper * upper - along * along));
    uniforms.uHinge.value[i].crossVectors(pole, dir);
    uniforms.uTurn.value[i].copy(footTurn);
  };

  /* What it's doing. */
  let sits = 0;
  /** Seconds since it made up its mind to hop, or -1. */
  let hop = -1;
  const dip = [{ y: 0, v: 0 }, { y: 0.012, v: 0 }];
  const squat = { y: 0, v: 0 };
  const fidget = { x: 0, turn: 0, tilt: 0, toX: 0, toTurn: 0, toTilt: 0, next: 3 };
  let [lid, blink, nextBlink, calm, wary] = [0, -1, 2.6, 0, 0];
  const bodies: Ball[] = [{ x: 0, y: STANDS, z: 0, r: 0.13 }];
  const spring = (s: { y: number; v: number }, to: number, stiff: number, drag: number, h: number) => {
    s.v += ((to - s.y) * stiff - s.v * drag) * h;
    s.y += s.v * h;
  };

  const pose = (time: number) => {
    const push = leafUniforms.uPush.value;
    push.forEach((p, i) => p.set(Math.sin(time * 0.83 + i * 2) * 0.004, dip[i].y + Math.sin(time * 1.07 + i) * 0.0025, Math.sin(time * 0.61 + i * 3) * 0.003));
    const [from, to] = [seats[sits], seats[1 - sits]];
    const u = hop < 0 ? 0 : clamp((hop - CROUCH) / HOP);
    const ready = hop < 0 ? 0 : smooth(0, CROUCH, hop) * smooth(0.12, 0, u);
    // Over the gap in an arc, turning on the way.
    place.copy(from.at).add(push[sits]);
    facing.copy(from.facing);
    if (u > 0) {
      place.lerp(spare.copy(to.at).add(push[1 - sits]), mix(u, smooth(0, 1, u), 0.3));
      place.y += 0.66 * u * (1 - u);
      facing.slerp(travel[sits], 0.75 * smooth(0, 0.35, u)).slerp(to.facing, smooth(0.4, 0.97, u));
    }
    const air_ = smooth(0, 0.16, u) * smooth(1, 0.86, u);
    place.addScaledVector(spare.set(0, 1, 0).applyQuaternion(facing), STANDS + Math.max(-0.015, squat.y) - ready * 0.012 - wary * 0.004);
    place.addScaledVector(spare.set(1, 0, 0).applyQuaternion(facing), fidget.x);
    euler.set(-PITCH + fidget.tilt - ready * 0.1 - air_ * mix(0.55, -0.5, u), fidget.turn * (1 - air_), 0);
    tip.copy(facing).multiply(over.setFromEuler(euler));
    uniforms.uBody.value.compose(place, tip, big);

    LIMBS.forEach((limb, i) => {
      const side = Math.sign(limb.foot.x);
      aim.copy(from.feet[i].at).add(push[sits]);
      footTurn.copy(from.feet[i].turn);
      if (u > 0) {
        behind.copy(tip).multiply(over.setFromEuler(euler.set(limb.back ? 2.5 : 0.9, side * 0.15, 0)));
        const lift = limb.back ? smooth(0.06, 0.34, u) : smooth(0, 0.2, u);
        const down = limb.back ? smooth(0.6, 0.97, u) : smooth(0.66, 0.96, u);
        spare.copy(limb.back ? TRAIL : TUCK);
        if (!limb.back) spare.lerp(GRASP, smooth(0.35, 0.72, u));
        spare.x *= side;
        aim.lerp(spare.applyMatrix4(uniforms.uBody.value), lift).lerp(spare.copy(to.feet[i].at).add(push[1 - sits]), down);
        footTurn.slerp(behind, lift).slerp(to.feet[i].turn, down);
      }
      reach(i);
    });
    const b = bodies[0];
    b.x = place.x;
    b.y = place.y;
    b.z = place.z;
    const ground = mix(from.at.y, to.at.y, u);
    leafUniforms.uFrog.value.set(place.x, ground, place.z, 1 - 0.85 * smooth(STANDS, STANDS + 0.14, place.y - ground));
  };

  // Two quick swallows, then a rest, then again.
  const breathe = (time: number) => Math.max(0, Math.sin(time * 11)) * smooth(-0.45, 0.1, Math.sin(time * 1.15 + 1)) + 0.12 * Math.sin(time * 2.1);

  uniforms.uBreath.value = 0.4;
  pose(0);

  return {
    group,
    name: 'Red-eyed tree frog',
    latin: 'Agalychnis callidryas',
    bodies,
    step(frame: Frame) {
      const dt = Math.min(frame.dt, 0.05);
      if (!dt) return;
      const steps = Math.ceil(dt / 0.01);
      const h = dt / steps;
      const near = frame.scare.w * nearness(frame, bodies[0]);
      for (let s = 0; s < steps; s++) {
        if (hop >= 0) {
          const before = hop;
          hop += h;
          if (before < CROUCH && hop >= CROUCH) dip[sits].v -= 0.5;
          if (hop >= CROUCH + HOP) {
            sits = 1 - sits;
            hop = -1;
            dip[sits].v -= 0.62;
            squat.v = -0.5;
          }
        }
        dip.forEach((d, i) => spring(d, i === sits ? 0 : 0.012, 95, 4.6, h));
        spring(squat, 0, 320, 20, h);
        fidget.x = mix(fidget.x, fidget.toX, 1 - Math.exp(-h * 3.5));
        fidget.turn = mix(fidget.turn, fidget.toTurn, 1 - Math.exp(-h * 4.5));
        fidget.tilt = mix(fidget.tilt, fidget.toTilt, 1 - Math.exp(-h * 3));
        wary = mix(wary, near, 1 - Math.exp(-h * 6));
        fidget.next -= h;
        if (fidget.next < 0) {
          // It shifts its weight a little, and sits still again.
          fidget.toX = random.between(-0.004, 0.004);
          fidget.toTurn = random.between(-0.09, 0.09);
          fidget.toTilt = random.between(-0.05, 0.05);
          fidget.next = random.between(3, 8);
        }
        // The lid comes up slowly, waits, and sinks again.
        nextBlink -= h;
        if (nextBlink < 0 && blink < 0) blink = 0;
        if (blink >= 0) {
          blink += h;
          if (blink > 1.25) {
            blink = -1;
            nextBlink = random.between(4, 9);
          }
        }
        lid = blink < 0 ? 0 : smooth(0, 0.34, blink) * smooth(1.25, 0.68, blink);
        calm = mix(calm, hop < 0 ? 1 : 0, 1 - Math.exp(-h * 5));
      }
      uniforms.uLid.value = Math.max(lid, wary * 0.16);
      uniforms.uBreath.value = mix(0.2, breathe(frame.time), calm);
      pose(frame.time);
    },
    poke() {
      if (hop >= 0) return;
      hop = 0;
      nextBlink = Math.max(nextBlink, 1.2);
    },
    wear(coat) {
      frog.geometry.dispose();
      frog.geometry = coat;
    },
    dispose() {
      for (const thing of [frog.geometry, eyes, leaves, skin, look, green]) thing.dispose();
    },
  };
}

/** How close the pointer comes to the frog, 0 to 1. */
function nearness({ eye, scare }: Frame, at: Ball) {
  const [x, y, z] = [at.x - eye.x, at.y - eye.y, at.z - eye.z];
  const along = Math.max(0, x * scare.x + y * scare.y + z * scare.z);
  return Math.exp(-((x - scare.x * along) ** 2 + (y - scare.y * along) ** 2 + (z - scare.z * along) ** 2) * 14);
}
