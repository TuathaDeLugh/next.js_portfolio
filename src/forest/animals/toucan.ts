import { BufferAttribute, type BufferGeometry, Group, Mesh, Quaternion, Sphere, Vector3, Vector4 } from 'three';
import { type Air, clamp, createMould, createPaint, createRandom, type Creature, type Frame, mix, smooth } from '../kit';
import type { Quality } from '../quality';
import { createShy } from '../shy';

type V3 = readonly [number, number, number];
type V4 = readonly [number, number, number, number];

/** One corner of a skin: where it is, four numbers for how it moves and four for how it's painted. */
export interface Corner {
  at: V3;
  own: V4;
  look: V4;
}

/** Sews sheets of corners into one geometry, and works out which way each corner faces from its neighbours. */
export function createSkin() {
  const mould = createMould();
  const looks: number[] = [];
  const spots: Vector3[] = [];
  const ways: Vector3[] = [];
  const [du, dv, n] = [new Vector3(), new Vector3(), new Vector3()];
  const triangle = (a: number, b: number, c: number) => {
    n.crossVectors(du.subVectors(spots[b], spots[a]), dv.subVectors(spots[c], spots[a]));
    if (n.lengthSq() < 1e-16) return;
    // Wound so that its front is its outside.
    if (n.dot(ways[a]) + n.dot(ways[b]) + n.dot(ways[c]) < 0) mould.face(a, c, b);
    else mould.face(a, b, c);
  };
  const self = {
    /** Rows of corners. `round` joins the last column to the first. `out` says roughly which way is outside. */
    sheet(rows: readonly (readonly Corner[])[], round: boolean, out: (at: Vector3, row: number) => Vector3) {
      const first = spots.length;
      const wide = rows[0].length;
      const at = rows.map((row) => row.map((c) => new Vector3(...c.at)));
      rows.forEach((row, i) =>
        row.forEach((corner, s) => {
          const [before, after] = round ? [(s + wide - 1) % wide, (s + 1) % wide] : [Math.max(0, s - 1), Math.min(wide - 1, s + 1)];
          du.subVectors(at[Math.min(rows.length - 1, i + 1)][s], at[Math.max(0, i - 1)][s]);
          dv.subVectors(at[i][after], at[i][before]);
          const way = new Vector3().crossVectors(du, dv);
          const outside = out(at[i][s], i);
          if (way.lengthSq() < 1e-14) way.copy(outside);
          if (way.dot(outside) < 0) way.negate();
          way.normalize();
          mould.corner(corner.at, [way.x, way.y, way.z], '#ffffff', corner.own);
          looks.push(...corner.look);
          spots.push(at[i][s]);
          ways.push(way);
        }),
      );
      for (let i = 0; i < rows.length - 1; i++)
        for (let s = 0; s < (round ? wide : wide - 1); s++) {
          const [a, b] = [first + i * wide + s, first + i * wide + ((s + 1) % wide)];
          triangle(a, b, b + wide);
          triangle(a, b + wide, a + wide);
        }
      return self;
    },
    /** A round tube along a path. */
    tube(path: readonly { at: V3; wide: number; high?: number; own: V4; look: V4 }[], sides: number, up: V3 = [0, 1, 0]) {
      const spine = path.map((p) => new Vector3(...p.at));
      const [along, u, v] = [new Vector3(), new Vector3(), new Vector3()];
      const rows = path.map((p, i) => {
        along.subVectors(spine[Math.min(i + 1, spine.length - 1)], spine[Math.max(0, i - 1)]).normalize();
        u.crossVectors(along, v.set(...up));
        if (u.lengthSq() < 1e-6) u.crossVectors(along, v.set(1, 0.01, 0));
        u.normalize();
        v.crossVectors(u, along).normalize();
        return Array.from({ length: sides }, (_, s): Corner => {
          const t = (s / sides) * Math.PI * 2;
          const [c, d] = [Math.cos(t) * p.wide, Math.sin(t) * (p.high ?? p.wide)];
          return { at: [spine[i].x + u.x * c + v.x * d, spine[i].y + u.y * c + v.y * d, spine[i].z + u.z * c + v.z * d], own: p.own, look: [p.look[0], p.look[1], Math.sin(t), p.look[3]] };
        });
      });
      const away = new Vector3();
      return self.sheet(rows, true, (at, i) => away.subVectors(at, spine[i]));
    },
    /** `b` holds the numbers for the paint. */
    build(): BufferGeometry {
      const geometry = mould.build();
      geometry.setAttribute('b', new BufferAttribute(new Float32Array(looks), 4));
      return geometry;
    },
  };
  return self;
}

/** Half the thickness of the branch where the bird sits. */
const BRANCH = 0.06;
/** How far it's turned from +x towards +z when it sits the way it likes best. */
const HOME_TURN = 0.61;
/** The joints: where the neck starts, where the bill opens, where the tail is held, and the point over the feet that it leans about. */
const NECK = new Vector3(0.062, 0.262, 0);
const GAPE = new Vector3(0.166, 0.364, 0);
const RUMP = new Vector3(-0.1, 0.064, 0);
const FEET = new Vector3(0, 0.03, 0);

/**
 * The bird seen from the side, from its tail to its face, half as large again as life. Middle (x, y), then how far its back, its
 * front and its sides are from there. It faces +x and the top of the branch is at y = 0.
 */
const PROFILE: readonly (readonly [number, number, number, number, number])[] = [
  [-0.128, 0.034, 0.02, 0.018, 0.022],
  [-0.104, 0.064, 0.041, 0.037, 0.046],
  [-0.066, 0.106, 0.06, 0.062, 0.068],
  [-0.022, 0.155, 0.071, 0.081, 0.081],
  [0.018, 0.204, 0.069, 0.083, 0.08],
  [0.049, 0.248, 0.061, 0.074, 0.071],
  [0.074, 0.288, 0.055, 0.064, 0.061],
  [0.095, 0.322, 0.053, 0.058, 0.0555],
  [0.116, 0.351, 0.0535, 0.054, 0.053],
  [0.142, 0.37, 0.05, 0.05, 0.0495],
  [0.167, 0.3745, 0.0425, 0.041, 0.038],
  [0.19, 0.373, 0.016, 0.014, 0.012],
];
const LAST = PROFILE.length - 1;

/** A smooth curve through the profile. */
function profile(t: number, which: number) {
  const k = clamp(t, 0, LAST);
  const i = Math.min(LAST - 1, Math.floor(k));
  const f = k - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((j) => PROFILE[clamp(i + j, 0, LAST)][which]);
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

/** A point on the bird: t along it (0 tail, 11 face), `round` from the front (0) over its right side to its back (pi), and how far off the skin. */
function onBody(t: number, round: number, off = 0): V3 {
  const [x, y] = [profile(t, 0), profile(t, 1)];
  const [ax, ay] = [profile(t + 0.05, 0) - profile(t - 0.05, 0), profile(t + 0.05, 1) - profile(t - 0.05, 1)];
  const long = Math.hypot(ax, ay) || 1;
  // Towards its front, at right angles to the spine.
  const [fx, fy] = [ay / long, -ax / long];
  const c = Math.cos(round);
  const deep = (profile(t, c > 0 ? 3 : 2) + off) * c;
  return [x + fx * deep, y + fy * deep, (profile(t, 4) + off) * Math.sin(round)];
}

/** Body, wing, tail, upper bill, lower bill, eye, legs, and the coverts above and below the tail. */
const [BODY, WING, TAIL, UPPER, LOWER, EYE, LEG, OVER, UNDER] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
/** One feather of the wing. */
const PLUME = 9;
/** How much of the head's turn a point on the body takes part in. */
const withHead = (t: number) => smooth(4.6, 7.6, t);

/** `own` is how much it follows the head, the bill (up is minus), the tail and the body. The feet follow none of them. */
function birdShape(rich: boolean) {
  const skin = createSkin();
  const middle = new Vector3();
  const [rows, sides] = rich ? [60, 36] : [30, 18];

  // Head, neck and body in one skin.
  const at = (i: number) => (i / rows) * LAST;
  skin.sheet(
    Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: sides }, (_, s): Corner => {
        const t = at(i);
        const round = (s / sides) * Math.PI * 2;
        return { at: onBody(t, round), own: [withHead(t), 0, 1 - smooth(0, 1.8, t), 1], look: [BODY, t, Math.cos(round), 0] };
      }),
    ),
    true,
    (p, i) => middle.set(p.x - profile(at(i), 0), p.y - profile(at(i), 1), p.z),
  );

  for (const side of [1, -1]) {
    // The folded wing lies on the body from the shoulder to the root of the tail.
    const [long, across] = [11, 6];
    /** A place on the wing, `lift` above it. */
    const onWing = (s: number, c: number, lift = 0): V3 => {
        const t = mix(5.35, 0.35, s);
        const top = mix(2.3, 2.72, smooth(0, 0.3, s)) - 0.35 * smooth(0.7, 1, s);
        const low = mix(top - 0.25, 1.02, Math.sqrt(smooth(0, 0.34, s))) + 1.25 * Math.pow(s, 3.2);
        const edge = Math.min(1, 5 * c * (1 - c) + 0.35) * smooth(0, 0.12, s);
        const p = onBody(t, mix(top, Math.min(low, top - 0.1), c), 0.001 + 0.009 * edge + 0.016 * s * s + lift);
        return [p[0], p[1], p[2] * side];
    };
    const wing = Array.from({ length: long + 1 }, (_, i) =>
      Array.from({ length: across + 1 }, (_, j): Corner => {
        const [s, c] = [i / long, j / across];
        return { at: onWing(s, c), own: [withHead(mix(5.35, 0.35, s)) * 0.5, 0, 0, 1], look: [WING, s, c, side] };
      }),
    );
    skin.sheet(wing, false, (p) => middle.set(p.x * 0.3, 0.02, p.z * 4));
    if (rich) layWing(skin, side, onWing);

    // The eye, a small dome.
    const eye = eyeAt(side);
    const out = eyeOut(side);
    const [u, v] = [new Vector3().crossVectors(out, new Vector3(0, 1, 0)).normalize(), new Vector3()];
    v.crossVectors(u, out).normalize();
    const facets = rich ? 24 : 10;
    const dome = (rich ? [1, 0.92, 0.8, 0.62, 0.42, 0.2, 0] : [1, 0.8, 0.45, 0]).map((r) =>
      Array.from({ length: facets }, (_, s): Corner => {
        const a = (s / facets) * Math.PI * 2;
        const q = eye.clone().addScaledVector(u, Math.cos(a) * r * 0.0105).addScaledVector(v, Math.sin(a) * r * 0.0105).addScaledVector(out, 0.0062 * Math.sqrt(1 - r * r) - 0.0012);
        return { at: [q.x, q.y, q.z], own: [1, 0, 0, 1], look: [EYE, Math.cos(a) * r, Math.sin(a) * r, side] };
      }),
    );
    skin.sheet(dome, true, () => out);
  }

  // The bill. Upper half: a high ridge over a flat floor. Lower half: a shallow trough.
  const [stations, arch] = rich ? [44, 21] : [16, 7];
  for (const upper of [true, false]) {
    const end = upper ? 1 : 0.95;
    const shell = Array.from({ length: stations + 1 }, (_, i) => {
      const u = 1 - Math.pow(1 - i / stations, 1.35);
      const b = bill(u * end);
      return Array.from({ length: arch + 3 }, (_, s): Corner => {
        // The first go over the outside from one edge to the other, and the last two lie on the inside.
        const a = (s / arch) * Math.PI;
        const inside = s > arch;
        const k = inside ? 0 : Math.pow(Math.sin(a), 0.8);
        const z = inside ? (s === arch + 1 ? -0.5 : 0.5) : Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.72);
        const y = upper ? mix(b.edge, b.top, k) + (inside ? 0.004 * (1 - u) : 0) : mix(b.edge - 0.0008, b.low, k) - (inside ? 0.004 * (1 - u) : 0);
        return { at: [b.x, y, z * b.wide * (upper ? 1 : 0.9)], own: [1, upper ? -1 : 1, 0, 1], look: [upper ? UPPER : LOWER, u, k, inside ? 1 : 0] };
      });
    });
    skin.sheet(shell, true, (p, i) => {
      const u = (1 - Math.pow(1 - i / stations, 1.35)) * end;
      const b = bill(u);
      return middle.set(0.001, p.y - (upper ? mix(b.edge, b.top, 0.3) : mix(b.edge, b.low, 0.3)), p.z);
    });
  }

  // Tail feathers, the middle ones on top.
  const back = new Vector3(-0.66, -0.75, 0).normalize();
  const over = new Vector3(back.y, -back.x, 0);
  for (let f = 0; f < 8; f++) {
    const side = f % 2 ? 1 : -1;
    const k = Math.floor(f / 2);
    const fan = side * (0.03 + k * 0.055);
    const long = 0.222 - k * k * 0.0042;
    const last = rich ? 14 : 6;
    const feather = Array.from({ length: last + 1 }, (_, i) =>
      (rich ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1]).map((w): Corner => {
        const t = i / last;
        const half = (0.017 + 0.0075 * t) * (rich ? Math.sqrt(1 - smooth(0.86, 1.03, t) ** 2) : i === last ? 0.66 : 1);
        const z = side * (0.006 + k * 0.006) + fan * t * long + w * half;
        const lift = 0.006 - k * 0.0035 - w * w * 0.002 - 0.03 * t * t - z * z * 1.4;
        const d = 0.012 + t * long - (i === last ? 0.006 * w * w : 0);
        return { at: [RUMP.x + back.x * d + over.x * lift, RUMP.y + back.y * d + over.y * lift, z], own: [0, 0, 1, 1], look: [TAIL, t, w, k] };
      }),
    );
    skin.sheet(feather, false, () => over);
  }
  // Yellow above the root of the tail, red below it.
  for (const [kind, lift, long, wide, high] of [[OVER, 0.019, 0.105, 0.03, 0.013], [UNDER, -0.014, 0.1, 0.029, 0.018]] as const)
    skin.tube(
      Array.from({ length: 8 }, (_, i) => {
        const t = i / 7;
        const fat = Math.pow(Math.sin(Math.PI * clamp(0.16 + t * 0.84)), 0.7);
        const d = -0.02 + t * long;
        const l = lift * (1 - 0.35 * t) - 0.012 * t * t;
        return { at: [RUMP.x + back.x * d + over.x * l, RUMP.y + back.y * d + over.y * l, 0] as V3, wide: wide * fat + 0.0005, high: high * fat + 0.0005, own: [0, 0, 1, 1] as V4, look: [kind, t, 0, 0] as V4 };
      }),
      10,
      [over.x, over.y, 0],
    );

  // Legs. The feet are made on the branch, with two toes in front and two behind, and turned back into the bird's own directions.
  const [cos, sin] = [Math.cos(HOME_TURN), Math.sin(HOME_TURN)];
  const own = (x: number, y: number, z: number): V3 => [x * cos + z * sin, y, -x * sin + z * cos];
  for (const side of [1, -1]) {
    const foot = -side * 0.037;
    const ankle = own(foot, 0.012, -0.002);
    const hip: V3 = [-0.03, 0.088, side * 0.036];
    const knee: V3 = [-0.006, 0.05, side * 0.034];
    // A feathered thigh, then the bare shin.
    skin.tube(
      [0, 0.25, 0.5, 0.75, 1].map((t) => ({ at: [mix(hip[0], knee[0], t), mix(hip[1], knee[1], t), mix(hip[2], knee[2], t)] as V3, wide: 0.008 + 0.022 * Math.sqrt(1 - t * t * 0.98), own: [0, 0, 0, 1] as V4, look: [BODY, 2.4, 0.2, 0] as V4 })),
      9,
      [1, 0, 0],
    );
    skin.tube(
      [0, 0.35, 0.7, 1].map((t) => ({ at: [mix(knee[0], ankle[0], t), mix(knee[1] + 0.008, ankle[1], t), mix(knee[2], ankle[2], t)] as V3, wide: 0.0068 + 0.002 * Math.abs(t - 0.45), own: [0, 0, 0, 1 - smooth(0, 1, t)] as V4, look: [LEG, t, 0, 0] as V4 })),
      7,
      [1, 0, 0],
    );
    for (const [way, splay, long] of [[1, 0.011, 1.02], [1, -0.011, 0.84], [-1, 0.01, 0.92], [-1, -0.011, 0.66]] as const) {
      const steps = 7;
      skin.tube(
        Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps;
          const claw = smooth(0.74, 0.82, t);
          const a = way * (0.02 + t * (long + 0.3));
          const r = BRANCH + 0.0072 + 0.004 * Math.sin(t * 9.4) * (1 - claw) * 0.3 + (claw ? 0.004 * (1 - t) * 4 - 0.004 * t : 0);
          const x = foot + splay * (0.35 + 1.1 * Math.sqrt(t));
          return { at: own(x, Math.cos(a) * r - BRANCH, Math.sin(a) * r), wide: mix(0.0074 + 0.0012 * Math.cos(t * 19), 0.0042 * (1 - t) * 4 + 0.0004, claw), own: [0, 0, 0, 0] as V4, look: [LEG, 1 + t, 0, claw] as V4 };
        }),
        6,
        own(1, 0, 0),
      );
    }
  }
  if (rich) layBody(skin);
  return skin.build();
}

/** One feather: corners from its root to its tip, three or five across. */
function lay(skin: ReturnType<typeof createSkin>, place: (k: number, w: number) => Corner, out: Vector3, fine = false) {
  skin.sheet((fine ? [0, 0.3, 0.6, 0.84, 0.95, 1] : [0, 0.4, 0.78, 1]).map((k) => [-1, 0, 1].map((w) => place(k, w))), false, () => out);
}
/** Half as wide as a feather is, along it. */
const vane = (k: number) => (k < 0.45 ? mix(0.6, 1, k / 0.45) : Math.sqrt(Math.max(0.02, 1 - ((k - 0.45) / 0.56) ** 2.6)));

/** The small feathers of its head, its throat and its body, in rows from the bill to the tail. Every one is painted as its root. */
function layBody(skin: ReturnType<typeof createSkin>) {
  const random = createRandom(66);
  const out = new Vector3();
  // How long the spine is between two rows of the profile.
  const gap = (t: number) => Math.hypot(profile(t + 0.1, 0) - profile(t - 0.1, 0), profile(t + 0.1, 1) - profile(t - 0.1, 1)) / 0.2;
  let row = 0;
  for (let t = 10.35; t > 0.5; row++) {
    const long = mix(0.011, 0.027, smooth(9.5, 3.5, t));
    const wide = long * mix(0.56, 0.5, smooth(9.5, 3.5, t));
    const around = Math.PI * (profile(t, 4) + (profile(t, 2) + profile(t, 3)) / 2);
    const many = Math.round(around / (wide * 0.72));
    for (let i = 0; i < many; i++) {
      const round = ((i + 0.5 * (row % 2) + random.between(-0.18, 0.18)) / many) * Math.PI * 2;
      const t0 = t + random.between(-0.14, 0.14) * (long / gap(t)) * 0.5;
      const beside = Math.abs(Math.PI - Math.abs(Math.PI - round));
      // None under the folded wing, on the bare skin round the eye, or where the bill begins.
      if (t0 < 4.7 && t0 > 1.1 && beside > 1.25 && beside < 2.2) continue;
      const at = onBody(t0, round);
      const eye = eyeAt(Math.sign(at[2]) || 1);
      if (Math.hypot((at[0] - eye.x - 0.003) / 0.031, (at[1] - eye.y) / 0.0255) < 1 || at[0] > 0.172) continue;
      const size = random.between(0.9, 1.15);
      const [lift, lean] = [long * random.between(0.05, 0.13), random.between(-0.12, 0.12)];
      const down = (long * size) / gap(t0);
      const radius = (profile(t0, 4) + profile(t0, Math.cos(round) > 0 ? 3 : 2)) / 2;
      const middle = onBody(t0, round, 0.01);
      out.set(middle[0] - at[0], middle[1] - at[1], middle[2] - at[2]);
      lay(
        skin,
        (k, w) => {
          const t1 = Math.max(0.05, t0 - down * k);
          return {
            at: onBody(t1, round + (w * vane(k) * wide * 0.5 * size + lean * k * long) / radius, mix(-0.0012, lift, k) - w * w * wide * 0.07),
            own: [withHead(t1), 0, 1 - smooth(0, 1.8, t1), 1],
            look: [BODY, t0, Math.cos(round), 1 + k],
          };
        },
        out,
      );
    }
    t -= (long * 0.42) / gap(t);
  }
}

/** The feathers of a folded wing: small ones on the shoulder, a row of longer ones, and the long ones that fold together over the rump. */
function layWing(skin: ReturnType<typeof createSkin>, side: number, onWing: (s: number, c: number, lift?: number) => V3) {
  const random = createRandom(67);
  const out = new Vector3(0.1, 0.1, side);
  const feather = (s0: number, c0: number, ds: number, dc: number, lift: number, fine: boolean) => {
    const lean = random.between(-0.02, 0.02);
    const luck = random();
    c0 = clamp(c0, dc * 0.52, 1 - dc * 0.52);
    lay(
      skin,
      (k, w) => {
        const s = Math.min(1, s0 + ds * k);
        const c = clamp(c0 + w * vane(k) * dc * 0.5 + lean * k);
        // How far it goes along when the wings lift.
        const goes = s * (0.4 + 0.6 * c);
        return { at: onWing(s, c, mix(0.0004, lift, k) - w * w * 0.0009 - 0.0006 * w), own: [withHead(mix(5.35, 0.35, s)) * 0.5, 0, 0, 1], look: [PLUME + 0.3 * luck, k, w, side * goes] };
      },
      out,
      fine,
    );
  };
  // The long ones first, the lowest at the bottom.
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    feather(mix(0.42, 0.5, k), mix(0.86, 0.14, k), mix(0.5, 0.62, k), 0.2, 0.0022 + 0.0004 * i, true);
  }
  for (let i = 0; i < 9; i++) feather(0.34 + 0.02 * Math.sin(i * 2), mix(0.94, 0.06, i / 8), 0.24, 0.16, 0.0042, true);
  for (let row = 0; row < 7; row++)
    for (let i = 0; i < 9; i++) feather(0.3 - row * 0.043 + random.between(-0.008, 0.008), (i + 0.5 * (row % 2)) / 8.5, 0.125, 0.155, 0.005, false);
}

/** The bill at u, from the face (0) to its tip (1): its ridge, the line between its halves, its lower edge, and half its width. */
function bill(u: number) {
  const edge = 0.3645 + 0.003 * Math.sin(u * 3) - 0.03 * Math.pow(u, 2.8);
  const top = 0.4125 + 0.011 * Math.sin(Math.PI * Math.min(1, u * 1.15)) - 0.077 * Math.pow(u, 3.1);
  return {
    x: 0.172 + 0.262 * u,
    edge,
    top: Math.max(edge + 0.001, top),
    low: edge - 0.0355 * Math.pow(Math.max(0, 1 - u / 0.955), 0.62) - 0.0008,
    wide: 0.0285 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.1)), 0.62) + 0.0012,
  };
}

const EYE_T = 9.15;
const EYE_ROUND = 1.78;
const eyeAt = (side: number) => {
  const [x, y, z] = onBody(EYE_T, EYE_ROUND);
  return new Vector3(x, y, z * side);
};
const eyeOut = (side: number) => new Vector3(0.14, 0.16, side).normalize();

const glsl = (v: Vector3) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`;

const DECLARE = /* glsl */ `
varying vec4 vB;
uniform vec4 uHead, uLean, uTail;
uniform vec3 uHop;
uniform float uTurn, uJaw, uBlink, uBreath, uLoose, uWing, uCrouch;
`;

const ATTRIBUTES = /* glsl */ `
attribute vec4 a, b;
/** Turns v about an axis. */
vec3 about(vec3 axis, float angle, vec3 v) {
  float s = sin(angle), c = cos(angle);
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}
`;

const BEND = /* glsl */ `
vB = b;
// The bill opens, its lower half more than its upper half.
float jaw = a.y > 0.0 ? -uJaw : uJaw * 0.3 * -a.y;
p = ${glsl(GAPE)} + about(vec3(0.0, 0.0, 1.0), jaw, p - ${glsl(GAPE)});
n = about(vec3(0.0, 0.0, 1.0), jaw, n);
// The tail lifts and swings.
p = ${glsl(RUMP)} + about(vec3(0.0, 1.0, 0.0), uTail.y * a.z, about(vec3(0.0, 0.0, 1.0), -uTail.x * a.z, p - ${glsl(RUMP)}));
n = about(vec3(0.0, 0.0, 1.0), -uTail.x * a.z, n);
// It breathes with its breast, and lifts its wings a little when it hops.
p += n * uBreath * a.w * (1.0 - a.x) * (1.0 - a.z) * step(b.x, 1.5) * smoothstep(1.0, 3.5, b.x > 0.5 ? 3.0 : b.y);
#ifdef RICH
if (b.x > 8.5) p += vec3(-0.01, 0.045, 0.075 * sign(b.w)) * uWing * abs(b.w);
#endif
if (b.x > 0.5 && b.x < 1.5) p += vec3(-0.01, 0.045, 0.075 * b.w) * uWing * b.y * (0.4 + 0.6 * b.z);
// The neck turns bit by bit from its root to the head.
p = ${glsl(NECK)} + about(uHead.xyz, uHead.w * a.x, p - ${glsl(NECK)});
n = about(uHead.xyz, uHead.w * a.x, n);
// The body leans over the feet and turns. The feet stay on the branch.
vec3 held = about(vec3(0.0, -1.0, 0.0), ${HOME_TURN}, p);
if (b.x > 5.5 && b.x < 6.5 && a.w < 0.01) { held.y *= 1.0 - 0.55 * uLoose * step(held.y, 0.0); held.z *= 1.0 + 0.2 * uLoose; }
vec3 heldN = about(vec3(0.0, -1.0, 0.0), ${HOME_TURN}, n);
p = ${glsl(FEET)} + about(uLean.xyz, uLean.w, p - ${glsl(FEET)});
p.y -= uCrouch;
p = about(vec3(0.0, -1.0, 0.0), uTurn, p);
n = about(vec3(0.0, -1.0, 0.0), uTurn, about(uLean.xyz, uLean.w, n));
p = mix(held, p, a.w) + uHop;
n = mix(heldN, n, a.w);
`;

const PAINT = /* glsl */ `
float kind = floor(vB.x + 0.5);
vec3 toEye = normalize(uEye - vWorld);
float facing = clamp(dot(n, toEye), 0.0, 1.0);
float rim = pow(1.0 - facing, 2.6);
float fuzz = noise3(vLocal * 95.0) - 0.5;
float strand = noise(vec2(vB.y * 5.0, vB.z * 26.0 + vLocal.z * 60.0)) - 0.5;
// A black bird is never just black: the sky lies on its feathers.
vec3 black = vec3(0.078, 0.081, 0.092) * (1.0 + 0.6 * strand) + vec3(0.17, 0.215, 0.27) * rim;
vec3 glossy = normalize(toEye + normalize(vec3(-uSun.x * 0.4, 1.0, -uSun.z * 0.4)));
float gloss = pow(clamp(dot(n, glossy), 0.0, 1.0), 26.0);
base = black;
through = vec3(0.0);
leafy = 0.0;
if (kind < 0.5) {
  float t = vB.y, v = vB.z;
  float ragged = fuzz * 0.16 + strand * 0.1;
  // The white of the throat reaches up behind the eye and ends in a point on the breast.
  float cheek = mix(-0.2, 0.2, smoothstep(8.3, 9.3, t));
  float lower = pow(clamp((7.3 - t) / 2.5, 0.0, 1.0), 1.5);
  float wider = pow(clamp((7.3 - t - 0.4) / 2.5, 0.0, 1.0), 1.5);
  float white = smoothstep(-0.05, 0.05, v - mix(cheek, 1.2, lower) + ragged);
  float red = smoothstep(-0.05, 0.05, v - mix(cheek, 1.2, wider) + ragged);
  red *= smoothstep(7.0, 6.2, t);
  base = mix(base, vec3(0.80, 0.13, 0.075) * (1.0 + 0.3 * strand), red);
  vec3 throat = mix(vec3(0.99, 0.965, 0.9), vec3(0.99, 0.9, 0.62), smoothstep(6.6, 5.2, t) * 0.75) * (1.0 + 0.10 * strand);
  base = mix(base, throat, white);
  through = throat * white * 0.5;
  leafy = 0.35 * white;
  // Yellow on the rump, red under the tail.
  base = mix(base, vec3(0.96, 0.76, 0.2), smoothstep(1.5, 1.1, t + ragged * 2.0) * smoothstep(-0.1, -0.4, v));
  base = mix(base, vec3(0.78, 0.13, 0.08), smoothstep(1.35, 1.0, t + ragged * 2.0) * smoothstep(0.0, 0.3, v));
  // Bare blue skin round the eye.
  vec3 eye = ${glsl(eyeAt(1))};
  vec2 off = vec2(vLocal.x - eye.x - 0.003, vLocal.y - eye.y + 0.001) / vec2(0.0255, 0.0205);
  float skin = 1.0 - smoothstep(0.88, 1.06, length(off) + fuzz * 0.14);
  vec3 blue = mix(vec3(0.13, 0.33, 0.62), vec3(0.24, 0.52, 0.80), smoothstep(0.35, 0.75, length(off)));
  blue *= 1.0 + 0.3 * fuzz;
  #ifdef RICH
    // Soft edges, where one feather lies on the next.
    if (vB.w > 0.5) {
      float k = vB.w - 1.0;
      float soft = max(white, red * 0.6);
      base *= mix(mix(0.62, 0.9, soft), mix(1.1, 1.02, soft), smoothstep(0.15, 0.75, k)) * (1.0 + 0.2 * (1.0 - soft) * smoothstep(0.86, 1.0, k));
      shade = mix(mix(0.78, 0.94, soft), 1.0, k);
    } else if (skin < 0.5 && vLocal.x < 0.17) base *= mix(0.6, 0.9, white);
    // The bare skin is wrinkled.
    base *= 1.0 - 0.22 * skin * smoothstep(0.35, 0.1, abs(fract(length(off) * 5.0 + fuzz * 0.9) - 0.5));
  #endif
  base = mix(base, blue, skin);
#ifdef RICH
} else if (kind > 8.5) {
  // A feather of the wing: a dark shaft, fine barbs that run out from it, and an edge that catches the sky.
  float k = vB.y, w = vB.z, luck = (vB.x - 9.0) * 3.0;
  float barbs = sin((k * 42.0 - abs(w) * 9.0) * 3.14) * smoothstep(0.0025, 0.0008, distance(uEye, vWorld) / uScreen.y);
  base = black * (0.62 + 0.5 * smoothstep(0.05, 0.9, k) + 0.1 * barbs + 0.25 * (luck - 0.5));
  base *= 1.0 - 0.4 * smoothstep(0.1, 0.03, abs(w));
  base += vec3(0.045, 0.058, 0.075) * smoothstep(0.66, 0.98, max(abs(w), k));
  base += vec3(0.06, 0.082, 0.11) * gloss * (1.4 + 0.5 * barbs);
  shade = 0.62 + 0.38 * smoothstep(0.0, 0.5, k);
#endif
} else if (kind < 1.5) {
  // Small feathers on the shoulder, long ones further back.
  float s = vB.y, c = vB.z;
  float longer = smoothstep(0.38, 0.5, s + 0.1 * c);
  float rows = fract(c * 7.0 + s * 2.2);
  float line = smoothstep(0.0, 0.14, rows) * smoothstep(1.0, 0.82, rows);
  vec2 cell = vec2(s * 17.0, c * 6.0);
  cell.y += 0.5 * mod(floor(cell.x), 2.0);
  vec2 f = fract(cell) - vec2(0.0, 0.5);
  float scale = smoothstep(0.98, 0.72, length(vec2(f.x, f.y * 1.5)));
  base = black * mix(0.72 + 0.5 * scale, 0.55 + 0.75 * line, longer);
  base += vec3(0.06, 0.078, 0.10) * gloss * 1.6;
  shade = 0.55 + 0.45 * smoothstep(0.0, 0.1, min(c, 1.0 - c));
  #ifdef RICH
    base *= 0.6;
  #endif
} else if (kind < 2.5) {
  base = black * (0.85 + 0.35 * smoothstep(0.0, 0.12, abs(vB.z))) + vec3(0.06, 0.078, 0.10) * gloss;
  #ifdef RICH
    base *= 1.0 + 0.16 * sin((vB.y * 60.0 - abs(vB.z) * 7.0) * 3.14) * smoothstep(0.0025, 0.0008, distance(uEye, vWorld) / uScreen.y);
    base += vec3(0.05, 0.062, 0.078) * smoothstep(0.8, 1.0, abs(vB.z));
  #endif
  through = vec3(0.16, 0.1, 0.07);
  leafy = 0.5;
} else if (kind < 4.5) {
  float u = vB.y, v = vB.z;
  float ragged = (noise(vec2(vLocal.x * 60.0, vLocal.y * 90.0)) - 0.5);
  vec3 orange = vec3(0.95, 0.36, 0.08), ember = vec3(0.70, 0.13, 0.05), dark = vec3(0.13, 0.05, 0.055);
  vec3 lime = vec3(0.80, 0.84, 0.2), yellow = vec3(0.98, 0.82, 0.24);
  if (kind < 3.5) {
    // Orange in the middle of the side, smouldering out into dark towards the tip and the edge.
    base = mix(ember, orange, smoothstep(0.1, 0.55, v + ragged * 0.2) * smoothstep(0.95, 0.35, u));
    base = mix(base, dark, smoothstep(0.42, 0.98, u + ragged * 0.22 - v * 0.08));
    base = mix(base, dark, (1.0 - smoothstep(0.02, 0.3, v + ragged * 0.18)) * smoothstep(0.1, 0.3, u) * 0.8);
    float ridge = smoothstep(0.80, 0.93, v + ragged * 0.07);
    base = mix(base, mix(lime, yellow, smoothstep(0.05, 0.5, u)), ridge);
    base = mix(base, lime, 1.0 - smoothstep(0.1, 0.17, u + ragged * 0.05 - 0.05 * v));
    // The saw teeth along its edge.
    float tooth = smoothstep(0.25, 0.5, abs(fract(u * 24.0) - 0.5)) * (1.0 - smoothstep(0.03, 0.1, v)) * step(0.14, u);
    base = mix(base, vec3(0.85, 0.72, 0.5), tooth * 0.45);
  } else {
    base = mix(ember * 0.9, dark, smoothstep(0.1, 0.75, u + ragged * 0.25));
    base = mix(base, orange, 0.45 * smoothstep(0.1, 0.5, v) * smoothstep(0.6, 0.2, u));
    base = mix(base, vec3(0.3, 0.6, 0.85), 1.0 - smoothstep(0.11, 0.19, u + ragged * 0.06));
  }
  base = mix(vec3(0.05, 0.045, 0.05), base, smoothstep(0.018, 0.034, u));
  if (vB.w > 0.02) base = mix(base, vec3(0.45, 0.13, 0.1), smoothstep(0.02, 0.3, vB.w));
  #ifdef RICH
    // Horn grows in sheets: fine streaks along the bill, faint steps across it, and small chips along its edge.
    float streak = noise(vec2(vLocal.x * 24.0, v * 34.0 + 9.0 * sign(vLocal.z))) * 0.6 + noise(vec2(vLocal.x * 70.0, v * 90.0)) * 0.4 - 0.5;
    float steps = smoothstep(0.12, 0.0, abs(fract(u * 9.0 + v * 0.5 + streak * 0.35) - 0.5));
    base *= 1.0 + 0.34 * streak - 0.1 * steps;
    base = mix(base, base * 0.72, smoothstep(0.62, 0.7, noise(vec2(vLocal.x * 130.0, v * 22.0))) * 0.22);
    float wet = pow(clamp(dot(normalize(n + vec3(0.0, 0.25, 0.0) * streak), glossy), 0.0, 1.0), 30.0);
    base += vec3(0.5, 0.5, 0.46) * wet * 0.34 * (1.0 + streak) + vec3(0.25, 0.28, 0.3) * rim * 0.3;
    // It's a thin shell over a light froth of bone, so the sun comes through at its edges.
    through = mix(vec3(1.15, 0.42, 0.08), base, 0.35);
    leafy = 0.35 + 0.5 * smoothstep(0.35, 0.95, 1.0 - facing);
  #else
  base += vec3(0.5, 0.5, 0.46) * pow(clamp(dot(n, glossy), 0.0, 1.0), 18.0) * 0.4 + vec3(0.25, 0.28, 0.3) * rim * 0.5;
  through = mix(vec3(0.95, 0.3, 0.05), base, 0.4);
  leafy = 0.45;
  #endif
} else if (kind < 5.5) {
  float r = length(vB.yz);
  base = mix(vec3(0.02, 0.016, 0.015), vec3(0.24, 0.11, 0.05), smoothstep(0.46, 0.56, r));
  base = mix(base, vec3(0.03), smoothstep(0.84, 0.95, r));
  // The glint that makes it alive, and the lid that comes down over it.
  vec2 glint = vB.yz - vec2(0.22 * vB.w, 0.36);
  base += vec3(1.5, 1.6, 1.6) * (1.0 - smoothstep(0.13, 0.24, length(glint)));
  base += vec3(0.16, 0.22, 0.26) * smoothstep(0.1, 0.9, vB.z) * 0.6;
  base = mix(base, vec3(0.34, 0.6, 0.84), smoothstep(-0.06, 0.06, vB.z - 1.1 + 2.2 * uBlink));
} else if (kind < 6.5) {
  float rings = smoothstep(0.04, 0.3, abs(fract(vB.y * 11.0) - 0.5));
  base = vec3(0.33, 0.41, 0.49) * (0.84 + 0.2 * rings + 0.3 * fuzz) * (0.9 + 0.2 * vB.z);
  base = mix(base, vec3(0.1, 0.095, 0.1), vB.w) + vec3(0.1, 0.12, 0.14) * rim;
} else {
  float over = step(kind, 7.5);
  base = mix(vec3(0.80, 0.12, 0.075), vec3(0.98, 0.79, 0.24), over) * (1.0 + 0.35 * strand + 0.2 * fuzz);
  through = base;
  leafy = 0.3;
}
`;

/** Bark, moss and leaves. */
const [BARK, MOSS, LEAF] = [0, 1, 2];

/** The middle of the branch at x, and its thickness there. It's straight where the bird sits, and thinner towards its leaves. */
const branchAt = (x: number) => {
  const away = smooth(0.14, 0.7, Math.abs(x));
  return {
    y: away * (0.035 * Math.sin(x * 2.1 + 0.6) + 0.03 * x * Math.abs(x)),
    z: away * 0.05 * Math.sin(x * 1.5 - 0.4),
    r: BRANCH * (x > 0 ? 1 - 0.5 * smooth(0.12, 1.3, x) : 1 + 0.16 * smooth(0.12, 0.9, -x)),
  };
};
/** How thick the moss lies, 0 to 1. None where the bird puts its feet. */
const mossAt = (x: number, round: number) => {
  const top = Math.max(0, Math.cos(round - 0.25 * Math.sin(x * 5)));
  return top * smooth(0.1, 0.26, Math.abs(x)) * smooth(-0.25, 0.5, Math.sin(x * 5.3 + 2.2) + 0.5 * Math.sin(x * 13 + 1) + 0.2);
};

function perchShape(seed: number) {
  const random = createRandom(seed + 91);
  const skin = createSkin();
  const knots = [-0.8, -0.36, 0.5, 0.86].map((x) => ({ x: x + random.between(-0.04, 0.04), round: random.between(0, 6.28), high: random.between(0.12, 0.28) }));
  const [rows, sides] = [36, 12];
  const surface = (x: number, round: number): V3 => {
    const { y, z, r } = branchAt(x);
    let k = 1 + (0.045 * Math.sin(round * 3 + x * 7) + 0.03 * Math.sin(round * 5 - x * 17)) * smooth(0.08, 0.2, Math.abs(x));
    for (const knot of knots) k += knot.high * Math.exp(-Math.pow((x - knot.x) / 0.04, 2)) * Math.max(0, Math.cos(round - knot.round));
    const d = r * k + mossAt(x, round) * (0.011 + 0.005 * Math.sin(x * 47 + round * 3));
    return [x, y + Math.cos(round) * d, z + Math.sin(round) * d];
  };
  const spine = new Vector3();
  // It broke off at one end, long ago. The other end goes on into twigs.
  const xs = Array.from({ length: rows + 1 }, (_, i) => -1.2 + (2.4 * i) / rows);
  skin.sheet(
    [xs[0], ...xs, 1.2].map((x, i) =>
      Array.from({ length: sides }, (_, s): Corner => {
        const round = (s / sides) * Math.PI * 2;
        const [stump, tip] = [i === 0, i === xs.length + 1];
        const c = branchAt(x);
        const p = surface(x, round);
        if (i === 1) p.length && (spine.set(p[0] + 0.03 * Math.sin(round * 2 + 1) + 0.016 * Math.sin(round * 5), p[1], p[2]));
        const at: V3 = stump ? [x + 0.045, c.y, c.z] : tip ? [x + 0.03, c.y, c.z] : i === 1 ? [spine.x, spine.y, spine.z] : p;
        return { at, own: [0, 0, 0, 0], look: [BARK, round, stump ? 1 : 0, mossAt(x, round)] };
      }),
    ),
    true,
    (p, i) => {
      const c = branchAt(clamp(p.x, -1.2, 1.2));
      return i === 0 ? spine.set(-1, 0, 0) : spine.set(p.x > 1.2 ? 1 : 0, p.y - c.y, p.z - c.z);
    },
  );
  // Blades of moss, thick where the moss is thick.
  for (let i = 0, blades = 0; i < 1500 && blades < 170; i++) {
    const x = random.between(-1.15, 1.1);
    const round = (random() + random() - 1) * 1.5;
    if (mossAt(x, round) < random.between(0.35, 1)) continue;
    blades++;
    const p = surface(x, round);
    const c = branchAt(x);
    const out = new Vector3(random.between(-0.7, 0.7), (p[1] - c.y) / c.r + 0.2, (p[2] - c.z) / c.r + random.between(-0.3, 0.3)).normalize();
    const high = random.between(0.009, 0.023);
    const turn = random.between(0, 3.14);
    const wide = random.between(0.0025, 0.005);
    const [dx, dz] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
    const tone = random();
    const lay = (t: number, w: number): Corner => ({ at: [p[0] + out.x * high * t + dx * w, p[1] + out.y * high * t - 0.002, p[2] + out.z * high * t + dz * w], own: [0, 0, t * 0.08, tone], look: [MOSS, t, w, tone] });
    skin.sheet([[lay(0, -1), lay(0, 1)], [lay(1, 0), lay(1, 0)]], false, () => out.clone().setY(out.y + 0.5));
  }
  // Leaves on twigs of their own, with their faces turned a little to the side you see them from.
  const leaves = [
    { x: -0.84, round: 0.4, way: new Vector3(-0.3, 0.62, 0.42), long: 0.34, tone: 0.2, tilt: 0.5 },
    { x: 1.02, round: 0.3, way: new Vector3(0.5, 0.72, 0.12), long: 0.34, tone: 0.8, tilt: 0.65 },
    { x: 1.17, round: 1.8, way: new Vector3(0.72, 0.05, 0.5), long: 0.4, tone: 0.45, tilt: 0.45 },
  ];
  for (const { x, round, way, long, tone, tilt } of leaves) {
    way.normalize();
    const root = new Vector3(...surface(x, round));
    const stalk = 0.11;
    const flat = new Vector3().crossVectors(way, new Vector3(0, 1, 0)).normalize();
    const up = new Vector3().crossVectors(flat, way).normalize();
    const side = flat.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, -Math.sin(tilt) * Math.sign(flat.z || 1));
    up.crossVectors(side, way).normalize();
    // It rises on its stalk and then bends over under its own weight.
    const along = (d: number) => root.clone().addScaledVector(way, d).addScaledVector(new Vector3(0, -1, 0), 1.35 * d * d);
    const phase = tone * 5 + x;
    skin.tube(
      [0, 0.33, 0.66, 1].map((t) => {
        const p = along(t * stalk);
        return { at: [p.x, p.y, p.z] as V3, wide: 0.0046 - 0.0018 * t, own: [0, phase, t * 0.16, 1] as V4, look: [BARK, 0, 0.5, 0] as V4 };
      }),
      5,
      [side.x, side.y, side.z],
    );
    const length = 11;
    skin.sheet(
      Array.from({ length: length + 1 }, (_, i) => {
        const t = i / length;
        // Broad in the middle, with a long drip tip.
        const half = long * (0.21 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.85) * (1 - smooth(0.72, 0.95, t) * 0.55) + 0.006 * (1 - t));
        const p = along(stalk + t * long);
        return [-1, -0.55, 0, 0.55, 1].map((w): Corner => {
          const ripple = 0.006 * Math.sin(t * 21 + w * 2) * w * w;
          const q = p.clone().addScaledVector(side, w * half).addScaledVector(up, Math.abs(w) * half * 0.3 - w * w * half * 0.12 + ripple);
          return { at: [q.x, q.y, q.z], own: [t, phase, 0.16 + 0.55 * t, 1], look: [LEAF, t, w, tone] };
        });
      }),
      false,
      () => up,
    );
  }
  return skin.build();
}

const PERCH_PAINT = /* glsl */ `
float kind = floor(vB.x + 0.5);
if (kind < 0.5) {
  // Bark runs along the branch in ridges, with crusts of lichen on it, and moss on top.
  vec3 q = vLocal + 0.03 * (noise3(vLocal * 13.0) - 0.5);
  float ridges = noise3(q * vec3(8.0, 75.0, 75.0)) * 0.55 + noise3(q * vec3(30.0, 140.0, 140.0)) * 0.3 + noise3(q * 220.0) * 0.15;
  float grain = smoothstep(0.28, 0.72, ridges);
  base = mix(vec3(0.20, 0.155, 0.135), vec3(0.47, 0.405, 0.345), grain);
  base = mix(base, vec3(0.40, 0.30, 0.22), 0.5 * smoothstep(0.45, 0.7, noise3(vLocal * 6.0 + 4.0)));
  float crust = noise3(q * 17.0 + 7.0) * 0.6 + noise3(q * 47.0) * 0.28 + noise3(q * 130.0) * 0.12;
  base = mix(base, vec3(0.53, 0.56, 0.48) * (0.8 + 0.35 * grain), smoothstep(0.57, 0.66, crust) * 0.6);
  float moss = smoothstep(0.2, 0.42, vB.w + 0.45 * (noise3(vLocal * 60.0) - 0.5) + 0.25 * (grain - 0.5));
  float pile = noise3(q * vec3(118.0, 97.0, 104.0)) * 0.5 + noise3(q.zxy * 61.0) * 0.5;
  base = mix(base, mix(vec3(0.19, 0.27, 0.10), vec3(0.50, 0.56, 0.20), smoothstep(0.2, 0.8, pile)), moss);
  shade = mix(0.6 + 0.4 * grain, 0.6 + 0.4 * pile, moss);
  // The broken end shows its wood.
  if (vB.z > 0.02 && vB.z < 0.45 || vB.z > 0.55) base = mix(base, vec3(0.44, 0.32, 0.22) * (0.6 + 0.6 * ridges), smoothstep(0.02, 0.2, vB.z));
} else if (kind < 1.5) {
  base = mix(vec3(0.22, 0.31, 0.11), mix(vec3(0.46, 0.55, 0.19), vec3(0.60, 0.62, 0.27), vB.w), vB.y);
  through = vec3(0.72, 0.8, 0.25);
  leafy = 0.8;
} else {
  float w = abs(vB.z);
  float vein = smoothstep(0.07, 0.0, w) + 0.45 * smoothstep(0.1, 0.0, abs(fract(vB.y * 9.0 - w * 1.1) - 0.5)) * smoothstep(1.0, 0.6, w);
  base = mix(vec3(0.19, 0.38, 0.2), vec3(0.36, 0.53, 0.2), vB.w) * (0.88 + 0.24 * noise3(vLocal * 30.0));
  base = mix(base, base * 1.5 + 0.03, clamp(vein, 0.0, 1.0) * 0.7);
  through = mix(vec3(0.62, 0.78, 0.22), vec3(0.84, 0.86, 0.3), vB.w) * (0.85 + 0.2 * vein);
  leafy = 1.0;
}
`;

/** Something that follows a wish quickly and comes to rest without swinging past it, however long a frame takes. */
interface Ease {
  now: number;
  wish: number;
  speed: number;
  /** How keen it is. 3 takes a second and a half, 20 a quarter of one. */
  keen: number;
}
const ease = (now: number, keen: number): Ease => ({ now, wish: now, speed: 0, keen });
function follow(e: Ease, dt: number) {
  const off = e.now - e.wish;
  const fade = Math.exp(-e.keen * dt);
  const pull = (e.speed + e.keen * off) * dt;
  e.now = e.wish + (off + pull) * fade;
  e.speed = (e.speed - e.keen * pull) * fade;
}

/** The bird in its feathers. The rich one is made in the worker, and put on with `wear`. */
export function sculptToucan(quality: Quality = 'plain') {
  const shape = birdShape(quality === 'rich');
  // Leaning, hopping and looking about never take it out of this.
  shape.boundingSphere = new Sphere(new Vector3(0, 0.15, 0), 0.65);
  return shape;
}

export interface Toucan extends Creature {
  /** Puts on finer feathers. */
  wear(coat: BufferGeometry): void;
}

/** How long it calls, wipes its bill, and is in the air. */
const CALL = 2.1;
const WIPE = 2.3;
const HOP = 0.3;
const CROUCH = 0.16;

/**
 * A white-throated toucan on a branch of its own. The branch runs along x through the origin, and the bird sits on top of it at
 * x = 0, facing +x and a little towards +z.
 */
export function createToucan(air: Air, { seed, made = sculptToucan(), bare = false }: { seed: number; made?: BufferGeometry; /** Without the branch, to sit on one that's there already. */ bare?: boolean }): Toucan {
  const random = createRandom(seed);
  const rich = air.quality === 'rich';
  const shy = createShy(1, 0.3);
  const uniforms = {
    uHead: { value: new Vector4(0, 1, 0, 0) },
    uLean: { value: new Vector4(0, 0, 1, 0) },
    uTail: { value: new Vector4() },
    uHop: { value: new Vector3() },
    uTurn: { value: HOME_TURN },
    uJaw: { value: 0 },
    uBlink: { value: 0 },
    uBreath: { value: 0 },
    uLoose: { value: 0 },
    uWing: { value: 0 },
    uCrouch: { value: 0 },
  };
  const bird = new Mesh(made, createPaint(air, { declare: (rich ? '#define RICH' : '') + DECLARE, attributes: ATTRIBUTES, bend: BEND, paint: PAINT, uniforms }));
  bird.position.y = BRANCH;
  const perch = new Mesh(
    perchShape(seed),
    createPaint(air, {
      declare: 'varying vec4 vB;',
      attributes: 'attribute vec4 a, b;',
      bend: 'vB = b; if (a.z > 0.0) p += wind((modelMatrix * vec4(p * 0.2, 1.0)).xyz, a.z, a.y) * 0.3;',
      paint: PERCH_PAINT,
    }),
  );
  const group = new Group();
  if (bare) group.add(bird);
  else group.add(perch, bird);

  // The pose. Turning is towards its right, and pitch is up.
  const yaw = ease(0.16, 17);
  const pitch = ease(-0.03, 16);
  const roll = ease(0.05, 13);
  const bow = ease(0, 7);
  const tail = ease(0, 12);
  const swing = ease(0, 9);
  const jaw = ease(0, 60);
  const lid = ease(0, 46);
  const crouch = ease(0, 22);
  const wing = ease(0, 20);
  const eases = [yaw, pitch, roll, bow, tail, swing, jaw, lid, crouch, wing];

  let clock = random.between(0, 9);
  /** Seconds until the next of each. */
  let [glance, blink, flick, act] = [random.between(0.4, 1.4), random.between(0.5, 3), random.between(2, 5), random.between(5, 9)];
  let doing: 'rest' | 'wipe' | 'hop' | 'call' = 'rest';
  let since = 0;
  let strokes: number[] = [];
  let turn = HOME_TURN;
  let [from, to] = [turn, turn];
  /** Turns still to hop to. */
  let hops: number[] = [];
  let asked = false;
  let wary = 0;

  const [q, r] = [new Quaternion(), new Quaternion()];
  const [X, Y, Z] = [new Vector3(1, 0, 0), new Vector3(0, -1, 0), new Vector3(0, 0, 1)];
  const spot = new Vector3();
  const body = { x: 0, y: BRANCH + 0.2, z: 0, r: 0.27 };
  const home = [0, BRANCH + 0.2, 0, 1, 0, 0];

  const axisOf = (into: Vector4) => {
    const s = Math.sqrt(Math.max(0, 1 - q.w * q.w));
    if (s < 1e-5) into.set(0, 1, 0, 0);
    else into.set(q.x / s, q.y / s, q.z / s, 2 * Math.acos(clamp(q.w, -1, 1)));
  };

  /** Looks straight at the eye with the side of its face, as birds do. */
  const lookAtEye = (frame: Frame, off: number) => {
    spot.set(frame.eye.x, frame.eye.y - BRANCH - 0.33, frame.eye.z);
    const way = Math.atan2(spot.z, spot.x) - turn;
    const wrapped = Math.atan2(Math.sin(way), Math.cos(way));
    const side = wrapped > yaw.now ? -1 : 1;
    yaw.wish = clamp(wrapped + side * off, -1.9, 1.9);
    pitch.wish = clamp(Math.atan2(spot.y, Math.hypot(spot.x, spot.z)) * 0.6, -0.45, 0.45) + 0.04;
    roll.wish = random.between(-0.3, 0.3);
  };

  const look = (frame: Frame) => {
    const k = random();
    if (k < 0.2 + 0.5 * wary) lookAtEye(frame, random.between(0.5, 1.1));
    else if (k < 0.5) {
      // A small correction, not a new direction.
      yaw.wish = clamp(yaw.wish + random.between(-0.32, 0.32), -1.5, 1.5);
      pitch.wish = clamp(pitch.wish + random.between(-0.16, 0.16), -0.4, 0.35);
    } else {
      const far = random() < 0.28 ? 1.5 : 0.75;
      yaw.wish = random.between(-far, far);
      pitch.wish = random.between(-0.3, 0.2);
      roll.wish = random() < 0.4 ? random.between(-0.5, 0.5) : random.between(-0.08, 0.08);
    }
    // Mostly short rests between looks, now and then a long one.
    const rest = random();
    glance = 0.28 + 3.2 * rest * rest * rest + 0.5 * random();
  };

  const startHop = () => {
    doing = 'hop';
    since = 0;
    from = turn;
    to = hops.shift()!;
  };

  const choose = () => {
    const k = random();
    // It can only reach the branch with its bill when it sits more or less along it.
    if (k < 0.42 && Math.abs(Math.cos(turn)) > 0.6) {
      doing = 'wipe';
      since = 0;
      strokes = Array.from({ length: 4 }, () => random.between(0.75, 1.2));
    } else if (k < 0.8) {
      const there = Math.abs(turn - HOME_TURN) > 0.2 ? HOME_TURN + random.between(-0.05, 0.08) : random.between(1.3, 2.5);
      hops = Math.abs(there - turn) > 1 ? [mix(turn, there, random.between(0.42, 0.58)), there] : [there];
      startHop();
    } else {
      tail.wish = random.between(0.35, 0.6);
      flick = random.between(0.5, 1.1);
    }
    // It doesn't stay turned away for long.
    act = Math.abs(turn - HOME_TURN) > 0.2 || hops.length || doing === 'hop' ? random.between(4, 9) : random.between(5, 15);
  };

  const rest = () => {
    doing = 'rest';
    bow.wish = 0;
    roll.wish = 0;
    glance = random.between(0.1, 0.4);
  };

  const pose = () => {
    const u = uniforms;
    q.setFromAxisAngle(Y, yaw.now).multiply(r.setFromAxisAngle(Z, pitch.now)).multiply(r.setFromAxisAngle(X, roll.now));
    axisOf(u.uHead.value);
    // Away from the pointer, but never off its feet.
    const [sx, sz] = [shy.strayed[0], shy.strayed[2]];
    const far = Math.hypot(sx, sz);
    const lean = (0.3 * far) / (0.45 + far);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [ahead, beside] = far > 1e-4 ? [((sx * c + sz * s) / far) * lean, ((-sx * s + sz * c) / far) * lean] : [0, 0];
    q.setFromAxisAngle(Z, Math.min(0.42, -bow.now - ahead)).multiply(r.setFromAxisAngle(X, beside));
    axisOf(u.uLean.value);
    u.uTail.value.set(tail.now + 0.35 * bow.now, swing.now, 0, 0);
    u.uTurn.value = turn;
    u.uJaw.value = Math.max(0, jaw.now);
    u.uBlink.value = clamp(lid.now);
    u.uBreath.value = 0.0022 * Math.sin(clock * 3.3 + 0.5 * Math.sin(clock * 0.7));
    u.uCrouch.value = crouch.now;
    u.uWing.value = Math.max(0, wing.now);
    spot.set(0.03, 0.19, 0).applyQuaternion(q);
    body.x = spot.x * c - spot.z * s;
    body.z = spot.x * s + spot.z * c;
    body.y = BRANCH + 0.03 + spot.y - crouch.now + u.uHop.value.y;
  };
  pose();

  return {
    name: 'White-throated toucan',
    latin: 'Ramphastos tucanus',
    group,
    bodies: [body],
    poke() {
      asked = true;
    },
    wear(coat) {
      bird.geometry.dispose();
      bird.geometry = coat;
    },
    step(frame) {
      const dt = Math.min(frame.dt, 0.1);
      if (!dt) return;
      clock += dt;
      since += dt;
      shy.step(dt, frame, (_, into) => {
        for (let i = 0; i < 6; i++) into[i] = home[i];
      });
      const strayed = Math.hypot(shy.strayed[0], shy.strayed[1], shy.strayed[2]);
      if (strayed > 0.25 && wary < 0.1) glance = Math.min(glance, 0.12);
      wary = mix(wary, clamp(strayed * 1.5), 1 - Math.exp(-4 * dt));

      if (asked && doing !== 'hop') {
        asked = false;
        if (doing !== 'call') {
          doing = 'call';
          since = 0;
          hops = [];
        }
      }
      if (doing === 'call') {
        // Down first, then the head goes right back, and the bill claps twice and stays open for the call.
        const t = since;
        const up = t > 0.2 && t < 1.55;
        bow.wish = t < 0.2 ? 0.2 : up ? -0.34 : 0;
        bow.keen = 9;
        pitch.keen = up ? 13 : 9;
        pitch.wish = t < 0.2 ? -0.5 : up ? 0.84 + 0.13 * Math.sin((t - 0.9) * 15) * smooth(0.85, 1, t) : 0;
        yaw.wish = up || t < 0.2 ? yaw.now * 0.2 : yaw.wish;
        roll.wish = 0;
        jaw.wish = t < 0.28 ? 0 : t < 0.5 ? 0.5 : t < 0.58 ? 0 : t < 0.76 ? 0.5 : t < 0.84 ? 0 : t < 1.5 ? 0.3 + 0.16 * Math.sin((t - 0.84) * 15) : 0;
        tail.wish = up ? 0.5 : 0;
        if (t > 1.55 && t - dt <= 1.55) lookAtEye(frame, 0.5);
        if (t > CALL) {
          bow.keen = 7;
          pitch.keen = 16;
          doing = 'rest';
          // It goes on looking at you for a while.
          glance = random.between(1.2, 2.2);
          act = Math.max(act, 4);
        }
      } else if (doing === 'wipe') {
        // Bends down to the branch, strokes one side of the bill on it and then the other, and sits up again.
        const t = since / WIPE;
        const down = t > 0.02 && t < 0.84;
        bow.wish = down ? 0.78 : 0;
        // Along the branch, whichever way it's sitting.
        const branch = Math.cos(turn) > 0 ? 0 : Math.PI;
        const stroke = clamp((t - 0.24) / 0.56);
        const i = Math.min(3, Math.floor(stroke * 4));
        const wave = Math.sin(stroke * Math.PI * 4) * strokes[i];
        yaw.wish = down ? clamp((branch - turn) * 1.75, -1.5, 1.5) + 0.2 * wave : yaw.wish;
        pitch.wish = down ? -0.16 - 0.07 * Math.abs(wave) : 0;
        roll.wish = down ? 0.75 * wave : 0;
        if (t > 1) rest();
      } else if (doing === 'hop') {
        const t = since - CROUCH;
        crouch.wish = t < 0 ? 0.03 : 0;
        bow.wish = t < 0 ? 0.16 : 0.02;
        wing.wish = t > -0.04 && t < HOP * 0.7 ? 1 : 0;
        const k = clamp(t / HOP);
        turn = mix(from, to, k * k * (3 - 2 * k));
        uniforms.uHop.value.y = 0.075 * 4 * k * (1 - k);
        uniforms.uLoose.value = smooth(0, 0.3, k) * smooth(1, 0.75, k);
        yaw.wish = clamp(yaw.wish, -0.6, 0.6);
        if (k >= 1) {
          uniforms.uHop.value.y = 0;
          // It lands softly, and the tail shows it.
          crouch.speed += 0.55;
          tail.wish = 0.42;
          flick = 0.22;
          if (hops.length && since > CROUCH + HOP + 0.3) startHop();
          else if (!hops.length) rest();
        }
      } else {
        bow.wish = 0.035 * Math.sin(clock * 0.43) + 0.02 * Math.sin(clock * 1.13);
        glance -= dt;
        act -= dt * (1 - wary);
        if (glance <= 0) look(frame);
        if (act <= 0) choose();
      }
      if (doing !== 'hop') crouch.wish = 0;
      flick -= dt;
      if (flick <= 0 && doing !== 'call') {
        // The tail goes up, comes down, and sometimes does it again.
        const raised = tail.wish > 0.1;
        tail.wish = raised ? random.between(-0.04, 0.04) : random.between(0.16, 0.5);
        swing.wish = random.between(-0.12, 0.12);
        flick = raised ? (random() < 0.3 ? 0.3 : random.between(2.5, 9)) : random.between(0.16, 0.7);
      }
      blink -= dt;
      lid.wish = blink < 0.09 ? 1 : 0;
      if (blink <= 0) blink = random() < 0.18 ? 0.3 : random.between(1.4, 6);
      for (const e of eases) follow(e, dt);
      pose();
    },
    dispose() {
      for (const mesh of [bird, perch]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
