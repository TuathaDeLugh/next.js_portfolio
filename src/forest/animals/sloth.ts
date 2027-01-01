import { BufferAttribute, type BufferGeometry, Color, Euler, Group, IcosahedronGeometry, Matrix4, Mesh, Quaternion, Sphere, Vector3 } from 'three';
import { type Air, clamp, createMould, createPaint, createRandom, type Creature, type Frame, mix, type Random, smooth } from '../kit';
import type { Quality } from '../quality';
import { createNear, slim } from './slim';

type V3 = readonly [number, number, number];
const { abs, cos, exp, hypot, max, min, PI, sin, sqrt } = Math;

/* ---------------------------------------------------------------- the branch */

/** The branch runs along x through the origin: thick at +x, where it grows out of a trunk, and thin at -x, where it ends in twigs. */
const ENDS = [-2.75, 4.3] as const;
const branchY = (x: number) => 0.065 * (sin(0.9 * x + 0.5) - sin(0.5)) + 0.03 * smooth(-1.3, -2.8, x);
const branchZ = (x: number) => 0.05 * (sin(1.1 * x - 0.3) + sin(0.3));
export const branchThick = (x: number) => mix(0.022, 0.108, smooth(ENDS[0], -1.1, x)) + 0.016 * smooth(0.6, 2.9, x) + 0.05 * smooth(3.3, ENDS[1], x) ** 2;
/** The middle of the trunk it grows out of, as high as the branch. */
export const STEM: V3 = [ENDS[1] + 0.05, branchY(ENDS[1]), branchZ(ENDS[1])];
/** How far a point is from the middle of the branch, and from its bark. */
export const fromBark = (p: Vector3) => hypot(p.y - branchY(p.x), p.z - branchZ(p.x)) - branchThick(p.x);

/* ---------------------------------------------------------------- how it hangs */

/** Bones 0 to 3 are the chest, the hips, the neck and the head. Each limb then has three: upper, lower, and the foot with its claws. */
const CHEST = 0;
const HIPS = 1;
const NECK = 2;
const HEAD = 3;
const limbBone = (limb: number) => 4 + limb * 3;
const BONES = 16;

interface Limb {
  /** 1 hooks on from the near side of the branch, -1 from the far side. */
  side: 1 | -1;
  /** The shoulder or the hip. */
  root: Vector3;
  /** Where along the branch it holds on, and how far round the branch its foot is turned. */
  x: number;
  roll: number;
  upper: number;
  lower: number;
  /** The way the elbow or the knee points. */
  pole: Vector3;
  /** Half its thickness at the root, the elbow and the wrist. */
  thick: V3;
  on: 0 | 1;
}
const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** It hangs on its back with its head at -x and its right side towards +z. Its arms are half as long again as its legs. */
const LIMBS: readonly Limb[] = [
  { side: 1, root: v3(-0.25, -0.79, 0.2), x: -0.4, roll: -0.1, upper: 0.42, lower: 0.43, pole: v3(0.6, -0.1, 0.8), thick: [0.088, 0.066, 0.055], on: CHEST },
  { side: -1, root: v3(-0.31, -0.79, -0.05), x: -0.71, roll: 0.05, upper: 0.42, lower: 0.43, pole: v3(0.3, 0.1, -1), thick: [0.088, 0.066, 0.055], on: CHEST },
  { side: 1, root: v3(0.3, -0.67, 0.07), x: 0.27, roll: -0.02, upper: 0.31, lower: 0.32, pole: v3(-0.45, -0.1, 0.85), thick: [0.095, 0.07, 0.055], on: HIPS },
  { side: -1, root: v3(0.35, -0.67, -0.19), x: 0.61, roll: 0.1, upper: 0.31, lower: 0.32, pole: v3(-0.6, 0, -0.8), thick: [0.095, 0.07, 0.055], on: HIPS },
];
const NECK_AT = v3(-0.36, -0.83, 0.12);
const HEAD_AT = v3(-0.6, -0.79, 0.28);
/** The way it faces when nobody is there: yaw towards +x, pitch up, and a tilt. */
const GAZE: V3 = [-0.28, -0.06, 0.07];

/** Where the wrist is, measured from the middle of the branch: z points out of the bark, y up, x along. */
const wristIn = (limb: Limb) => v3(0, -0.11, branchThick(limb.x) + 0.05);

const X = new Vector3();
const Y = new Vector3();
const Z = new Vector3();
const UP = v3(0, 1, 0);
const turnX = new Matrix4();
/** The frame of a foot that holds the branch at x. */
function grip(x: number, side: number, roll: number, into: Matrix4) {
  X.set(1, (branchY(x + 0.01) - branchY(x - 0.01)) / 0.02, (branchZ(x + 0.01) - branchZ(x - 0.01)) / 0.02).multiplyScalar(side).normalize();
  Z.crossVectors(X, UP).normalize();
  Y.crossVectors(Z, X);
  return into.makeBasis(X, Y, Z).setPosition(x, branchY(x), branchZ(x)).multiply(turnX.makeRotationX(-roll));
}

const reach = new Vector3();
const across = new Vector3();
/** Where the elbow is, when the shoulder and the wrist are given. */
function elbowOf(root: Vector3, wrist: Vector3, limb: Limb, pole: Vector3, into: Vector3) {
  reach.subVectors(wrist, root);
  const far = reach.length();
  const d = min(far, (limb.upper + limb.lower) * 0.999);
  reach.divideScalar(far);
  across.copy(pole).addScaledVector(reach, -pole.dot(reach)).normalize();
  const a = (d * d + limb.upper ** 2 - limb.lower ** 2) / (2 * d);
  return into.copy(root).addScaledVector(reach, a).addScaledVector(across, sqrt(max(0, limb.upper ** 2 - a * a)));
}
/** A frame that points along a bone, with the elbow's side kept in mind, so that it never spins round. */
function along(from: Vector3, to: Vector3, pole: Vector3, into: Matrix4) {
  X.subVectors(to, from).normalize();
  Z.crossVectors(X, pole).normalize();
  Y.crossVectors(Z, X);
  return into.makeBasis(X, Y, Z).setPosition(from);
}

/** The pose its skin is made in. The bones move it from here. */
const REST = LIMBS.map((limb) => {
  const foot = grip(limb.x, limb.side, limb.roll, new Matrix4());
  const wrist = wristIn(limb).applyMatrix4(foot);
  const elbow = elbowOf(limb.root, wrist, limb, limb.pole, new Vector3());
  return {
    foot,
    wrist,
    elbow,
    upper: along(limb.root, elbow, limb.pole, new Matrix4()).invert(),
    lower: along(elbow, wrist, limb.pole, new Matrix4()).invert(),
    unfoot: foot.clone().invert(),
    /** Along the lower arm, which can twist. */
    axis: wrist.clone().sub(elbow).normalize(),
  };
});
const gazeOf = (yaw: number, pitch: number, tilt: number, into: Quaternion) => into.setFromEuler(euler.set(-pitch, yaw, tilt, 'YXZ'));
const euler = new Euler();
const REST_GAZE = gazeOf(...GAZE, new Quaternion());
const UNGAZE = REST_GAZE.clone().invert();

/* ---------------------------------------------------------------- how it moves */

/** When each part of an answer happens, in seconds after the click. */
const ANSWER = { turn: 0.9, blink: 2.75, unhook: 2.7, wave: 4.9, waved: 7, hook: 6.9, done: 9.2 } as const;
/** Where its wrist is when it waves, and how the foot is turned: claws up, curling towards the eye. */
const WAVE_AT = v3(-0.87, -0.46, 0.42);
const WAVE_TURN = new Quaternion().setFromEuler(new Euler(-0.35, 2.65, 0.12, 'YXZ'));
const WAVE_POLE = v3(0.35, 0.6, 0.6);

/** A value that follows another one without ever jumping. */
const spring = (at: number) => ({
  at,
  speed: 0,
  to(goal: number, stiff: number, dt: number) {
    // Solved exactly, so that a slow frame can't make it overshoot.
    const off = this.at - goal;
    const k = (this.speed + stiff * off) * dt;
    const e = exp(-stiff * dt);
    this.at = goal + (off + k) * e;
    this.speed = (this.speed - stiff * k) * e;
  },
  set(goal: number) {
    this.at = goal;
    this.speed = 0;
  },
});

/** Everything about the sloth that moves, without anything to draw. `bones` are matrices that take the skin from the pose it was made in to the pose it's in now. */
export function createSlothRig(seed: number) {
  const random = createRandom(seed);
  const bones = Array.from({ length: BONES }, () => new Matrix4());
  const feet = LIMBS.map((limb, i) => ({ x: limb.x, from: limb.x, to: limb.x, start: -1, long: 1, lift: 0, at: REST[i].foot.clone() }));
  const gaze = { yaw: spring(GAZE[0]), pitch: spring(GAZE[1]), tilt: spring(GAZE[2]) };
  /** How far it has turned after the pointer. It takes its time. */
  const after = { yaw: spring(0), pitch: spring(0) };
  const idle = { from: [...GAZE], to: [...GAZE], start: 0, long: 1, next: 4 + random() * 3 };
  const turned = spring(0);
  const head = HEAD_AT.clone();
  let clock = 0;
  let nextStep = 5 + random() * 4;
  let nextBlink = 2.5 + random() * 3;
  let blinkAt = -9;
  /** Seconds since the click, or less than 0. */
  let since = -1;
  let asked = false;
  /** Motion is off and it was clicked. */
  let shown = false;
  let replying = 0;
  let lids = 0;
  let breath = 0;

  const body = new Matrix4();
  const [m, n] = [new Matrix4(), new Matrix4()];
  const [root, wrist, elbow, pole, p, q, towards] = Array.from({ length: 7 }, () => new Vector3());
  const [turn, turn2, turn3] = [new Quaternion(), new Quaternion(), new Quaternion()];
  const ONE = v3(1, 1, 1);
  const NONE = new Quaternion();

  /** Turns by q about a point, after moving by shift. */
  const about = (at: Vector3, by: Quaternion, into: Matrix4) => into.makeRotationFromQuaternion(by).setPosition(p.copy(at).applyQuaternion(by).negate().add(at));

  /** `lure` is where the pointer is, near its head, and `pull` how much it cares, from 0 to 1. */
  function step(dt: number, eye: Vector3, lure = eye, pull = 0) {
    const still = dt <= 0;
    if (asked) {
      asked = false;
      if (still) shown = !shown;
      else if (since < 0) since = 0;
    }
    if (!still) {
      // It was left looking at somebody while Motion was off: from here it looks away as slowly as ever.
      if (shown) {
        shown = false;
        turned.set(1);
      }
      dt = min(dt, 0.1);
      clock += dt;
      if (since >= 0) since += dt;
      if (since > ANSWER.done) since = -1;
    }
    const answering = since >= 0;
    const s = since;
    replying = shown ? 1 : answering ? smooth(0, 1.5, s) * (1 - smooth(ANSWER.done - 1.2, ANSWER.done, s)) : 0;

    // Idle: now and then it looks somewhere else, moves one foot a hand's width along, or blinks.
    if (!answering && clock > idle.next) {
      idle.from = idle.to;
      idle.to = [random.between(-0.95, 0.3), random.between(-0.3, 0.22), random.between(-0.16, 0.2)];
      idle.start = clock;
      idle.long = random.between(4, 6);
      idle.next = clock + idle.long + random.between(4, 9);
    }
    if (!answering && clock > nextStep) {
      const foot = feet[random() < 0.7 ? (random() < 0.5 ? 0 : 1) : random() < 0.5 ? 2 : 3];
      const own = LIMBS[feet.indexOf(foot)].x;
      foot.from = foot.to;
      foot.to = own + (foot.to > own ? -1 : 1) * random.between(0.035, 0.06);
      foot.start = clock;
      foot.long = random.between(5, 7);
      nextStep = clock + foot.long + random.between(5, 10);
    }
    if (!answering && clock > nextBlink && clock - blinkAt > 3) {
      blinkAt = clock;
      nextBlink = clock + random.between(5, 11);
    }
    if (answering && s >= ANSWER.blink && clock - blinkAt > s - ANSWER.blink + 2.2) blinkAt = clock;
    const b = clock - blinkAt;
    const doze = 0.5 + 0.5 * sin(clock * 0.17 + 1);
    lids = mix(mix(0.02, 0.2, doze * (1 - turned.at)), 1, smooth(0, 0.65, b) * (1 - smooth(0.95, 1.9, b)));

    // The body: it breathes, and swings a very little under its feet.
    breath = sin(clock * 1.15);
    const away = s < 0 ? 0 : smooth(ANSWER.unhook, ANSWER.wave, s) * (1 - smooth(ANSWER.hook, ANSWER.done - 0.1, s));
    turn.setFromEuler(euler.set(0.014 * sin(clock * 0.43) - 0.05 * away, 0, 0.01 * sin(clock * 0.31 + 1) + 0.02 * away));
    let drift = 0;
    for (let i = 0; i < 4; i++) drift += (feet[i].x - LIMBS[i].x) * 0.16;
    body.compose(p.set(drift, 0.005 * breath - 0.018 * away, 0), turn, ONE);
    turn.setFromEuler(euler.set(0.01 * sin(clock * 0.37 + 2), 0, 0.012 * breath));
    bones[CHEST].copy(body).multiply(about(q.set(0.02, -0.9, 0), turn, m));
    turn.setFromEuler(euler.set(-0.008 * sin(clock * 0.29), 0, -0.01 * breath));
    bones[HIPS].copy(body).multiply(about(q.set(0.02, -0.9, 0), turn, m));

    // The head.
    if (!still) turned.to(answering && s >= ANSWER.turn ? 1 : 0, answering ? 2.9 : 1.1, dt);
    const look = shown ? 1 : turned.at;
    const k = smooth(0, 1, (clock - idle.start) / idle.long);
    towards.copy(eye).sub(head);
    const yaw = clamp(Math.atan2(towards.x, towards.z), -2.4, 1.9);
    const pitch = clamp(Math.atan2(towards.y, hypot(towards.x, towards.z)), -0.8, 0.8);
    const goal = [mix(mix(idle.from[0], idle.to[0], k), yaw, look), mix(mix(idle.from[1], idle.to[1], k), pitch, look), mix(mix(idle.from[2], idle.to[2], k), 0.13, look)];
    if (!still) {
      towards.copy(lure).sub(head);
      after.yaw.to(pull * (1 - look) * clamp(0.45 * (Math.atan2(towards.x, towards.z) - goal[0]), -0.45, 0.45), 1.5, dt);
      after.pitch.to(pull * (1 - look) * clamp(0.45 * (Math.atan2(towards.y, hypot(towards.x, towards.z)) - goal[1]), -0.3, 0.3), 1.5, dt);
      goal[0] += after.yaw.at;
      goal[1] += after.pitch.at;
    }
    [gaze.yaw, gaze.pitch, gaze.tilt].forEach((g, i) => (still ? g.set(goal[i]) : g.to(goal[i], 6, dt)));
    gazeOf(gaze.yaw.at, gaze.pitch.at, gaze.tilt.at, turn).multiply(UNGAZE);
    turn2.copy(NONE).slerp(turn, 0.3);
    bones[NECK].copy(bones[CHEST]).multiply(about(NECK_AT, turn2, m));
    head.copy(HEAD_AT).applyMatrix4(bones[NECK]);
    bones[HEAD].makeRotationFromQuaternion(turn).setPosition(p.copy(HEAD_AT).applyQuaternion(turn).negate().add(head));

    // The limbs: feet first, then the knees and elbows follow.
    LIMBS.forEach((limb, i) => {
      const foot = feet[i];
      const rest = REST[i];
      const u = foot.start < 0 ? 1 : clamp((clock - foot.start) / foot.long);
      foot.x = mix(foot.from, foot.to, smooth(0.22, 0.78, u));
      foot.lift = smooth(0, 0.3, u) * (1 - smooth(0.7, 1, u));
      grip(foot.x, limb.side, limb.roll, foot.at);
      // Lifting: the claws open a little round the wrist and rise clear of the bark.
      if (foot.lift > 0) foot.at.multiply(m.makeTranslation(0, 0.045 * foot.lift, 0.022 * foot.lift)).multiply(n.makeRotationX(0.3 * foot.lift));
      wrist.copy(rest.wrist).applyMatrix4(rest.unfoot).applyMatrix4(foot.at);
      pole.copy(limb.pole);
      if (i === 0 && away > 0) {
        // Up and off the branch first, then out to where everybody can see it.
        const t = away;
        turn2.setFromRotationMatrix(foot.at);
        q.copy(wrist);
        const a = (1 - t) * (1 - t);
        const c = 2 * t * (1 - t);
        wrist.set(
          q.x * a + (q.x - 0.06) * c + WAVE_AT.x * t * t,
          q.y * a + (q.y + 0.12) * c + WAVE_AT.y * t * t,
          q.z * a + (q.z + 0.26) * c + WAVE_AT.z * t * t,
        );
        const swing = sin(((s - ANSWER.wave) / (ANSWER.waved - ANSWER.wave)) * PI * 4) * smooth(ANSWER.wave, ANSWER.wave + 0.5, s) * (1 - smooth(ANSWER.waved - 0.5, ANSWER.waved, s));
        wrist.x += 0.055 * swing;
        turn2.slerp(WAVE_TURN, smooth(0.12, 0.95, t)).premultiply(turn3.setFromAxisAngle(p.set(0, 0, 1), -0.3 * swing));
        pole.lerp(WAVE_POLE, t);
        // The foot is turned about its wrist.
        p.copy(rest.wrist).applyMatrix4(rest.unfoot).applyQuaternion(turn2);
        foot.at.makeRotationFromQuaternion(turn2).setPosition(p.negate().add(wrist));
      }
      root.copy(limb.root).applyMatrix4(bones[limb.on]);
      elbowOf(root, wrist, limb, pole, elbow);
      const first = limbBone(i);
      along(root, elbow, pole, bones[first]).multiply(rest.upper);
      along(elbow, wrist, pole, bones[first + 1]).multiply(rest.lower);
      bones[first + 2].copy(foot.at).multiply(rest.unfoot);
      // Half of any twist of the foot is taken up along the lower arm, or the wrist would be wrung like a cloth.
      turn2.setFromRotationMatrix(bones[first + 1]).invert().multiply(turn3.setFromRotationMatrix(bones[first + 2]));
      let twist = 2 * Math.atan2(turn2.x * rest.axis.x + turn2.y * rest.axis.y + turn2.z * rest.axis.z, turn2.w);
      if (twist > PI) twist -= 2 * PI;
      if (twist < -PI) twist += 2 * PI;
      bones[first + 1].multiply(about(rest.elbow, turn3.setFromAxisAngle(rest.axis, twist / 2), m));
    });
  }
  step(0, v3(0, -0.5, 8));

  return {
    bones,
    step,
    poke() {
      if (since < 0) asked = true;
    },
    head,
    /** Which feet hold the branch now. */
    hooked: (limb: number) => feet[limb].lift === 0 && !(limb === 0 && since > ANSWER.unhook && since < ANSWER.done - 0.1),
    get replying() {
      return replying;
    },
    get lids() {
      return lids;
    },
    get breath() {
      return breath;
    },
  };
}

/* ---------------------------------------------------------------- its shape */

/** How far a point is from a solid thing: less than 0 inside it. */
type Solid = (x: number, y: number, z: number) => number;
const bar = (a: Vector3, b: Vector3, ra: number, rb: number): Solid => {
  const d = new Vector3().subVectors(b, a);
  const long = d.lengthSq();
  return (x, y, z) => {
    const t = clamp(((x - a.x) * d.x + (y - a.y) * d.y + (z - a.z) * d.z) / long);
    return hypot(x - a.x - d.x * t, y - a.y - d.y * t, z - a.z - d.z * t) - mix(ra, rb, t);
  };
};
const egg = (c: V3, r: V3): Solid => (x, y, z) => {
  const [a, b, d] = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]];
  const k = hypot(a, b, d);
  return (k * (k - 1)) / max(1e-5, hypot(a / r[0], b / r[1], d / r[2]));
};
/** Two solids that run into each other like wax. */
const melt = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};

/** What each bone carries. */
const FLESH: Solid[] = [];
FLESH[CHEST] = (() => {
  const [a, b] = [bar(v3(-0.27, -0.86, 0.08), v3(0.02, -0.92, 0.02), 0.165, 0.2), egg([-0.27, -0.84, 0.08], [0.16, 0.16, 0.19])];
  return (x, y, z) => melt(a(x, y, z), b(x, y, z), 0.06);
})();
FLESH[HIPS] = (() => {
  const [a, b] = [bar(v3(0.02, -0.92, 0.02), v3(0.32, -0.79, -0.07), 0.2, 0.17), bar(v3(0.4, -0.78, -0.1), v3(0.515, -0.77, -0.14), 0.075, 0.048)];
  return (x, y, z) => melt(a(x, y, z), b(x, y, z), 0.07);
})();
FLESH[NECK] = bar(NECK_AT, HEAD_AT.clone().lerp(NECK_AT, 0.12), 0.115, 0.085);
LIMBS.forEach((limb, i) => {
  const { elbow, wrist, foot } = REST[i];
  const palm = v3(0, -0.005, branchThick(limb.x) + 0.036).applyMatrix4(foot);
  FLESH[limbBone(i)] = bar(limb.root, elbow, limb.thick[0], limb.thick[1]);
  FLESH[limbBone(i) + 1] = bar(elbow, wrist, limb.thick[1], limb.thick[2]);
  FLESH[limbBone(i) + 2] = bar(wrist, palm, limb.thick[2], 0.052);
});
/** The whole body but for the head, in one skin: the joins at the shoulders and hips are melted together. */
const body: Solid = (x, y, z) => {
  let trunk = melt(FLESH[CHEST](x, y, z), FLESH[HIPS](x, y, z), 0.05);
  trunk = melt(trunk, FLESH[NECK](x, y, z), 0.08);
  for (let i = 0; i < 4; i++) {
    const b = limbBone(i);
    const limb = melt(melt(FLESH[b](x, y, z), FLESH[b + 1](x, y, z), 0.035), FLESH[b + 2](x, y, z), 0.03);
    trunk = melt(trunk, limb, 0.1);
  }
  return trunk;
};

/** The head in its own coordinates: it faces +z, and y is up. */
const EYE_AT: V3 = [0.041, 0.011, 0.0945];
const skull: Solid = (() => {
  const cranium = egg([0, 0.012, -0.012], [0.108, 0.1, 0.106]);
  const cheeks = [egg([0.044, -0.03, 0.03], [0.062, 0.056, 0.062]), egg([-0.044, -0.03, 0.03], [0.062, 0.056, 0.062])];
  const muzzle = egg([0, -0.034, 0.08], [0.046, 0.036, 0.05]);
  const nose = egg([0, -0.018, 0.122], [0.021, 0.0135, 0.014]);
  const chin = egg([0, -0.066, 0.07], [0.036, 0.022, 0.04]);
  return (x, y, z) => {
    let d = melt(melt(cranium(x, y, z), cheeks[0](x, y, z), 0.03), cheeks[1](x, y, z), 0.03);
    d = melt(d, chin(x, y, z), 0.02);
    d = melt(d, muzzle(x, y, z), 0.026);
    return melt(d, nose(x, y, z), 0.007);
  };
})();
/** A little larger than life, so that its face can be read from across the clearing. */
const HEAD_SIZE = 1.13;
const unhead = new Matrix4().compose(HEAD_AT, REST_GAZE, v3(HEAD_SIZE, HEAD_SIZE, HEAD_SIZE)).invert();

function slope(f: Solid, p: Vector3, into: Vector3, e = 0.004) {
  return into.set(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize();
}

/** Stretches a skin round a solid. It has one point in each cell that the surface passes through, and every point is then moved onto the surface. */
function skinOf(f: Solid, from: V3, to: V3, cell: number) {
  const size = from.map((a, i) => Math.ceil((to[i] - a) / cell) + 1);
  const [nx, ny, nz] = size;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const value = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) value[at(i, j, k)] = f(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell);
  const points: Vector3[] = [];
  const which = new Int32Array(value.length).fill(-1);
  const steps = [1, nx, nx * ny];
  const n = new Vector3();
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const sum = new Vector3();
        let count = 0;
        for (let c = 0; c < 8; c++)
          for (let axis = 0; axis < 3; axis++) {
            if (c & (1 << axis)) continue;
            const a = at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1));
            const [u, v] = [value[a], value[a + steps[axis]]];
            if (u < 0 === v < 0) continue;
            const q = v3(c & 1, (c >> 1) & 1, (c >> 2) & 1);
            q.setComponent(axis, u / (u - v));
            sum.add(q);
            count++;
          }
        if (!count) continue;
        const p = sum.divideScalar(count).add(v3(i, j, k)).multiplyScalar(cell).add(v3(...from));
        for (let t = 0; t < 3; t++) p.addScaledVector(slope(f, p, n), -clamp(f(p.x, p.y, p.z), -cell / 2, cell / 2));
        which[at(i, j, k)] = points.push(p) - 1;
      }
  const faces: number[] = [];
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++)
        for (let axis = 0; axis < 3; axis++) {
          const a = at(i, j, k);
          if (value[a] < 0 === value[a + steps[axis]] < 0) continue;
          const [s, t] = [steps[(axis + 1) % 3], steps[(axis + 2) % 3]];
          const ring = [which[a], which[a - s], which[a - s - t], which[a - t]];
          if (value[a] >= 0) ring.reverse();
          faces.push(ring[0], ring[1], ring[2], ring[0], ring[2], ring[3]);
        }
  return { points, faces };
}

/* ---------------------------------------------------------------- its skin and its fur */

/** What a corner belongs to. It picks the way it's painted. */
const SKIN = 0;
const LOCK = 1;
const FACE = 2;
const EYE = 3;
const CLAW = 4;
/** The short hair of its face, which is painted like the face under it. */
const DOWN = 5;

/** Slow changes of colour across the fur, -1 to 1. */
const blotch = (p: Vector3, f: number) => (sin(p.x * f + 1.3 * sin(p.y * f * 0.7)) + sin(p.y * f * 1.1 + 2 + 1.1 * sin(p.z * f)) + sin(p.z * f * 0.9 + p.x * f * 0.6 + 4)) / 3;

const PALETTE = { fur: '#93897a', dark: '#6c6154', pale: '#d2c8b2', moss: '#7c8760', throat: '#67523f', belly: '#a99c86', hood: '#857461' } as const;

function furColour(p: Vector3, n: Vector3, into: Color) {
  const other = new Color();
  into.set(PALETTE.fur);
  into.lerp(other.set(PALETTE.dark), 0.3 * smooth(0, 0.7, blotch(p, 11)));
  const onTrunk = clamp(1 - max(0, min(FLESH[CHEST](p.x, p.y, p.z), FLESH[HIPS](p.x, p.y, p.z))) / 0.05);
  // Its back hangs down, and that's where the algae grow.
  const back = smooth(0.1, -0.75, n.y) * onTrunk;
  into.lerp(other.set(PALETTE.belly), 0.7 * smooth(0.2, 0.9, n.y) * onTrunk);
  into.lerp(other.set(PALETTE.pale), 0.5 * back * smooth(0.1, 0.6, blotch(p, 17)));
  into.lerp(other.set(PALETTE.moss), 0.5 * back * (0.7 + 0.3 * blotch(p, 8)));
  // Pale patches at the shoulders, and limbs that darken towards the feet.
  LIMBS.forEach((limb, i) => {
    const d = p.distanceTo(limb.root);
    const own = clamp(1 - max(0, min(FLESH[limbBone(i)](p.x, p.y, p.z), FLESH[limbBone(i) + 1](p.x, p.y, p.z))) / 0.03);
    if (i < 2) into.lerp(other.set(PALETTE.pale), 0.72 * smooth(0.24, 0.1, d + 0.03 * blotch(p, 25)));
    into.lerp(other.set(PALETTE.pale), 0.3 * own * smooth(0.1, 0.8, blotch(p, 21)));
    into.lerp(other.set(PALETTE.dark), 0.55 * own * smooth(0.25, 0.75, d / (limb.upper + limb.lower)));
  });
  const neck = clamp(1 - max(0, FLESH[NECK](p.x, p.y, p.z)) / 0.03) * smooth(-0.34, -0.46, p.x);
  into.lerp(other.set(PALETTE.throat), 0.55 * neck);
  return into;
}

/** Which bones a point of the skin follows, and how much of each. */
function holdsOf(p: Vector3) {
  const all = FLESH.map((f, bone) => ({ bone, d: bone === HEAD || !f ? 9 : max(0, f(p.x, p.y, p.z)) }));
  all.sort((a, b) => a.d - b.d);
  const near = all.slice(0, 4).map(({ bone, d }) => ({ bone, share: exp(-(d - all[0].d) / (bone < 2 ? 0.024 : 0.017)) }));
  const sum = near.reduce((s, h) => s + h.share, 0);
  return near.map((h) => ({ bone: h.bone, share: h.share / sum }));
}
type Holds = ReturnType<typeof holdsOf>;

function createHide(random: Random) {
  const mould = createMould();
  const bone: number[] = [];
  const hold: number[] = [];
  const flow: number[] = [];
  const list = (v: Vector3): V3 => [v.x, v.y, v.z];

  /** `own` is (how far along, how far across, luck, how open). `run` is the way the hair runs, or the place on the face. */
  const corner = (p: Vector3, n: Vector3, paint: Color, own: readonly [number, number, number, number], holds: Holds, run: Vector3, kind: number) => {
    for (let i = 0; i < 4; i++) {
      bone.push(holds[i]?.bone ?? 0);
      hold.push(holds[i]?.share ?? 0);
    }
    flow.push(run.x, run.y, run.z, kind);
    return mould.corner(list(p), list(n), paint, own);
  };

  /** A lock of hair: thin at the root, widest before the middle, and pointed. The shader turns its width towards the eye. */
  const lock = (root: Vector3, mid: Vector3, tip: Vector3, n: Vector3, wide: number, paint: Color, open: number, holds: Holds) => {
    const luck = random();
    const first = v3(0, 0, 0).subVectors(mid, root).normalize();
    const second = v3(0, 0, 0).subVectors(tip, mid).normalize();
    const bend = first.clone().add(second).normalize();
    const a = corner(root, n, paint, [0, 0, luck, open * 0.75], holds, first, LOCK);
    const b = corner(mid, n, paint, [0.45, -wide, luck, open], holds, bend, LOCK);
    const c = corner(mid, n, paint, [0.45, wide, luck, open], holds, bend, LOCK);
    const d = corner(tip, n, paint, [1, 0, luck, min(1, open * 1.1)], holds, second, LOCK);
    mould.face(a, b, c);
    mould.face(b, d, c);
  };
  /** Two straight, thinner locks that part from one root, for the short hair of the limbs and the head. */
  const fork = (root: Vector3, mid: Vector3, tip: Vector3, n: Vector3, wide: number, paint: Color, open: number, holds: Holds) => {
    const way = v3(0, 0, 0).subVectors(tip, root);
    const over = v3(0, 0, 0).crossVectors(way, n).multiplyScalar(0.12 + 0.16 * random());
    for (const s of [-1, 1]) {
      const end = (s > 0 ? tip : mid.clone().lerp(tip, random.between(0.3, 0.9))).clone().addScaledVector(over, s);
      const from = root.clone().addScaledVector(over, s * 0.3);
      const run = v3(0, 0, 0).subVectors(end, from).normalize();
      const luck = random();
      const a = corner(from, n, paint, [0, -wide, luck, open * 0.75], holds, run, LOCK);
      const b = corner(from, n, paint, [0, wide, luck, open * 0.75], holds, run, LOCK);
      mould.face(a, b, corner(end, n, paint, [1, 0, luck, min(1, open * 1.1)], holds, run, LOCK));
    }
  };

  /** One hair through four points. */
  const hair = (points: readonly [Vector3, Vector3, Vector3, Vector3], n: Vector3, wide: number, paint: Color, open: number, holds: Holds) => {
    const luck = random();
    const run = new Vector3();
    let before = -1;
    for (let i = 0; i < 3; i++) {
      run.subVectors(points[i + 1], points[max(0, i - 1)]).normalize();
      const own = [i / 3, wide * [0.75, 1, 0.7][i], luck, min(1, open * [0.7, 1, 1.1][i])] as const;
      const a = corner(points[i], n, paint, [own[0], -own[1], own[2], own[3]], holds, run, LOCK);
      const b = corner(points[i], n, paint, own, holds, run, LOCK);
      if (i) mould.face(before, before + 1, b, a);
      before = a;
    }
    mould.face(before, before + 1, corner(points[3], n, paint, [1, 0, luck, min(1, open * 1.1)], holds, run, LOCK));
  };

  return {
    corner,
    lock,
    fork,
    hair,
    face: mould.face,
    /** `small` keeps its numbers short, which a coat of many thousand hairs needs. */
    build(small = false) {
      const geometry = mould.build();
      geometry.setAttribute('bone', new BufferAttribute(new Float32Array(bone), 4));
      geometry.setAttribute('hold', new BufferAttribute(new Float32Array(hold), 4));
      geometry.setAttribute('flow', new BufferAttribute(new Float32Array(flow), 4));
      geometry.boundingSphere = new Sphere(v3(0, -0.6, 0), 1.25);
      if (small) slim(geometry, { normal: 'signed', color: 'unit', a: 'half', bone: 'whole', hold: 'shares', flow: 'half' });
      return geometry;
    },
  };
}

/** Spreads places evenly over a skin. */
function scatter(points: readonly Vector3[], faces: readonly number[], count: number, random: Random, wanted: (p: Vector3) => boolean) {
  const sums: number[] = [];
  let area = 0;
  const [u, v] = [new Vector3(), new Vector3()];
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [points[faces[f]], points[faces[f + 1]], points[faces[f + 2]]];
    sums.push((area += u.subVectors(b, a).cross(v.subVectors(c, a)).length() / 2));
  }
  const apart = (area / count) * 0.62;
  const near = createNear(sqrt(apart));
  const out: Vector3[] = [];
  for (let tries = 0; tries < count * 14 && out.length < count; tries++) {
    const r = random() * area;
    let [lo, hi] = [0, sums.length - 1];
    while (lo < hi) {
      const half = (lo + hi) >> 1;
      if (sums[half] < r) lo = half + 1;
      else hi = half;
    }
    const k = sqrt(random());
    const w = random();
    const p = new Vector3()
      .addScaledVector(points[faces[lo * 3]], 1 - k)
      .addScaledVector(points[faces[lo * 3 + 1]], k * (1 - w))
      .addScaledVector(points[faces[lo * 3 + 2]], k * w);
    if (!wanted(p) || near.each(p.x, p.y, p.z, (o) => out[o].distanceToSquared(p) <= apart)) continue;
    near.add(p.x, p.y, p.z, out.push(p) - 1);
  }
  return out;
}

export function sculptSloth(seed: number, quality: Quality = 'plain') {
  const rich = quality === 'rich';
  const random = createRandom(seed + 101);
  const hide = createHide(random);
  const n = new Vector3();
  const colour = new Color();
  const jitter = (size: number) => v3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(size * 2);

  /** How open to the light a place is: dark where the limbs meet the body, and under the chin. */
  const inHead = new Vector3();
  const everything: Solid = (x, y, z) => min(body(x, y, z), HEAD_SIZE * skull(...(inHead.set(x, y, z).applyMatrix4(unhead).toArray() as [number, number, number])), hypot(y - branchY(x), z - branchZ(x)) - branchThick(x));
  const openness = (p: Vector3, normal: Vector3) => {
    let sum = 0;
    for (const far of [0.05, 0.12]) sum += clamp(everything(p.x + normal.x * far, p.y + normal.y * far, p.z + normal.z * far) / far);
    return mix(0.3, 1, smooth(0.1, 0.95, sum / 2));
  };
  /** Hair hangs the way rain runs off it: down the limbs, and from the parting on its belly round to its back. */
  const runOf = (p: Vector3, normal: Vector3, into: Vector3) => {
    const trunk = clamp(1 - max(0, min(FLESH[CHEST](p.x, p.y, p.z), FLESH[HIPS](p.x, p.y, p.z))) / 0.04);
    into.set(0.3 * trunk, -1, -0.1 * trunk);
    return into.addScaledVector(normal, -into.dot(normal)).normalize();
  };

  // One skin for the body and the limbs.
  const skin = skinOf(body, [-0.95, -1.25, -0.5], [0.75, 0.25, 0.55], rich ? 0.026 : 0.056);
  const run = new Vector3();
  const corners = skin.points.map((p) => {
    slope(body, p, n);
    furColour(p, n, colour);
    return hide.corner(p, n, colour, [0, 0, 0, openness(p, n)], holdsOf(p), runOf(p, n, run), SKIN);
  });
  for (let f = 0; f < skin.faces.length; f += 3) hide.face(corners[skin.faces[f]], corners[skin.faces[f + 1]], corners[skin.faces[f + 2]]);

  // Its coat: locks that lie close on the limbs, and longer, looser ones on the body.
  const trunkOf = (p: Vector3) => clamp(1 - max(0, min(FLESH[CHEST](p.x, p.y, p.z), FLESH[HIPS](p.x, p.y, p.z), FLESH[NECK](p.x, p.y, p.z))) / 0.05);
  const grip = LIMBS.map((limb, i) => v3(0, 0, 0).setFromMatrixPosition(REST[i].foot));
  const q = new Vector3();
  const clear = (q: Vector3) => q.distanceTo(HEAD_AT) > 0.1;
  /** Hair from p: through where it bends, and to where it ends. `loose` is how much one differs from the next. */
  const grow = (p: Vector3, loose: number) => {
    slope(body, p, n);
    runOf(p, n, run);
    let parting = 0;
    if (rich)
      // On the back of the hand it grows on towards the claws.
      LIMBS.forEach((limb, i) => {
        q.copy(p).applyMatrix4(REST[i].unfoot);
        const k = smooth(-0.035, 0.015, q.y) * smooth(0.16, 0.1, abs(q.x)) * smooth(0.25, 0.2, q.length());
        parting = max(parting, 4 * k * (1 - k));
        if (k) run.lerp(q.set(0, 1, -0.35).transformDirection(REST[i].foot), k).addScaledVector(n, -run.dot(n)).normalize();
      });
    const trunk = trunkOf(p);
    const foot = smooth(0.26, 0.12, min(...grip.map((g) => g.distanceTo(p))));
    const tail = smooth(0.44, 0.52, p.x) * trunk;
    const nape = 1 - 0.35 * smooth(-0.34, -0.44, p.x) * smooth(-0.3, 0.3, n.y);
    const long = nape * mix(mix(0.13, 0.17, trunk), 0.07, max(foot, tail)) * random.between(0.75, 1.25);
    const hang = smooth(-0.35, -0.95, n.y);
    const way = run.clone().multiplyScalar(1 - 0.6 * hang).addScaledVector(n, mix(0.13, 0.2, trunk) + 0.35 * hang + 0.45 * parting + 0.15 * random()).add(jitter(0.15 * loose)).normalize();
    const mid = p.clone().addScaledVector(way, long * 0.5);
    way.multiplyScalar(0.9).addScaledVector(run, 0.5).addScaledVector(n, -0.14 * (1 - hang)).add(v3(0, -0.5 * smooth(0.3, -0.5, n.y), 0)).normalize();
    const tip = mid.clone().addScaledVector(way, long * 0.5);
    return { mid, tip, trunk, foot, long };
  };
  /** Hair lies round the branch, never in it. */
  const offBark = (q: Vector3) => {
    const far = fromBark(q);
    if (far > 0.006 || q.x < ENDS[0]) return q;
    const [dy, dz] = [q.y - branchY(q.x), q.z - branchZ(q.x)];
    const k = (branchThick(q.x) + 0.006) / max(1e-4, hypot(dy, dz));
    return q.set(q.x, branchY(q.x) + dy * k, branchZ(q.x) + dz * k);
  };
  if (rich) {
    // Long coarse hair that hangs together in strands: every hair leans towards the tip of the strand it belongs to.
    const strands = scatter(skin.points, skin.faces, 1900, random, clear).map((root) => ({ root, ...grow(root, 1), tone: random.between(0.8, 1.18), pale: random() }));
    const near = createNear(0.06);
    strands.forEach(({ root }, i) => near.add(root.x, root.y, root.z, i));
    const [from, bend, past] = [new Vector3(), new Vector3(), new Vector3()];
    for (const p of scatter(skin.points, skin.faces, 27000, random, clear)) {
      const own = grow(p, 1.25);
      let best = -1;
      let least = 9;
      near.each(p.x, p.y, p.z, (i) => {
        const d = strands[i].root.distanceToSquared(p);
        if (d < least) [best, least] = [i, d];
      });
      furColour(p, n, colour).multiplyScalar(random.between(0.84, 1.16));
      if (best >= 0) {
        const s = strands[best];
        own.mid.lerp(s.mid, 0.3);
        own.tip.lerp(s.tip, 0.62);
        colour.multiplyScalar(s.tone);
        // Here and there a strand has been bleached by the sun.
        if (s.pale > 0.8) colour.lerp(new Color(PALETTE.pale), 0.35);
      }
      from.copy(p).addScaledVector(n, -0.004);
      // Two places on the curve that goes from the root through the bend to the tip.
      bend.copy(from).lerp(own.mid, 0.66).lerp(own.tip, 0.1);
      past.copy(own.mid).lerp(own.tip, 0.4).lerp(from, 0.06);
      hide.hair([from.clone(), offBark(bend).clone(), offBark(past).clone(), offBark(own.tip).clone()], n.clone().add(jitter(0.2)).normalize(), mix(0.0023, 0.0017, own.foot) * random.between(0.75, 1.25), colour, openness(p, n), holdsOf(p));
    }
  } else for (const p of scatter(skin.points, skin.faces, 1800, random, (q) => clear(q) && (random() < 0.7 || trunkOf(q) < 0.5))) {
    const { mid, tip, trunk, foot } = grow(p, 1);
    furColour(p, n, colour).multiplyScalar(random.between(0.86, 1.14));
    const wide = mix(mix(0.0085, 0.012, trunk), 0.006, foot) * random.between(0.75, 1.2);
    (random() < 0.72 ? hide.lock : hide.fork)(p.clone().addScaledVector(n, -0.008), mid, tip, n.clone().add(jitter(0.22)).normalize(), wide, colour, openness(p, n), holdsOf(p));
  }

  // The head: closer corners where the face is.
  const onHead: Holds = [{ bone: HEAD, share: 1 }];
  const inFace = unhead.clone().invert();
  const turned = (v: Vector3) => v.clone().transformDirection(inFace);
  const ball = new IcosahedronGeometry(1, rich ? 13 : 5).getAttribute('position');
  const seen = new Map<string, number>();
  const headPoints: Vector3[] = [];
  const headFaces: number[] = [];
  for (let i = 0; i < ball.count; i++) {
    const d = new Vector3().fromBufferAttribute(ball, i);
    const key = d.toArray().map((v) => v.toFixed(4)).join();
    let id = seen.get(key);
    if (id === undefined) {
      d.add(v3(0, -0.12, 0.58)).normalize();
      let [lo, hi] = [0.02, 0.3];
      for (let t = 0; t < 22; t++) {
        const half = (lo + hi) / 2;
        if (skull(d.x * half, d.y * half, d.z * half) < 0) lo = half;
        else hi = half;
      }
      id = headPoints.push(d.multiplyScalar(lo)) - 1;
      seen.set(key, id);
    }
    headFaces.push(id);
  }
  const hood = (p: Vector3) => colour.set(PALETTE.hood).lerp(new Color(PALETTE.throat), 0.75 * smooth(-0.03, -0.09, p.y)).lerp(new Color(PALETTE.pale), 0.25 * smooth(0, 0.7, blotch(p, 60)));
  const headCorners = headPoints.map((p) => {
    slope(skull, p, n, 0.0015);
    const world = p.clone().applyMatrix4(inFace);
    const open = mix(1, openness(world, turned(n)), smooth(0.06, -0.04, p.z));
    return hide.corner(world, turned(n), hood(p), [0, 0, 0, open], onHead, p, FACE);
  });
  for (let f = 0; f < headFaces.length; f += 3) hide.face(headCorners[headFaces[f]], headCorners[headFaces[f + 1]], headCorners[headFaces[f + 2]]);

  if (rich)
    // Short hair all over the face, which grows outwards from the nose. None on the nose, and none over the eyes.
    for (const p of scatter(headPoints, headFaces, 9000, random, (q) => q.z > -0.01 && hypot(q.x / 0.0225, (q.y + 0.0165) / 0.0145) > 1.02 + (q.z < 0.1 ? 1 : 0) * -9 && hypot((abs(q.x) - EYE_AT[0]) / 0.0145, (q.y - EYE_AT[1]) / 0.0125) > 1)) {
      slope(skull, p, n, 0.0015);
      const way = v3(p.x, p.y + 0.02, -0.02 - max(0, 0.11 - p.z) * 0.4);
      way.addScaledVector(n, -way.dot(n)).normalize().addScaledVector(n, 0.3 + 0.25 * random()).add(jitter(0.16)).normalize();
      const long = mix(0.0055, 0.014, smooth(0.1, 0.03, p.z)) * random.between(0.7, 1.3);
      const over = v3(0, 0, 0).crossVectors(way, n).normalize().multiplyScalar(random.between(0.0007, 0.0012));
      const tip = p.clone().addScaledVector(way, long);
      hood(p).multiplyScalar(random.between(0.88, 1.12));
      const luck = random();
      const corner = (q: Vector3, t: number) => hide.corner(q.applyMatrix4(inFace), turned(n), colour, [t, 0, luck, 1], onHead, p, DOWN);
      const [a, b] = [corner(p.clone().sub(over), 0), corner(p.clone().add(over), 0)];
      hide.face(a, b, corner(tip, 1));
    }

  // The hood of longer hair that starts behind its face and falls back from the forehead.
  for (const p of scatter(headPoints, headFaces, rich ? 5200 : 440, random, (q) => hypot(q.x / 0.088, (q.y + 0.004) / 0.08) > 0.98 || q.z < 0.02)) {
    slope(skull, p, n);
    const way = v3(p.x * 1.1, p.y * 0.7 - 0.05, -0.16);
    way.addScaledVector(n, -way.dot(n)).normalize();
    const long = random.between(0.06, 0.1) * (p.z > 0.03 ? 0.8 : 1.1);
    const lean = way.clone().addScaledVector(n, 0.13 + 0.14 * random()).add(jitter(0.14)).normalize();
    const mid = p.clone().addScaledVector(lean, long * 0.5);
    const tip = mid.clone().addScaledVector(lean.addScaledVector(n, -0.2).add(v3(0, -0.35, 0)).normalize(), long * 0.5);
    hood(p).multiplyScalar(random.between(0.85, 1.15));
    const open = openness(p.clone().applyMatrix4(inFace), turned(n));
    if (rich) {
      const root = p.clone().addScaledVector(n, -0.002);
      const [one, two] = [root.clone().lerp(mid, 0.66), mid.clone().lerp(tip, 0.36)];
      hide.hair([root.applyMatrix4(inFace), one.applyMatrix4(inFace), two.applyMatrix4(inFace), tip.applyMatrix4(inFace)], turned(n.clone().add(jitter(0.25))), random.between(0.0011, 0.0019), colour, open, onHead);
    } else hide.lock(p.clone().addScaledVector(n, -0.004).applyMatrix4(inFace), mid.applyMatrix4(inFace), tip.applyMatrix4(inFace), turned(n.clone().add(jitter(0.2))), random.between(0.0042, 0.0062), colour, open, onHead);
  }

  // Eyes.
  for (const side of [-1, 1]) {
    const [rows, sides] = rich ? [16, 24] : [6, 9];
    const first: number[] = [];
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= sides; j++) {
        const [a, b] = [(i / rows) * PI, (j / sides) * PI * 2];
        const d = v3(sin(a) * cos(b), cos(a), sin(a) * sin(b));
        const p = d.clone().multiplyScalar(0.0125).add(v3(EYE_AT[0] * side, EYE_AT[1], EYE_AT[2]));
        first.push(hide.corner(p.applyMatrix4(inFace), turned(d), colour.set('#1b120d'), [0, 0, 0, 1], onHead, d, EYE));
      }
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < sides; j++) {
        const a = i * (sides + 1) + j;
        if (i) hide.face(first[a], first[a + 1], first[a + sides + 2]);
        if (i < rows - 1) hide.face(first[a], first[a + sides + 2], first[a + sides + 1]);
      }
  }

  // Three long claws on every foot, hooked over the top of the branch.
  LIMBS.forEach((limb, i) => {
    const holds: Holds = [{ bone: limbBone(i) + 2, share: 1 }];
    const out = new Vector3();
    const side = v3(1, 0, 0);
    for (const j of [-1, 0, 1]) {
      const rings: number[][] = [];
      const [rows, sides] = rich ? [14, 10] : [5, 4];
      for (let r = 0; r <= rows; r++) {
        const t = r / rows;
        const a = mix(-0.22, 1.9 - 0.12 * abs(j), t);
        const far = branchThick(limb.x) + mix(0.026, 0.002, t ** 1.4) + 0.005 * sin(PI * t ** 0.9);
        out.set(0, sin(a), cos(a));
        const middle = out.clone().multiplyScalar(far).add(v3(j * 0.032 * (1 + 0.3 * t), 0, 0));
        const thick = 0.0155 * (1 - t) ** 0.55 + 0.0012;
        rings.push(
          Array.from({ length: sides }, (_, s) => {
            const b = (s / sides) * PI * 2;
            const d = side.clone().multiplyScalar(cos(b) * 0.8).addScaledVector(out, sin(b));
            const p = middle.clone().addScaledVector(d, thick).applyMatrix4(REST[i].foot);
            return hide.corner(p, d.clone().transformDirection(REST[i].foot), colour.set('#cbb88f'), [t, sin(b), 0, 1], holds, side, CLAW);
          }),
        );
      }
      for (let r = 0; r < rows; r++) for (let s = 0; s < sides; s++) hide.face(rings[r][s], rings[r][(s + 1) % sides], rings[r + 1][(s + 1) % sides], rings[r + 1][s]);
    }
  });
  return hide.build(rich);
}

/** Turns hex colours into GLSL. */
const rgb = (hex: string) => {
  const c = new Color(hex);
  return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(4)).join(', ')})`;
};

const hidePaint = (air: Air, uniforms: Record<string, { value: unknown }>) =>
  createPaint(air, {
    uniforms,
    declare: /* glsl */ `
${air.quality === 'rich' ? '#define RICH' : ''}
uniform float uLids;
varying vec4 vA, vFlow;`,
    attributes: /* glsl */ `
attribute vec4 a, bone, hold, flow;
uniform mat4 uBones[${BONES}];
uniform float uBreath;
uniform vec3 uLook;`,
    bend: /* glsl */ `
  mat4 rig = uBones[int(bone.x)] * hold.x + uBones[int(bone.y)] * hold.y + uBones[int(bone.z)] * hold.z + uBones[int(bone.w)] * hold.w;
  // The ribs rise and fall.
  p += n * uBreath * dot(hold, vec4(lessThan(bone, vec4(1.5))));
  p = (rig * vec4(p, 1.0)).xyz;
  n = mat3(rig) * n;
  vA = a;
  vFlow = flow;
  if (flow.w > 0.5 && flow.w < 1.5) {
    // A lock of hair shows its width to the eye, and its tip stirs in the wind.
    p += wind((modelMatrix * vec4(p, 1.0)).xyz, a.x, a.z) * 0.035;
    vec3 over = cross(mat3(rig) * flow.xyz, normalize(uLook - p) + n * 0.15);
    float wide = a.y;
    #ifdef RICH
      // From far away a hair would be thinner than a pixel, and glitter. So it's never much thinner than that.
      float pixel = distance(uLook, p) / (projectionMatrix[1][1] * uScreen.y * 0.5);
      wide = sign(wide) * max(abs(wide), pixel * 0.42);
    #endif
    p += over / max(length(over), 0.2) * wide;
  }`,
    paint: /* glsl */ `
  n = normalize(vNormalW);
  shade = vA.w;
  vec3 eyeward = normalize(uEye - vWorld);
  float edge = 1.0 - abs(dot(n, eyeward));
  float kind = vFlow.w;
  if (kind < 0.5) {
    // Under the locks: strands that run the way the hair lies.
    float s = 0.0;
    for (int i = 0; i < 7; i++) s += noise3((vLocal + vFlow.xyz * (float(i) - 3.0) * 0.0125) * 78.0);
    base *= mix(0.5, 0.95, smoothstep(0.33, 0.66, s / 7.0));
    #ifdef RICH
      // Deep between the hairs it's dark.
      base *= 0.6;
    #endif
  } else if (kind < 1.5) {
    #ifdef RICH
      base *= mix(0.38, 1.14, smoothstep(0.0, 0.7, vA.x)) * (0.86 + 0.28 * fract(vA.z * 13.0));
    #else
      float strands = noise(vec2(vA.y * 420.0 + vA.z * 91.0, vA.x * 2.0 + vA.z * 37.0));
      base *= mix(0.6, 1.12, smoothstep(0.0, 0.75, vA.x)) * (0.78 + 0.44 * strands);
    #endif
    base = mix(base, base * vec3(1.06, 1.0, 0.89), fract(vA.z * 7.0));
    // Sun in the outermost hair.
    leafy = 0.8 * vA.x * smoothstep(0.35, 0.9, edge) * smoothstep(-0.7, 0.3, n.y);
    through = mix(base, vec3(dot(base, vec3(0.33))), 0.35) * 1.5 + vec3(0.09, 0.075, 0.04);
    shade *= 0.78 + 0.22 * smoothstep(-0.95, -0.1, n.y);
  } else if (kind < 2.5 || kind > 4.5) {
    vec3 h = vFlow.xyz;
    vec2 q = vec2(abs(h.x), h.y);
    float front = smoothstep(-0.005, 0.045, h.z);
    vec2 from = h.xy - vec2(0.0, -0.02);
    // Short hair that grows outwards from the nose.
    float grain = noise(vec2(atan(from.y, from.x) * 17.0, length(from) * 45.0)) * 0.7 + noise(vec2(atan(from.y, from.x) * 41.0, length(from) * 60.0)) * 0.3;
    float rim = length(vec2(h.x / 0.094, (h.y + 0.006) / 0.081)) + (grain - 0.5) * 0.16;
    float pale = (1.0 - smoothstep(0.86, 1.06, rim)) * front;
    base = mix(base * (0.72 + 0.5 * grain), mix(${rgb('#dccb9f')}, ${rgb('#efe3c2')}, smoothstep(0.012, 0.045, h.y) * 0.8) * (0.86 + 0.24 * grain), pale);
    // Browner round the mouth and under the chin.
    float snout = 1.0 - smoothstep(0.55, 1.15, length(vec2(h.x / 0.04, (h.y + 0.032) / 0.032)));
    base = mix(base, ${rgb('#ad9168')}, snout * 0.8 * front);
    base = mix(base, ${rgb('#6f5239')}, smoothstep(-0.062, -0.084, h.y) * 0.75);
    // The dark stripe that runs from each eye down to the cheek.
    vec2 a = vec2(0.032, 0.014), b = vec2(0.1, -0.024);
    float k = clamp(dot(q - a, b - a) / dot(b - a, b - a), 0.0, 1.0);
    float stripe = length(q - mix(a, b, k) - vec2(0.0, 0.008 * sin(k * 3.14))) - mix(0.0125, 0.0165, k);
    base = mix(base, ${rgb('#3f2d20')}, (1.0 - smoothstep(-0.005, 0.005, stripe + (grain - 0.5) * 0.007)) * smoothstep(-0.03, 0.01, h.z));
    // The mouth curls up at its ends, which makes it smile whatever it feels.
    float lips = -0.0505 + 1.3 * q.x * q.x + 0.0075 * smoothstep(0.022, 0.046, q.x);
    float mouth = (1.0 - smoothstep(0.0006, 0.0032, abs(h.y - lips) + (grain - 0.5) * 0.0012)) * (1.0 - 0.85 * smoothstep(0.02, 0.05, q.x)) * (1.0 - smoothstep(0.046, 0.052, q.x));
    mouth = max(mouth, 0.55 * (1.0 - smoothstep(0.0004, 0.002, q.x)) * step(lips, h.y) * step(h.y, -0.026));
    base = mix(base, ${rgb('#4a3424')}, mouth * 0.85 * step(0.0, h.z));
    // A bare black nose.
    float nose = length(vec2(h.x / 0.0215, (h.y + 0.0165) / 0.0135));
    float bare = (1.0 - smoothstep(0.88, 1.04, nose)) * step(0.1, h.z);
    vec3 skin = mix(${rgb('#2b211d')}, ${rgb('#5b4a42')}, smoothstep(-0.018, -0.006, h.y) * 0.7);
    float nostril = 1.0 - smoothstep(0.0026, 0.0046, length((q - vec2(0.0088, -0.0195)) * vec2(0.8, 1.25)));
    base = mix(base, mix(skin, vec3(0.06, 0.04, 0.035), nostril), bare);
    shade = mix(shade, 1.0, pale * 0.5);
    // Each little hair of the face is darker at its root.
    if (kind > 4.5) base *= mix(0.9, 1.07, vA.x) * (0.92 + 0.16 * vA.z);
  } else if (kind < 3.5) {
    vec3 e = vFlow.xyz;
    float lid = smoothstep(-0.05, 0.05, e.y - mix(0.72, -0.62, uLids) + 0.18 * e.x * e.x);
    float fold = smoothstep(0.1, 0.0, abs(e.y - mix(0.72, -0.62, uLids) + 0.18 * e.x * e.x));
    vec3 ball = mix(${rgb('#3a2214')}, ${rgb('#0f0907')}, smoothstep(0.4, 0.8, e.z));
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), eyeward));
    vec3 h = normalize(normalize(eyeward * 0.6 + vec3(0.0, 0.8, 0.0) - side * 0.45) + eyeward);
    ball += vec3(2.0) * smoothstep(0.955, 0.985, dot(n, h));
    base = mix(ball, ${rgb('#50392a')}, lid);
    base = mix(base, ${rgb('#1d130d')}, fold * 0.7);
  } else {
    // Horn: dark where it leaves the fur, and pale at the tip.
    float t = vA.x;
    base = mix(${rgb('#6b5a42')}, ${rgb('#d8c69c')}, smoothstep(0.0, 0.4, t));
    base *= 0.9 + 0.16 * noise(vec2(t * 3.0, vA.y * 5.0));
    base += 0.18 * pow(max(0.0, dot(n, normalize(eyeward + vec3(0.0, 1.0, 0.0)))), 12.0);
  }`,
  });

/* ---------------------------------------------------------------- the branch to look at */

function createBranch(air: Air, random: Random) {
  const rich = air.quality === 'rich';
  const mould = createMould();
  const twigs: { at: Vector3; out: Vector3 }[] = [];
  const at = (x: number): V3 => [x, branchY(x), branchZ(x)];
  const rows = rich ? 70 : 25;
  const rings = Array.from({ length: rows + 1 }, (_, i) => {
    const x = mix(ENDS[1], ENDS[0], i / rows);
    // Swellings where twigs once grew.
    const knot = 0.018 * exp(-(((x - 1.25) / 0.13) ** 2)) + 0.014 * exp(-(((x + 1.3) / 0.1) ** 2));
    return { at: at(x), wide: branchThick(x) * (1 + 0.05 * sin(x * 7)) + knot, high: branchThick(x) * (1 + 0.04 * sin(x * 5 + 2)) + knot };
  });
  mould.loft([{ at: at(ENDS[1] + 0.05), wide: 0.002, high: 0.002 }, ...rings], rich ? 26 : 11);
  // Twigs for leaves to grow on. They wander a little, and rise towards the light.
  const sprout = (x: number, out: V3, long: number, thick: number) => {
    const way = v3(...out).normalize();
    const from = v3(...at(x)).addScaledVector(way, branchThick(x) * 0.5);
    const phase = random() * 6;
    const sag = (t: number) => from.clone().addScaledVector(way, long * t).add(v3(0.07 * sin(phase + t * 5) - 0.07 * sin(phase), 0.34 * t * t - 0.12 * t, 0.07 * cos(phase + t * 4) - 0.07 * cos(phase)).multiplyScalar(long));
    mould.loft([0, 0.16, 0.42, 0.7, 1].map((t) => ({ at: sag(t).toArray() as [number, number, number], wide: thick * [1.7, 1, 0.8, 0.6, 0.25][[0, 0.16, 0.42, 0.7, 1].indexOf(t)] })), 4);
    for (const t of [0.42, 0.7, 1]) twigs.push({ at: sag(t), out: sag(t + 0.05).sub(sag(t - 0.05)).add(v3(0, 0.02 * (t < 1 ? 1 : 0), 0.03 * (t === 0.7 ? 1 : -1) * (t < 1 ? 1 : 0))).normalize() });
  };
  sprout(-2.68, [-1, 0.1, 0.5], 0.5, 0.011);
  sprout(-2.3, [-0.8, 0.4, -0.5], 0.46, 0.012);
  sprout(-1.75, [-0.7, 0.3, 0.7], 0.42, 0.012);
  sprout(-1.3, [-0.55, 0.7, -0.2], 0.44, 0.013);
  sprout(1.25, [-0.4, 0.7, 0.6], 0.4, 0.014);
  sprout(1.9, [0.5, 0.6, -0.6], 0.46, 0.014);
  twigs.push({ at: v3(...at(ENDS[0])), out: v3(-1, 0.15, 0).normalize() });

  // Moss in cushions on the top. a is (how far along, luck, kind, how open): bark is 0, moss 1 and lichen 2.
  for (let i = 0; i < 190; i++) {
    const x = random.between(-1.7, 2.55);
    if (blotch(v3(x, 0, 0.3), 5) < random.between(-0.7, 0.3)) continue;
    const r = branchThick(x);
    const a = (random() + random() - 1) * 1.25;
    const n: V3 = [0, cos(a), sin(a)];
    const root = at(x);
    const long = random.between(0.012, 0.032);
    const wide = random.between(0.014, 0.028);
    const turn = random() * PI;
    const own = (t: number) => [t, random(), 1, 0.55 + 0.45 * t] as [number, number, number, number];
    const p = (t: number, s: number): V3 => [root[0] + s * wide * cos(turn), root[1] + n[1] * (r * 0.97 + long * t), root[2] + n[2] * (r * 0.97 + long * t) + s * wide * sin(turn)];
    mould.face(mould.corner(p(0, -1), n, '#6f7d3a', own(0)), mould.corner(p(0, 1), n, '#6f7d3a', own(0)), mould.corner(p(1, 0.4 * (random() - 0.5)), n, '#a3ab55', own(1)));
  }
  // Old man's beard: pale lichen that hangs in threads.
  for (const [x, count, long] of [[-1.5, 7, 0.42], [-1.1, 4, 0.22], [0.98, 8, 0.46], [1.5, 4, 0.26], [2.1, 6, 0.4]] as const)
    for (let i = 0; i < count; i++) {
      const px = x + random.between(-0.07, 0.07);
      const top = at(px);
      const pz = random.between(-0.05, 0.07);
      const drop = long * random.between(0.5, 1);
      const turn = random.between(-0.6, 0.6);
      const luck = random();
      const line = [0, 0.35, 0.7, 1].map((t, j) => {
        const wide = [0.0035, 0.0055, 0.0045, 0.0006][j];
        const middle = v3(px + 0.025 * sin(luck * 20 + t * 3), top[1] - branchThick(px) * 0.85 - drop * t, top[2] + pz + 0.02 * sin(luck * 50 + t * 5));
        return [-1, 1].map((s) => mould.corner([middle.x + s * wide * cos(turn), middle.y, middle.z + s * wide * sin(turn)], [0, 0.1, 1], '#aeb795', [t * drop * 2, luck, 2, 1]));
      });
      for (let j = 0; j < 3; j++) mould.face(line[j][0], line[j][1], line[j + 1][1], line[j + 1][0]);
    }

  const material = createPaint(air, {
    declare: 'varying vec4 vA;',
    attributes: 'attribute vec4 a;',
    bend: /* glsl */ `
  vA = a;
  if (a.z > 1.5) p += wind((modelMatrix * vec4(p, 1.0)).xyz, a.x, a.y) * 0.16;`,
    paint: /* glsl */ `
  n = normalize(vNormalW);
  shade = vA.w;
  if (vA.z < 0.5) {
    // Bark: long plates with dark cracks between them, pale crusts, and moss where the rain stays.
    vec3 q = vLocal;
    float plates = noise3(q * vec3(5.0, 34.0, 34.0) + 3.0);
    float fine = noise3(q * vec3(16.0, 95.0, 95.0));
    float crack = smoothstep(0.26, 0.52, plates + (fine - 0.5) * 0.3);
    base = mix(${rgb('#4c4136')}, ${rgb('#8d7d68')}, crack) * (0.82 + 0.36 * fine);
    base = mix(base, ${rgb('#7c6f64')}, 0.4 * noise3(q * 3.0));
    float crust = smoothstep(0.58, 0.66, noise3(q * vec3(7.0, 9.0, 9.0) + 9.0) * 0.65 + noise3(q * vec3(26.0, 30.0, 30.0)) * 0.38);
    base = mix(base, ${rgb('#b5b79c')} * (0.85 + 0.25 * fine), crust * 0.55);
    float soft = smoothstep(0.1, 0.75, n.y + (noise3(q * vec3(4.0, 9.0, 9.0)) - 0.5) * 1.5 + 0.1);
    vec3 moss = mix(${rgb('#4f5f2c')}, ${rgb('#98a24b')}, noise3(q * 42.0));
    base = mix(base, moss, soft * 0.92);
    shade = 0.75 + 0.25 * smoothstep(-1.0, 0.2, n.y);
  } else if (vA.z < 1.5) {
    base = mix(${rgb('#4f5f2c')}, mix(${rgb('#8f9c45')}, ${rgb('#b7b65c')}, vA.y), vA.x);
    through = ${rgb('#c5cc58')};
    leafy = 0.7 * vA.x;
  } else {
    base *= 0.8 + 0.4 * vA.y;
    through = ${rgb('#c3cba4')};
    leafy = 0.6;
  }`,
  });
  const mesh = new Mesh(mould.build(), material);
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.boundingSphere!.radius += 0.3;
  return { mesh, twigs };
}

/* ---------------------------------------------------------------- all of it */

export interface Sloth extends Creature {
  /** Places on the branch where leaves can grow, and which way they'd point. */
  twigs: { at: Vector3; out: Vector3 }[];
  /** How far it's into answering a click: it rises from 0 to 1, stays there while it waves, and sinks back to 0. */
  readonly replying: number;
  /** Puts on a finer coat of the same shape. */
  wear(coat: BufferGeometry): void;
}

/** A brown-throated sloth under its branch. The branch runs along x through the origin, and the sloth hangs below it. */
export function createSloth(air: Air, { seed, made = sculptSloth(seed) }: { seed: number; made?: BufferGeometry }): Sloth {
  const rig = createSlothRig(seed);
  const uniforms = { uBones: { value: rig.bones }, uBreath: { value: 0 }, uLids: { value: 0 }, uLook: { value: v3(0, 0, 8) } };
  const group = new Group();
  const hide = new Mesh(made, hidePaint(air, uniforms));
  const branch = createBranch(air, createRandom(seed + 7));
  group.add(hide, branch.mesh);
  const bodies = [
    { x: 0, y: -0.82, z: 0, r: 0.42 },
    { x: HEAD_AT.x, y: HEAD_AT.y, z: HEAD_AT.z, r: 0.17 },
    { x: -0.3, y: -0.35, z: 0.05, r: 0.3 },
  ];
  const [way, lure] = [new Vector3(), new Vector3()];
  const step = ({ dt, eye, scare }: Pick<Frame, 'dt' | 'eye'> & Partial<Frame>) => {
    let pull = 0;
    if (scare) {
      // The place under the pointer that's nearest to its head, and a little in front of it.
      way.set(scare.x, scare.y, scare.z).normalize();
      const along = way.dot(lure.copy(rig.head).sub(eye));
      lure.copy(eye).addScaledVector(way, along);
      pull = scare.w * smooth(1.3, 0.35, lure.distanceTo(rig.head));
      lure.addScaledVector(way, -0.5);
    }
    rig.step(dt, eye, lure, pull);
    uniforms.uBreath.value = 0.005 + 0.005 * rig.breath;
    uniforms.uLids.value = rig.lids;
    uniforms.uLook.value.copy(eye);
    Object.assign(bodies[1], { x: rig.head.x, y: rig.head.y, z: rig.head.z });
  };
  return {
    name: 'Brown-throated sloth',
    latin: 'Bradypus variegatus',
    group,
    bodies,
    twigs: branch.twigs,
    get replying() {
      return rig.replying;
    },
    poke: () => rig.poke(),
    wear(coat) {
      hide.geometry.dispose();
      hide.geometry = coat;
    },
    step,
    dispose() {
      for (const mesh of [hide, branch.mesh]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
