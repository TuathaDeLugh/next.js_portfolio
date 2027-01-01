import { type BufferGeometry, DoubleSide, Euler, Float32BufferAttribute, Group, Matrix4, Mesh, Quaternion, ShaderMaterial, Sphere, Vector3, Vector4 } from 'three';
import { type Air, clamp, COMMON, createMould, createPaint, createRandom, type Frame, LIGHT, mix, type Mould, type Part, smooth } from './kit';
import { layDown, layFeathers } from './plumage';
import type { Quality } from './quality';

// The guide: a male crimson topaz, Topaza pella. He's built lying level with his bill along +z and his back along +y, about three times life size.
// Everything that bends (neck, tail, feet, feathers, wings) bends in the vertex shader, so he's three draw calls.
// On a good graphics card every small feather is a sheet of its own (plumage.ts). Otherwise they're painted on his skin.

/** Where the lead wants him. */
export interface Flying {
  at: Vector3;
  velocity: Vector3;
  /** What he looks at while he hovers. */
  face: Vector3;
  /** 0 in the air, 1 asleep on his twig. */
  rest: number;
}

/** How far below the middle of the group his twig passes, along x, and how thick it's taken to be. */
const PERCH = 0.13;
const TWIG = 0.011;
/** Where in their beat the wings stop when Motion is off. */
const HALF_OPEN = 0.94;
/** He never hops further than this. */
const HOP = 0.25;

const TURN = Math.PI * 2;
const wrap = (a: number) => a - TURN * Math.round(a / TURN);

interface Spring {
  at: number;
  rate: number;
}
const still = (at = 0): Spring => ({ at, rate: 0 });

/** One step of a spring, worked out exactly, so a slow frame can't make it blow up. Damping 1 settles without a bounce. */
function pull(s: Spring, to: number, speed: number, damping: number, dt: number) {
  const off = s.at - to;
  const e = Math.exp(-damping * speed * dt);
  if (damping >= 1) {
    const k = s.rate + speed * off;
    s.at = to + (off + k * dt) * e;
    s.rate = (s.rate - k * speed * dt) * e;
    return;
  }
  const swing = speed * Math.sqrt(1 - damping * damping);
  const c = Math.cos(swing * dt);
  const d = Math.sin(swing * dt) / swing;
  const rate = s.rate;
  s.at = to + e * (off * c + (rate + damping * speed * off) * d);
  s.rate = e * (rate * c - (damping * speed * rate + speed * speed * off) * d);
}

/** How he holds himself: turns where he is, where he's going and what he looks at into angles. Angles are in radians, and there's no drawing in here. */
export function createFlight(seed = 7) {
  const random = createRandom(seed);
  const s = {
    /** 0 is towards +z, and grows towards +x, which is his left. */
    yaw: still(),
    /** Bill up. */
    pitch: still(0.82),
    /** Left wing up. */
    roll: still(),
    /** 0 hovering, 1 travelling. */
    fast: still(),
    rest: still(),
    pace: still(),
    /** The head: turned from the body, and tipped and tilted from level. */
    headYaw: still(),
    headPitch: still(),
    headRoll: still(),
    /** The tail: how far it's spread, tipped up, and swung to his left. */
    fan: still(0.3),
    tailPitch: still(),
    tailYaw: still(),
    /** How far the two long feathers trail to his left, and up. */
    lagX: still(),
    lagY: still(),
    hopX: still(),
    hopY: still(),
    hopZ: still(),
    startle: still(),
    flash: still(),
    blink: still(),
    tongue: still(),
  };
  const out = {
    ...s,
    /** Away from `at`, in metres. */
    offset: new Vector3(),
    /** Where the wings are in their beat, 0 to 1. */
    beat: HALF_OPEN,
    breath: 0,
    /** How much he rests, once he has been startled awake. */
    asleep: 0,
    /** 1 when he sits facing +z, -1 facing -z. */
    way: 1,
  };
  let fresh = true;
  let moving = false;
  let clock = 0;
  let startled = 0;
  let side = 1;
  let nextGlance = 0.8;
  const glance = { yaw: 0, pitch: 0, roll: 0 };
  let nextBlink = 1.7;
  let nextTaste = 4;
  /** Now and then he slips aside to see something from there, and comes back. */
  const dart = { x: 0, y: 0, z: 0, next: 5.5, away: false };

  // The frame being worked on. Kept out here so that nothing is made anew every frame.
  let dt = 0;
  let jump = true;
  let awake = 1;
  const ease = (spring: Spring, to: number, speed: number, damping = 1) => {
    if (jump) {
      spring.at = to;
      spring.rate = 0;
    } else pull(spring, to, speed, damping, dt);
  };
  /** How far to turn to face an angle, from where he faces now, so he always goes the short way round. */
  const around = (angle: number) => {
    const a = wrap(angle - s.yaw.at);
    // Nearly behind him either way will do, so he keeps turning the way he has begun.
    return Math.abs(a) > 2.9 && a * s.yaw.rate < 0 ? a - Math.sign(a) * TURN : a;
  };
  /** The tiny corrections of something that stands still in the air. */
  const sway = (a: number, b: number) => (Math.sin(clock * a + b) * 0.5 + Math.sin(clock * a * 1.73 + b * 2.1) * 0.34 + Math.sin(clock * a * 2.91 + b * 4.3) * 0.16) * awake;

  return {
    pose: out,
    chirp() {
      // With Motion off he keeps still.
      if (!moving) return;
      startled = 0.34;
      side = -side;
      const kick = 4.1;
      s.hopY.rate = Math.min(kick, s.hopY.rate + kick);
      s.hopX.rate = clamp(s.hopX.rate + side * Math.cos(s.yaw.at) * 2.9, -2.9, 2.9);
      s.hopZ.rate = clamp(s.hopZ.rate - side * Math.sin(s.yaw.at) * 2.9, -2.9, 2.9);
    },
    step(frameDt: number, { at, velocity, face, rest }: Flying) {
      dt = Math.min(frameDt, 0.1);
      moving = dt > 0;
      jump = fresh || !moving;
      fresh = false;
      clock += dt;
      startled = Math.max(0, startled - dt);
      const vx = moving ? velocity.x : 0;
      const vy = moving ? velocity.y : 0;
      const vz = moving ? velocity.z : 0;
      const level = Math.hypot(vx, vz);
      const speed = Math.hypot(level, vy);

      ease(s.startle, moving && startled > 0 ? 1 : 0, startled > 0 ? 22 : 3.6);
      ease(s.flash, moving && startled > 0 ? 1 : 0, startled > 0 ? 26 : 2.6);
      ease(s.rest, clamp(rest), 4.5);
      const r = (out.asleep = clamp(s.rest.at) * (1 - 0.8 * clamp(s.startle.at)));
      awake = 1 - r;
      ease(s.fast, smooth(0.5, 3.4, speed) * (1 - clamp(rest)), 5.5);
      const fast = clamp(s.fast.at);
      ease(s.pace, speed, 9);
      /** He throws himself back to stop. */
      const brake = clamp(-s.pace.rate * 0.09) * awake;

      // Which way to face.
      const fx = face.x - at.x;
      const fy = face.y - at.y;
      const fz = face.z - at.z;
      const ahead = Math.hypot(fx, fz);
      const faceYaw = ahead > 1e-3 ? Math.atan2(fx, fz) : s.yaw.at;
      const toFace = around(faceYaw);
      const toWay = level > 0.05 ? around(Math.atan2(vx, vz)) : 0;
      let turn = mix(toFace, toWay, fast * smooth(0.2, 0.55, level / (speed + 1e-6)));
      if (r < 0.05 || jump) out.way = Math.cos(jump ? faceYaw : s.yaw.at) >= 0 ? 1 : -1;
      // On the twig he can only sit across it, give or take a little.
      const across = out.way > 0 ? 0 : Math.PI;
      const sit = wrap(across + clamp(wrap(faceYaw - across), -0.42, 0.42) - s.yaw.at);
      turn = mix(turn, sit, smooth(0.08, 0.6, r));
      ease(s.yaw, s.yaw.at + turn, mix(5.2, 6.4, fast));
      if (Math.abs(s.yaw.at) > 50) s.yaw.at = wrap(s.yaw.at);

      const sin = Math.sin(s.yaw.at);
      const cos = Math.cos(s.yaw.at);
      const forward = (vx + s.hopX.rate) * sin + (vz + s.hopZ.rate) * cos;
      const left = (vx + s.hopX.rate) * cos - (vz + s.hopZ.rate) * sin;
      const climb = speed > 0.05 ? Math.atan2(vy, Math.max(level, 0.05)) : 0;
      const calm = 1 - fast;

      const hover = 0.82 - clamp(forward * 0.17, -0.16, 0.42) + sway(1.9, 0.4) * 0.045;
      const cruise = clamp(0.1 + climb * 0.72, -0.95, 1.1);
      ease(s.pitch, mix(mix(hover, cruise, fast) + brake * 0.4 + s.startle.at * 0.12, 0.88, r), 7, 0.85);
      const lean = -s.yaw.rate * (0.05 + 0.13 * fast) - left * 0.13 * calm + sway(1.3, 2.2) * 0.05 * calm;
      ease(s.roll, clamp(lean, -0.95, 0.95) * awake, 7, 0.85);

      // The head stays level and keeps its eye on things while the body works under it. Now and then it glances aside, quickly, as birds do.
      if (moving && (nextGlance -= dt) < 0) {
        nextGlance = random.between(0.7, 2.6);
        const away = random() < 0.45;
        glance.yaw = away ? 0 : random.between(-0.5, 0.5);
        glance.pitch = away ? 0 : random.between(-0.14, 0.12);
        glance.roll = away ? 0 : random.between(-0.16, 0.16);
      }
      const look = (moving ? 1 : 0) * awake * calm;
      const turnHead = clamp(wrap(faceYaw - s.yaw.at), -0.75, 0.75) * awake * calm;
      ease(s.headYaw, turnHead + glance.yaw * look + 0.22 * r, mix(17, 4, r));
      const tip = ahead > 1e-3 ? clamp(Math.atan2(fy, ahead), -0.4, 0.4) * 0.7 : 0;
      ease(s.headPitch, mix(mix(tip + glance.pitch * look, clamp(climb * 0.75, -0.9, 1), fast), 0.42, r), mix(13, 4, r));
      ease(s.headRoll, s.roll.at * 0.3 + glance.roll * look, mix(15, 4, r));

      if (moving) {
        nextBlink -= dt;
        if (nextBlink < -0.1) nextBlink = random() < 0.2 ? 0.25 : random.between(1.6, 6.5);
        nextTaste -= dt;
        if (nextTaste < -0.13) nextTaste = random() < 0.4 ? 0.2 : random.between(5, 16);
        dart.next -= dt;
        if (dart.next < 0) {
          dart.away = !dart.away;
          const aside = (random() < 0.5 ? -1 : 1) * random.between(0.035, 0.085);
          dart.x = dart.away ? cos * aside : 0;
          dart.z = dart.away ? -sin * aside : 0;
          dart.y = dart.away ? random.between(-0.03, 0.045) : 0;
          dart.next = dart.away ? random.between(0.6, 2.2) : random.between(4, 12);
        }
      }
      ease(s.blink, moving && nextBlink < 0 ? 1 : 0, 55);
      ease(s.tongue, moving && nextTaste < 0 ? look : 0, 34);

      // The tail does the balancing.
      const spread = 0.34 + sway(2.3, 1.1) * 0.13 + Math.min(0.35, Math.abs(s.yaw.rate) * 0.09) + brake * 0.55 + s.startle.at * 0.4;
      ease(s.fan, mix(spread * (1 - 0.94 * clamp(fast - brake)), 0.05, r), 9, 0.75);
      ease(s.tailPitch, mix((-0.16 + sway(1.9, 1.5) * 0.1) * calm - s.pitch.rate * 0.1 - brake * 0.3, -0.12, r), 9, 0.6);
      ease(s.tailYaw, clamp(-s.yaw.rate * 0.07, -0.5, 0.5) + sway(1.5, 0.2) * 0.07 * calm, 8, 0.55);
      ease(s.lagX, clamp(-s.yaw.rate * 0.09 - left * 0.1 * calm, -0.6, 0.6) + sway(1.1, 3) * 0.08 * calm, 5.5, 0.4);
      ease(s.lagY, clamp(-0.3 * Math.cos(s.pitch.at) * (1 - 0.8 * fast) - vy * 0.05 * calm, -0.7, 0.5) + sway(1.4, 5) * 0.05 * calm, 5.5, 0.4);

      ease(s.hopX, moving ? dart.x * look : 0, 7.5);
      ease(s.hopY, moving ? dart.y * look : 0, 7.5);
      ease(s.hopZ, moving ? dart.z * look : 0, 7.5);
      out.offset.set(s.hopX.at, s.hopY.at, s.hopZ.at);
      const far = out.offset.length();
      if (far > 1e-6) out.offset.multiplyScalar(1 / Math.pow(1 + Math.pow(far / (HOP * 0.94), 6), 1 / 6));
      const drift = 0.011 * (1 - 0.7 * fast);
      out.offset.x += sway(1.7, 0) * drift;
      out.offset.y += sway(2.3, 4) * drift;
      out.offset.z += sway(1.3, 2) * drift;
      // Down onto the twig.
      out.offset.y -= 0.052 * smooth(0.15, 1, r);

      // Much slower than he really beats them: what's seen of a real wing is only ever a glimpse inside the blur.
      out.beat = moving ? (out.beat + dt * mix(mix(8.3, 9.6, fast), 2.6, smooth(0, 0.5, r))) % 1 : HALF_OPEN;
      out.breath = Math.sin(clock * 1.05) * r;
    },
  };
}

// ---- The body ----

/** From the bill to the tail: where along him, then his back, his belly, half his width, and how high the widest line runs. */
const BODY: readonly (readonly [number, number, number, number, number])[] = [
  [0.1585, 0.0048, -0.0012, 0.0038, 0.0019],
  [0.154, 0.0102, -0.0048, 0.008, 0.002],
  [0.1465, 0.0184, -0.0096, 0.0142, 0.0024],
  [0.137, 0.0256, -0.0148, 0.0198, 0.003],
  [0.126, 0.0304, -0.0194, 0.0243, 0.0034],
  [0.113, 0.0318, -0.0231, 0.0262, 0.0028],
  [0.099, 0.0297, -0.0264, 0.0258, 0.001],
  [0.085, 0.027, -0.0304, 0.026, -0.001],
  [0.069, 0.0276, -0.0372, 0.0296, -0.003],
  [0.051, 0.0298, -0.0439, 0.0348, -0.005],
  [0.031, 0.0313, -0.0472, 0.0378, -0.006],
  [0.009, 0.0308, -0.0462, 0.0382, -0.006],
  [-0.014, 0.0285, -0.0412, 0.0356, -0.005],
  [-0.037, 0.0248, -0.0334, 0.0308, -0.003],
  [-0.058, 0.0205, -0.025, 0.0254, -0.001],
  [-0.078, 0.0162, -0.018, 0.0208, 0],
  [-0.098, 0.0124, -0.0124, 0.0176, 0],
  [-0.118, 0.008, -0.007, 0.014, 0.0005],
  [-0.136, 0.0036, -0.0016, 0.0086, 0.001],
];
const EYE = { x: 0.0204, y: 0.0066, z: 0.128, r: 0.0073 };
/** Where the head turns, where the tail turns and where the wings are joined on. */
const NECK = [0, -0.004, 0.078] as const;
const RUMP = [0, 0.002, -0.09] as const;
const SHOULDER = [0.0225, 0.0135, 0.05] as const;

const KIND = { feathers: 0, bill: 1, eye: 2, tail: 3, streamer: 4, foot: 5, plume: 6, down: 7, tongue: 8 } as const;

const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** A point of his skin: `u` counts the rows of BODY, `t` goes round him from his left side over his back. */
function skin(u: number, t: number, into: Vector3) {
  const i = Math.min(BODY.length - 2, Math.max(0, Math.floor(u)));
  const row = (k: number) => BODY[Math.min(BODY.length - 1, Math.max(0, k))];
  const [a, b, c, d] = [row(i - 1), row(i), row(i + 1), row(i + 2)];
  const at = (k: number) => spline(a[k], b[k], c[k], d[k], u - i);
  const middle = at(4);
  const sin = Math.sin(t);
  return into.set(Math.cos(t) * at(3), middle + sin * (sin > 0 ? at(1) - middle : middle - at(2)), at(0));
}

/** A thin round limb through some points. `more` hears about every corner: its number, its point and how far it lies from it. */
function limb(m: Mould, kind: number, points: readonly Vector3[], thick: (k: number) => number, sides: number, paint: string, more?: (corner: number, ring: number, out: Vector3) => void) {
  const along = new Vector3();
  const u = new Vector3();
  const v = new Vector3();
  const n = new Vector3();
  points.forEach((p, i) => {
    along.copy(points[Math.min(i + 1, points.length - 1)]).sub(points[Math.max(0, i - 1)]).normalize();
    u.set(1, 0, 0);
    if (Math.abs(along.x) > 0.9) u.set(0, 1, 0);
    u.cross(along).normalize();
    v.crossVectors(along, u).normalize();
    const k = i / (points.length - 1);
    for (let s = 0; s <= sides; s++) {
      const t = (s / sides) * TURN;
      n.copy(u).multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
      const w = thick(k);
      const corner = m.corner([p.x + n.x * w, p.y + n.y * w, p.z + n.z * w], [n.x, n.y, n.z], paint, [kind, k, s / sides, 1]);
      more?.(corner, i, n.clone().multiplyScalar(w));
      if (i && s) m.face(corner - sides - 2, corner - 1, corner, corner - sides - 1);
    }
  });
}

function bodyShape(rich: boolean) {
  const m = createMould();
  /** For the feet, where each corner goes when he sits, in the group's own coordinates. For a small feather, where on his skin it's rooted. */
  const seat: number[] = [];
  const rooted = (corner: number, at: readonly [number, number, number]) => at.forEach((v, i) => (seat[corner * 3 + i] = v));

  const sides = 24;
  const rows = (BODY.length - 1) * 2;
  const [p, q, du, dt] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i <= rows; i++) {
    const u = i / 2;
    for (let s = 0; s <= sides; s++) {
      const t = (s / sides) * TURN;
      skin(u, t, p);
      du.copy(skin(Math.min(BODY.length - 1, u + 0.05), t, q)).sub(skin(Math.max(0, u - 0.05), t, dt));
      dt.copy(skin(u, t + 0.02, dt)).sub(skin(u, t - 0.02, q));
      q.crossVectors(du, dt).normalize();
      // At the very tips the skin runs out.
      if (q.lengthSq() < 0.5) q.set(0, 0, i ? -1 : 1);
      if (q.x * Math.cos(t) + q.y * Math.sin(t) < -0.2) q.negate();
      m.corner([p.x, p.y, p.z], [q.x, q.y, q.z], '#ffffff', [KIND.feathers, 0, 0, 1]);
      if (i && s) {
        const k = m.corners - 1;
        m.face(k - sides - 2, k - 1, k, k - sides - 1);
      }
    }
  }

  // A fine black bill, as long as his head, curved a little downwards.
  const joints = rich ? 21 : 10;
  const bill = Array.from({ length: joints }, (_, i) => {
    const k = i / (joints - 1);
    return new Vector3(0, 0.0022 - 0.009 * k * k, 0.147 + 0.086 * k);
  });
  limb(m, KIND.bill, bill, (k) => mix(0.0039, 0.0009, Math.pow(k, 0.7)) * (k > 0.99 ? 0.4 : 1), rich ? 14 : 7, '#191519');
  if (rich) {
    layFeathers(m, KIND.plume, skin, BODY.length - 1, EYE, rooted);
    layDown(m, KIND.down, (side) => new Vector3(side * 0.0125, -0.0355, -0.032), rooted);
    // The tongue: it waits inside the bill, and flicks out as far as the shader says.
    limb(m, KIND.tongue, Array.from({ length: 6 }, (_, i) => new Vector3(0, -0.0068, 0.2325 + 0.00002 * i)), () => 0.00042, 4, '#d9c9c4');
  }

  for (const side of [1, -1]) {
    // Each eye sits in the side of the head, a little forward.
    const [rings, round] = rich ? [14, 24] : [6, 10];
    const out = new Vector3(side * 0.93, 0.1, 0.34).normalize();
    const u = new Vector3(0, 1, 0).cross(out).normalize();
    const v = new Vector3().crossVectors(out, u);
    for (let i = 0; i <= rings; i++)
      for (let s = 0; s <= round; s++) {
        const [a, b] = [(i / rings) * 1.75, (s / round) * TURN];
        q.copy(out).multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a) * Math.cos(b)).addScaledVector(v, Math.sin(a) * Math.sin(b));
        const k = m.corner([side * EYE.x + q.x * EYE.r * 0.62, EYE.y + q.y * EYE.r, EYE.z + q.z * EYE.r], [q.x, q.y, q.z], '#1a100c', [KIND.eye, i / rings, 0, 1]);
        if (i && s) m.face(k - round - 2, k - 1, k, k - round - 1);
      }
  }

  // The tail: four feathers a side, bronze green in the middle and rust outside, and the two long black ones that cross.
  const across = rich ? [-1, -0.6, -0.12, 0, 0.12, 0.6, 1] : [-1, 0, 1];
  const quill = (kind: number, side: number, rank: number, long: number, wide: number, rowsOf: number, paint: string, tipPaint: string, bow: (t: number) => number, lift: number) => {
    for (let i = 0; i <= rowsOf; i++) {
      // Rows lie closer together towards the tip, which is round.
      const t = kind === KIND.streamer ? i / rowsOf : 1 - Math.pow(1 - i / rowsOf, 1.9);
      const w = kind === KIND.streamer ? wide * Math.min(1, 0.5 + t * 3) * (1 - 0.62 * smooth(0.3, 1, t)) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 12))) + 0.0002 : wide * Math.min(1, 0.45 + t * 1.3) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 5))) + 0.0003;
      const paintHere = t > 0.55 ? tipPaint : paint;
      for (const a of across) {
        const k = m.corner(
          [side * (0.0022 + rank * 0.0022) + bow(t) + a * w, RUMP[1] + lift - Math.abs(a) * w * 0.22, RUMP[2] - 0.004 - t * long],
          [a * 0.35, 0.94, 0],
          paintHere,
          [kind, t, side * rank, a],
        );
        if (i && a > -1) m.face(k - across.length - 1, k - across.length, k, k - 1);
      }
    }
  };
  const rows_ = rich ? 16 : 7;
  for (const side of [1, -1]) {
    quill(KIND.tail, side, 0.1, 0.097, 0.0102, rows_, '#5c5a28', '#43502c', () => 0, 0.0016 + side * 0.0003);
    quill(KIND.tail, side, 0.45, 0.103, 0.0104, rows_, '#5f2f22', '#35202c', (t) => side * 0.002 * t, 0.0004);
    quill(KIND.tail, side, 0.75, 0.102, 0.0102, rows_, '#8a4626', '#6b3424', (t) => side * 0.003 * t, -0.0006);
    quill(KIND.tail, side, 1, 0.096, 0.0096, rows_, '#a35a30', '#8a4a2a', (t) => side * 0.004 * t, -0.0016);
    quill(KIND.streamer, side, 0.16, 0.285, 0.0042, rich ? 56 : 20, '#2c2031', '#1d1622', (t) => side * Math.sin((Math.PI * t) / 0.64) * (0.01 + 0.03 * t), 0.0008 + side * 0.0008);
  }

  // The feet: tiny, tucked up in the white down of the belly until there's a twig to hold.
  for (const side of [1, -1]) {
    const hip = new Vector3(side * 0.0125, -0.0335, -0.03);
    const foot = (points: Vector3[], thick: number, tucked: number) =>
      limb(m, KIND.foot, points.map((g) => new Vector3(hip.x + (g.x - side * 0.013) * tucked, hip.y + 0.007 + (g.y + PERCH) * tucked * 0.2, hip.z + g.z * tucked - 0.004)), (k) => thick * 0.42 * (1 - 0.5 * k), rich ? 8 : 5, '#54494a', (corner, ring, out) => {
        const g = points[ring];
        seat[corner * 3] = g.x + out.x * 2.1;
        seat[corner * 3 + 1] = g.y + out.y * 2.1;
        seat[corner * 3 + 2] = g.z + out.z * 2.1;
      });
    const round = (from: number, to: number, aside: number) =>
      Array.from({ length: rich ? 9 : 5 }, (_, i) => {
        const k = i / (rich ? 8 : 4);
        const a = mix(from, to, k);
        return new Vector3(side * 0.013 + aside * k, -PERCH + Math.cos(a) * (TWIG + 0.0022), Math.sin(a) * (TWIG + 0.0022));
      });
    for (const aside of [-0.007, 0, 0.007]) foot(round(-0.1, 2.1, aside), 0.0022, 0.3);
    foot(round(0.1, -1.9, 0), 0.0021, 0.3);
    foot([new Vector3(side * 0.013, -PERCH + TWIG, 0), new Vector3(side * 0.0135, -PERCH + TWIG + 0.014, -0.004), new Vector3(side * 0.013, -PERCH + TWIG + 0.042, -0.002)], 0.0026, 0.2);
  }

  const geometry = m.build();
  geometry.setAttribute('seat', new Float32BufferAttribute(Float32Array.from({ length: m.corners * 3 }, (_, i) => seat[i] ?? 0), 3));
  geometry.boundingSphere = new Sphere(new Vector3(0, 0, -0.06), 0.45);
  return geometry;
}

const TURNED = /* glsl */ `
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
const vec3 = (v: readonly number[]) => `vec3(${v.map((k) => k.toFixed(5)).join(', ')})`;

/** How far his feathers stand off him in the cold of the night. */
const FLUFF = '0.0115';
const bodyLook = {
  declare: /* glsl */ `
varying vec4 vKind;
varying vec3 vBind, vRoot;
uniform vec4 uHead, uTail;
uniform vec3 uTrail;
uniform mat4 uPerch;
uniform float uRest, uBreath, uFlash, uBlink;
${TURNED}
/** Small feathers that overlap like tiles, the front ones on top. x across, y towards the tail. Gives back where in its feather a point is, how far from the edge, and a number of the feather's own. */
vec4 tiles(vec2 q) {
  float j = floor(q.y) - 1.0;
  float s = 0.5 * mod(j, 2.0);
  float i = floor(q.x - s + 0.5);
  float dx = q.x - s - i;
  float edge = j + 1.0 + 0.62 * sqrt(max(0.0, 1.0 - 3.9 * dx * dx));
  if (q.y > edge) {
    j += 1.0;
    s = 0.5 * mod(j, 2.0);
    i = floor(q.x - s + 0.5);
    dx = q.x - s - i;
    edge = j + 1.0 + 0.62 * sqrt(max(0.0, 1.0 - 3.9 * dx * dx));
  }
  return vec4(dx, q.y - j, edge - q.y, hash(vec2(i + 31.0, j + 77.0)));
}
/** Three colours, from edge on to straight on. */
vec3 shift(vec3 edge, vec3 middle, vec3 full, float f) {
  return mix(mix(edge, middle, smoothstep(0.1, 0.62, f)), full, smoothstep(0.62, 1.0, f));
}
`,
  attributes: 'attribute vec4 a; attribute vec3 seat; uniform vec3 uReach; uniform float uTongue;',
  bend: /* glsl */ `
  vKind = a;
  vBind = p;
  vRoot = seat;
  // Small feathers and down go wherever the skin under them goes.
  float kind = a.x > 5.5 ? (a.x > 7.5 ? 1.0 : 0.0) : a.x;
  if (a.x > 5.5 && a.x < 6.5) {
    // Their tips stand up when he's cold, and those of the throat when he's excited.
    float stands = uRest * smoothstep(0.13, 0.07, seat.z) * 0.0022 + uFlash * 0.0022 * smoothstep(0.05, 0.08, seat.z);
    p += n * a.y * stands * (0.6 + 0.8 * a.z);
  }
  if (a.x > 7.5) p += vec3(0.0, -0.13 * a.y, 1.0) * 0.046 * a.y * uTongue;
  if (kind < 2.5) {
    // Cold, he fluffs himself up into a ball.
    float round_ = kind < 0.5 ? smoothstep(0.124, 0.062, p.z) * smoothstep(-0.11, -0.05, p.z) : 0.0;
    p += n * round_ * (uRest * (${FLUFF} + 0.0025 * sin(p.z * 210.0 + p.x * 140.0) * 0.5) + uBreath * 0.0016 * smoothstep(0.1, 0.02, p.z));
    float w = smoothstep(0.036, 0.108, p.z);
    vec4 q = normalize(mix(vec4(0.0, 0.0, 0.0, 1.0), uHead, w));
    vec3 pivot = ${vec3(NECK)};
    p = pivot + turned(q, p - pivot);
    n = turned(q, n);
    p += vec3(0.0, -0.007, -0.026) * uRest * w + uReach * w;
    // The rump goes with the tail.
    float back = smoothstep(-0.045, -0.115, p.z) * step(kind, 0.5);
    p.y += -back * (p.z - ${RUMP[2].toFixed(4)} - 0.02) * uTail.y * 0.9;
  } else if (kind < 4.5) {
    vec3 pivot = ${vec3(RUMP)};
    vec3 d = p - pivot;
    float open = a.z * (0.05 + uTail.x * (a.x > 3.5 ? 0.45 : 0.95));
    // The outer feathers turn on their own roots, and sit a little lower, as the slats of a fan do.
    float c = cos(open), s = sin(open);
    d.xz = vec2(c * d.x - s * d.z, s * d.x + c * d.z);
    n.xz = vec2(c * n.x - s * n.z, s * n.x + c * n.z);
    float far = a.y * a.y;
    d.y -= abs(a.z) * uTail.x * 0.012 * a.y;
    float long_ = a.x > 3.5 ? 1.0 : 0.16;
    d += vec3(uTrail.x, uTrail.y, 0.0) * far * 0.26 * long_;
    d.z += far * 0.26 * long_ * dot(uTrail.xy, uTrail.xy) * 0.5;
    n = normalize(n + vec3(0.0, 0.0, uTrail.y * a.y * long_ * 1.4));
    float cp = cos(uTail.y), sp = sin(uTail.y);
    d.yz = vec2(cp * d.y - sp * d.z, sp * d.y + cp * d.z);
    n.yz = vec2(cp * n.y - sp * n.z, sp * n.y + cp * n.z);
    float cy = cos(uTail.z), sy = sin(uTail.z);
    d.xz = vec2(cy * d.x - sy * d.z, sy * d.x + cy * d.z);
    p = pivot + d;
  } else {
    p = mix(p, (uPerch * vec4(seat, 1.0)).xyz, smoothstep(0.3, 0.9, uRest));
  }`,
  paint: /* glsl */ `
  vec3 v = normalize(uEye - vWorld);
  float facing = clamp(dot(n, v), 0.0, 1.0);
  float pixel = length(fwidth(vBind));
  float against = max(0.0, dot(-v, uSun));
  vec3 b = vBind;
  bool plume = vKind.x > 5.5 && vKind.x < 6.5;
  if (vKind.x < 0.5 || plume) {
    float fine = 1.0 - smoothstep(0.0009, 0.0034, pixel);
    vec4 tile = tiles(vec2(atan(b.x, -b.y) * 9.708, -b.z * 190.0 - max(b.z - 0.055, 0.0) * 90.0));
    // A feather has one place on him, so it has one colour, and it's the edges of feathers that the colours meet along.
    if (plume) {
      b = mix(vRoot, b, 0.3);
      tile = vec4(vKind.w * 0.5, vKind.y, (1.0 - vKind.y) * 1.6, vKind.z);
    }
    float around = atan(b.x, -b.y);
    // Every feather lies at a slightly different angle, so each catches the light at its own moment.
    vec3 wob = vec3(tile.w - 0.5, fract(tile.w * 7.3) - 0.5, fract(tile.w * 13.7) - 0.5);
    vec3 nf = normalize(n + wob * mix(0.2, 0.42, smoothstep(0.05, 0.075, b.z)) * fine + (noise3(b * 85.0) - 0.5) * 0.4 * vec3(0.4, 1.0, 0.7));
    float f = clamp(dot(nf, v), 0.0, 1.0);
    float glance = pow(max(0.0, dot(nf, normalize(v + uSun))), 9.0);
    float sky = smoothstep(0.1, 0.95, reflect(-v, nf).y);
    float ragged = (noise3(b * 130.0) - 0.5) * 0.007 + (tile.w - 0.5) * 0.004 * fine;
    float under = smoothstep(0.016, -0.026, b.y);

    // Crimson, purple on the back and gold low on the breast.
    vec3 breast = shift(vec3(0.31, 0.03, 0.24), vec3(0.66, 0.045, 0.15), vec3(0.92, 0.17, 0.13), f * 0.97);
    vec3 back = shift(vec3(0.24, 0.035, 0.22), vec3(0.42, 0.03, 0.11), vec3(0.76, 0.095, 0.085), f * 0.95);
    vec3 c = mix(back, breast, under);
    // The rump burns orange, and greens towards the tail.
    vec3 flame = shift(vec3(0.36, 0.08, 0.08), vec3(0.74, 0.25, 0.08), vec3(0.88, 0.43, 0.14), f);
    vec3 bronze = shift(vec3(0.13, 0.16, 0.07), vec3(0.36, 0.38, 0.12), vec3(0.5, 0.5, 0.19), f);
    c = mix(c, flame, smoothstep(-0.03, -0.07, b.z + ragged * 2.2 + under * 0.018));
    c = mix(c, bronze, smoothstep(-0.082, -0.112, b.z + ragged * 1.5));
    // White down round the legs.
    float down = length((vec3(abs(b.x), b.yz) - vec3(0.0125, -0.0345, -0.035)) * vec3(0.95, 0.5, 0.66));
    float wisp = (noise(vec2(around * 26.0, b.z * 90.0)) - 0.5) * 0.0042;
    c = mix(c, vec3(0.86, 0.8, 0.74), smoothstep(0.0096, 0.0035, down + wisp) * 0.92);
    // The crimson darkens to wine before it meets the black, so the two run into each other.
    c *= mix(vec3(1.0), vec3(0.5, 0.42, 0.62), smoothstep(-0.02, 0.0, b.z - mix(0.047, 0.07, smoothstep(-0.03, 0.022, b.y)) + ragged * 1.6) * (1.0 - 0.45 * under));

    // A velvet black hood that runs down round the throat.
    float rim = mix(0.047, 0.07, smoothstep(-0.03, 0.022, b.y));
    vec3 velvet = mix(vec3(0.062, 0.05, 0.07), vec3(0.17, 0.115, 0.19), sky * 0.5 + pow(1.0 - f, 2.0) * 0.4);
    velvet *= 1.0 + fine * ((tile.w - 0.5) * 0.5 - 0.3 * smoothstep(0.3, 0.0, tile.z));
    float hood = smoothstep(-0.0025, 0.0035, b.z - rim + ragged);
    c = mix(c, velvet, hood);

    // The throat: dark from the side, green as it turns to you, and topaz when it faces you.
    float a0 = abs(around);
    float chin = mix(1.5, 0.85, smoothstep(0.092, 0.148, b.z));
    float g = min(min((chin - a0) * 0.021, b.z - 0.058 - 0.0085 * a0 * a0), 0.151 - b.z);
    float throat = smoothstep(-0.0008, 0.0026, g + ragged * 0.55);
    float turn = clamp(f * 0.95 + 0.07 + uFlash * 0.35 + glance * 0.3, 0.0, 1.1);
    vec3 jewel = mix(vec3(0.08, 0.15, 0.07), vec3(0.29, 0.52, 0.13), smoothstep(0.1, 0.46, turn));
    jewel = mix(jewel, vec3(0.74, 0.76, 0.17), smoothstep(0.42, 0.74, turn));
    jewel = mix(jewel, vec3(1.06, 0.8, 0.22), smoothstep(0.74, 1.0, turn));
    jewel *= 1.0 + uFlash * 0.45;
    c = mix(c, jewel, throat);

    // Glitter, and a soft edge to each feather.
    float gem = max(throat, 1.0 - hood) * smoothstep(0.003, 0.012, down);
    c *= 1.0 + fine * gem * ((tile.w - 0.45) * mix(0.26, 0.5, throat) - mix(0.2, 0.32, throat) * smoothstep(0.3, 0.0, tile.z) - 0.1 * smoothstep(0.1, 0.0, abs(tile.x)));
    float hot = smoothstep(-0.15, 0.7, dot(n, uSun)) * smoothstep(24.0, 44.0, vWorld.y);
    c += c * gem * (glance * 0.9 + sky * 0.24) * (1.0 - 0.7 * hot);
    c += c * fine * gem * smoothstep(0.86, 1.0, tile.w) * smoothstep(0.5, 0.95, f) * 0.35;
    // A narrow ring of bare skin, so the eye can be found in the black.
    float lid = length((vec3(abs(b.x), b.yz) - vec3(${EYE.x.toFixed(4)}, ${EYE.y.toFixed(4)}, ${EYE.z.toFixed(4)})) * vec3(0.5, 1.0, 1.0));
    c = mix(c, vec3(0.27, 0.2, 0.2), smoothstep(0.0082, 0.0068, lid) * (0.6 - 0.45 * uRest));
    if (plume) {
      // Grey and soft where the next row covers it, full of colour at its tip, with a shaft, barbs, and a thin dark rim.
      float shows = smoothstep(0.42, 0.66, vKind.y);
      float barbs = 0.5 + 0.5 * sin((vKind.y * 2.6 + abs(vKind.w)) * 30.0);
      float close = 1.0 - smoothstep(0.0003, 0.0011, pixel);
      c *= mix(0.6, 1.0, shows) * (1.0 + close * (0.2 * barbs - 0.1));
      // Stiff scales on the throat, and soft feathers everywhere else.
      float stiff = mix(0.45, 1.0, throat);
      c *= 1.0 - 0.34 * stiff * close * smoothstep(0.16, 0.04, abs(vKind.w)) * (1.0 - smoothstep(0.8, 0.95, vKind.y));
      c *= 1.0 - 0.34 * stiff * fine * max(smoothstep(0.95, 1.0, vKind.y), smoothstep(0.88, 1.0, abs(vKind.w)) * 0.7);
      c += c * fine * 0.5 * smoothstep(0.72, 0.9, vKind.y) * smoothstep(0.98, 0.92, vKind.y) * f;
    }
    base = c;
    shade = mix(0.74, 1.0, smoothstep(-0.06, 0.02, b.y)) * (1.0 - 0.16 * smoothstep(0.008, 0.0, abs(b.z - 0.062)) * under);
    n = normalize(mix(n, nf, 0.35));
    // The sun would burn the colour out, so it only warms it.
    base *= mix(vec3(1.0), vec3(0.62, 0.68, 0.46), hot);
    base += vec3(1.0, 0.72, 0.45) * pow(1.0 - facing, 3.0) * against * 0.3;
  } else if (vKind.x < 1.5) {
    // Horn: a pale line of sky along the top, and the seam where the bill opens.
    base = mix(vec3(0.085, 0.07, 0.085), vec3(0.42, 0.4, 0.43), smoothstep(0.35, 0.95, reflect(-v, n).y) * 0.6);
    float half_ = mix(0.0039, 0.0009, pow(clamp((b.z - 0.147) / 0.086, 0.0, 1.0), 0.7));
    float k = (b.z - 0.147) / 0.086;
    base *= 1.0 - 0.75 * smoothstep(0.26, 0.1, abs(b.y - (0.0022 - 0.009 * k * k) + half_ * 0.18) / half_) * (1.0 - smoothstep(0.0006, 0.002, pixel));
  } else if (vKind.x < 2.5) {
    vec3 r = reflect(-v, n);
    base = mix(vec3(0.05, 0.03, 0.025), vec3(0.3, 0.17, 0.1), pow(facing, 2.0) * 0.45);
    base += vec3(0.5, 0.55, 0.58) * smoothstep(0.25, 1.0, r.y) * 0.45;
    vec3 window = normalize(v + vec3(0.0, 1.05, 0.0) + cross(v, vec3(0.0, 1.0, 0.0)) * 0.45);
    base += vec3(2.3, 2.2, 2.0) * smoothstep(0.965, 0.99, dot(n, window));
    // Asleep, the lids close to a line.
    vec2 e = (b.zy - vec2(${EYE.z.toFixed(4)}, ${EYE.y.toFixed(4)})) / ${EYE.r.toFixed(4)};
    float shut = max(smoothstep(0.5, 0.95, uRest), uBlink);
    float lid = smoothstep(0.0, 0.14, abs(e.y + 0.5 - 0.35 * e.x * e.x) - mix(2.0, 0.03, shut));
    base = mix(base, vec3(0.15, 0.115, 0.14) * (0.9 + 0.5 * n.y), lid);
  } else if (vKind.x > 7.5) {
    base = vec3(0.86, 0.76, 0.72);
  } else if (vKind.x > 6.5) {
    base = mix(vec3(0.42, 0.36, 0.35), vec3(0.8, 0.77, 0.73), smoothstep(0.1, 0.8, vKind.y)) * (0.85 + 0.2 * vKind.z) * (1.0 - 0.35 * uNight);
  } else if (vKind.x < 4.5) {
    float across = abs(vKind.w);
    float sheen = pow(max(0.0, dot(n, normalize(v + vec3(0.0, 0.8, 0.0)))), 6.0);
    base = vColor * (0.86 + 0.28 * smoothstep(1.0, 0.1, across));
    base = mix(base, base * 0.55, smoothstep(0.14, 0.05, across));
    // Barbs, a thin pale rim, and a shade where the next feather lies on it.
    float close = 1.0 - smoothstep(0.0004, 0.0016, pixel);
    base *= 1.0 + close * 0.1 * sin((vKind.y * (vKind.x > 3.5 ? 42.0 : 15.0) - across * 1.3) * 26.0);
    base *= mix(0.55, 1.0, smoothstep(0.0, 0.45, vKind.y + (vKind.x > 3.5 ? 0.3 : 0.0)));
    base *= 1.0 - 0.35 * smoothstep(0.72, 1.0, across) * close;
    base = mix(base, base * 1.7, smoothstep(0.93, 0.99, vKind.y) * (1.0 - smoothstep(3.4, 3.6, vKind.x)));
    base += (vKind.x > 3.5 ? vec3(0.2, 0.12, 0.26) : vec3(0.3, 0.22, 0.12)) * sheen * 0.7;
    through = vColor * (vKind.x > 3.5 ? 1.0 : 0.85);
    leafy = vKind.x > 3.5 ? 0.3 : 0.8;
  }
  // Living things keep some colour even where little light comes down.
  base *= 1.0 + 0.75 * (1.0 - smoothstep(2.0, 36.0, vWorld.y)) + 0.7 * uNight;`,
};

// ---- The wings ----

interface Quill {
  root: readonly [number, number];
  /** Which way it points: 0 out along the wing, negative towards the tail. Spread, and folded. */
  open: number;
  shut: number;
  long: number;
  wide: number;
  bow: number;
  lift: number;
  rows: number;
  paint: string;
  tip: string;
  covert: boolean;
}

/** Ten primaries, six secondaries, and the small feathers that cover their roots. The wing lies flat, out along +x with its front edge to +z. */
function quills(rich: boolean) {
  const all: Quill[] = [];
  const tips: readonly (readonly [number, number])[] = [
    [0.1, -0.071], [0.118, -0.0735], [0.137, -0.0745], [0.157, -0.0735], [0.178, -0.0705], [0.199, -0.065], [0.219, -0.0565], [0.237, -0.0455], [0.251, -0.032], [0.259, -0.0165],
  ];
  const aim = (root: readonly [number, number], tip: readonly [number, number]) => ({ open: Math.atan2(tip[1] - root[1], tip[0] - root[0]), long: Math.hypot(tip[0] - root[0], tip[1] - root[1]) });
  tips.forEach((tip, i) => {
    const k = i / 9;
    const root = [mix(0.036, 0.074, k), mix(-0.001, 0.004, k)] as const;
    all.push({ root, ...aim(root, tip), shut: mix(-0.13, 0.015, k), wide: mix(0.0138, 0.0078, k * k), bow: mix(0.004, 0.0165, k), lift: -0.00035 * i, rows: 6, paint: '#3a3034', tip: '#483d3f', covert: false });
  });
  for (let i = 0; i < 6; i++) {
    const k = i / 5;
    const root = [mix(0.034, 0.002, k), mix(-0.001, -0.004, k)] as const;
    all.push({ root, ...aim(root, [mix(0.083, 0.008, k), mix(-0.0695, -0.05, k)]), shut: mix(-0.17, -0.42, k), wide: 0.0112, bow: 0.002, lift: 0.0004 * (i + 1), rows: 3, paint: '#41343a', tip: '#504345', covert: false });
  }
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    const root = [mix(0.004, 0.084, k), mix(-0.004, 0.0035, k)] as const;
    all.push({ root, ...aim(root, [mix(0.012, 0.142, k), mix(-0.033, -0.0065, Math.pow(k, 1.6))]), shut: mix(-0.5, 0.0, k), wide: mix(0.0108, 0.0066, k), bow: 0.002, lift: 0.0028 - 0.0002 * i, rows: 3, paint: '#541a30', tip: '#402834', covert: true });
  }
  // Two more rows of small feathers over the arm, in the wine red of his shoulders.
  if (rich)
    for (const [count, long, lift, from, to] of [[13, 0.0235, 0.0042, 0.002, 0.079], [17, 0.0125, 0.0052, 0.001, 0.088]] as const)
      for (let i = 0; i < count; i++) {
        const k = i / (count - 1);
        const root = [mix(from, to, k), mix(0.0015, 0.006, k)] as const;
        all.push({ root, open: mix(-1.35, -0.42, Math.pow(k, 1.3)), long: long * mix(1, 0.75, k), shut: mix(-0.45, -0.02, k), wide: long * mix(0.3, 0.22, k), bow: 0.001, lift: lift - 0.0001 * i, rows: 3, paint: '#6a1a31', tip: k < 0.55 ? '#7d2036' : '#4a2634', covert: true });
      }
  return all;
}

/** Ghosts of one wing, for both sides: each corner knows its feather and which ghost it belongs to. */
const GHOSTS = { plain: 3, rich: 6 } as const;
function wingShape(quality: Quality) {
  const m = createMould();
  const own: number[] = [];
  const rich = quality === 'rich';
  const feathers = quills(rich);
  const across = rich ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1];
  for (let ghost = 0; ghost < GHOSTS[quality]; ghost++)
    for (const side of [1, -1])
      for (const f of feathers) {
        if (ghost && f.covert) continue;
        const rows = rich ? f.rows * (ghost ? 2 : 3) : ghost ? Math.max(2, f.rows - 2) : f.rows;
        for (let i = 0; i <= rows; i++) {
          const t = 1 - Math.pow(1 - i / rows, 1.6);
          const w = f.wide * Math.min(1, 0.42 + t * 2.2) * Math.sqrt(Math.max(0, 1 - Math.pow(t, f.covert ? 4 : 5))) + 0.0004;
          for (const a of across) {
            // The vane in front of the shaft is the narrow one.
            const z = (rich && a > 0 ? a * 0.72 : a) * w + f.bow * 4 * t * (1 - t);
            const k = m.corner([t * f.long, f.lift - Math.abs(a) * 0.0012 - 0.02 * t * t * f.long, z], [-0.04 * t, 1, a * 0.3], t > 0.5 ? f.tip : f.paint, [f.root[0], f.root[1], f.open, f.shut]);
            own.push(side, ghost, t, a + (f.covert ? 10 : 0));
            if (i && a > -1) {
              const before = k - across.length;
              if (side > 0) m.face(before - 1, k - 1, k, before);
              else m.face(before - 1, before, k, k - 1);
            }
          }
        }
      }
  return finish(m.build(), own);
}

/** The blur: two thin sheets a side, one for the stroke forward and one for the stroke back. */
function fanShape() {
  const m = createMould();
  const own: number[] = [];
  const [turns, outs] = [16, 6];
  for (const side of [1, -1])
    for (const way of [1, -1])
      for (let i = 0; i <= turns; i++)
        for (let j = 0; j <= outs; j++) {
          const k = m.corner([j / outs, 0, 0], [0, 1, 0]);
          own.push(side, way, mix(-1.16, 1.16, i / turns), j / outs);
          if (i && j) m.face(k - outs - 2, k - 1, k, k - outs - 1);
        }
  return finish(m.build(), own);
}
function finish(geometry: BufferGeometry, own: number[]) {
  geometry.setAttribute('b', new Float32BufferAttribute(own, 4));
  geometry.boundingSphere = new Sphere(new Vector3(0, 0, 0), 0.45);
  return geometry;
}

/** How the wings move. Beating, they sweep to and fro across the body and turn over at each end, so the tip draws a figure of eight. */
const STROKE = /* glsl */ `
uniform vec4 uWing; // beat, how far folded, how solid, how wide the stroke
uniform float uSweep;
const float HALF = 1.02;
/** Where in its swing a wing is. It rushes through the middle and lingers where it turns, which is where an eye catches single feathers. */
float swung(float beat) { float at = beat * 6.28318; return at + 0.36 * sin(at * 2.0); }
/** The wing's own directions: out along it, its front edge and its upper side. */
void stroke(float ahead, float lift, float twist, float fold, float side, out vec3 d, out vec3 l, out vec3 u) {
  d = vec3(cos(lift) * cos(ahead), sin(lift), cos(lift) * sin(ahead));
  vec3 e = vec3(-sin(ahead), 0.0, cos(ahead));
  vec3 up = cross(e, d);
  l = e * cos(twist) + up * sin(twist);
  u = cross(l, d);
  // The stroke runs across the body: back and up, then forward and down.
  float tip = mix(-1.2, 0.0, fold);
  mat3 m = mat3(1.0, 0.0, 0.0, 0.0, cos(tip), -sin(tip), 0.0, sin(tip), cos(tip));
  d = m * d; l = m * l; u = m * u;
  vec3 flip = vec3(side, 1.0, 1.0);
  d *= flip; l *= flip; u *= flip;
}
`;
const WING_FRAGMENT = /* glsl */ `
/** Dusky feathers: thin enough for the sun to come through, and a sheen of sky where they lie flat to it. */
vec3 wingLight(vec3 base, vec3 n, vec3 v, float soft) {
  float gain = 1.0 + 0.75 * (1.0 - smoothstep(2.0, 36.0, vWorld.y)) + 0.9 * uNight;
  float sheen = pow(1.0 - abs(dot(n, v)), 2.5) * (0.08 + 0.2 * soft) + pow(max(0.0, dot(n, normalize(v + vec3(0.0, 0.9, 0.0)))), 8.0) * (0.1 + 0.12 * soft);
  base += vec3(0.62, 0.55, 0.6) * sheen;
  return lit(base * gain, (base * 1.15 + vec3(0.1, 0.055, 0.03)) * gain, n, 1.0, mix(0.55, 0.95, soft), vWorld);
}
`;

const wingMaterial = (air: Air, uniforms: Record<string, { value: unknown }>) =>
  new ShaderMaterial({
    defines: air.quality === 'rich' ? { RICH: 1 } : {},
    uniforms: { ...air.uniforms, ...uniforms },
    side: DoubleSide,
    transparent: true,
    vertexShader: /* glsl */ `${COMMON}${STROKE}
attribute vec4 a, b;
attribute vec3 color;
varying vec3 vColor, vWorld, vNormalW;
varying vec4 vQuill;
varying float vMist, vAlpha;
void main() {
  float fold = uWing.y, solid = uWing.z;
  // The ghosts fill the gap between this frame and the last.
  #ifdef RICH
    float phase = swung(uWing.x - b.y * 0.021 * (1.0 - solid));
  #else
    float phase = swung(uWing.x - b.y * 0.042 * (1.0 - solid));
  #endif
  float ahead = -0.12 + HALF * uWing.w * sin(phase);
  float lift = mix(0.14, -0.5, uSweep) + 0.1 * sin(phase * 2.0) * (1.0 - solid);
  float twist = mix(1.57 - 0.98 * cos(phase), 0.25, solid);
  vec3 d, l, u;
  stroke(mix(ahead, -1.66, fold), mix(lift, 0.06, fold), mix(twist, -0.86, fold), fold, b.x, d, l, u);
  // Each feather turns on its own root, like the sticks of a fan.
  float turn = mix(a.z - uSweep * 0.12, a.w, fold);
  float c = cos(turn), s = sin(turn);
  vec2 flat_ = vec2(c * position.x - s * position.z, s * position.x + c * position.z);
  vec2 root = a.xy * mix(1.0, 0.45, fold);
  vec2 q = root + flat_;
  // Folded, it wraps round him. Beating, the tip bends behind the rest.
  float wrapped = fold * (0.011 * sin(clamp(q.x / 0.17, 0.0, 1.0) * 3.14159) - q.y * q.y * 7.0);
  float whip = (1.0 - solid) * cos(phase) * q.x * q.x * 0.5 * sign(sin(twist) + 0.01);
  vec3 joint = ${vec3(SHOULDER)};
  joint = mix(joint, vec3(0.0355, 0.0185, 0.052), fold);
  joint.x *= b.x;
  vec3 p = joint + d * q.x + l * q.y + u * (position.y * mix(1.0, 1.25, fold) + wrapped - whip * 0.5 + 0.0042 * fold);
  vec3 n = u + l * normal.z * 0.5 + u * 0.0 - d * 0.1;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vColor = color;
  vQuill = vec4(b.zw, b.y, b.x);
  vWorld = w.xyz;
  vNormalW = mat3(modelMatrix) * n;
  vMist = mistFor(modelMatrix[3].xyz, w.xyz);
  float rush = abs(cos(phase));
  #ifdef RICH
    // Together they're nearly solid where the wing stops to turn, and a breath of colour where it rushes.
    float seen = mix(b.y < 0.5 ? 0.6 : 0.34, 0.15, smoothstep(0.1, 0.75, rush)) * (1.0 - b.y * 0.1);
  #else
    float seen = (b.y < 0.5 ? 0.38 : b.y < 1.5 ? 0.21 : 0.13) * (1.0 - 0.4 * rush);
  #endif
  vAlpha = mix(seen, b.y < 0.5 ? 1.0 : 0.0, solid);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
uniform vec4 uWing;
varying vec3 vColor, vWorld, vNormalW;
varying vec4 vQuill;
varying float vMist, vAlpha;
${WING_FRAGMENT}
void main() {
  if (vAlpha < 0.01) discard;
  vec3 v = normalize(uEye - vWorld);
  vec3 n = normalize(vNormalW);
  bool above = dot(n, v) > 0.0;
  if (!above) n = -n;
  float covert = step(5.0, vQuill.y);
  float across = vQuill.y - 10.0 * covert;
  vec3 base = vColor;
  // Rust under the wing, near the body.
  if (!above) base = mix(base, vec3(0.44, 0.24, 0.15), covert * 0.8);
  float pixel = fwidth(vQuill.x) * 0.2 + fwidth(vQuill.y) * 0.01;
  #ifdef RICH
    // Barbs that run out from the shaft towards the tip.
    float barbs = sin((vQuill.x * 5.0 - abs(across) * 0.55) * 60.0);
    base *= 1.0 + 0.13 * barbs * (1.0 - smoothstep(0.002, 0.009, pixel));
    base *= 1.0 - 0.3 * smoothstep(0.86, 1.0, abs(across)) * smoothstep(0.35, 0.0, uWing.y);
  #endif
  // A dark shaft, a pale back edge, and a bloom of violet.
  base *= 1.0 - 0.42 * smoothstep(0.16, 0.03, abs(across)) * (1.0 - covert);
  base = mix(base, base * 1.7 + 0.03, smoothstep(0.55, 1.0, -across) * 0.55 * (1.0 - covert));
  base += vec3(0.07, 0.035, 0.09) * pow(max(0.0, dot(n, v)), 2.0) * 0.6;
  float soft = 1.0 - uWing.z;
  // Held still, they're nearly black.
  base *= mix(vec3(0.62, 0.54, 0.64), vec3(1.0), soft);
  float edge = mix(1.0, smoothstep(1.0, 0.86, vQuill.x) * 0.6 + 0.4, soft);
  gl_FragColor = air(wingLight(base, n, v, soft), vMist, vWorld);
  gl_FragColor.a = vAlpha * edge;
}`,
  });

const fanMaterial = (air: Air, uniforms: Record<string, { value: unknown }>) =>
  new ShaderMaterial({
    uniforms: { ...air.uniforms, ...uniforms },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `${COMMON}${STROKE}
attribute vec4 b;
varying vec3 vWorld, vNormalW;
varying vec2 vFan;
varying float vMist;
void main() {
  float swing = b.z, r = b.w * 0.262;
  float ahead = -0.12 + HALF * uWing.w * swing;
  float across = sqrt(max(0.0, 1.0 - swing * swing));
  float lift = mix(0.14, -0.5, uSweep) + 0.2 * swing * across * b.y;
  vec3 d, l, u;
  stroke(ahead, lift, 0.0, 0.0, b.x, d, l, u);
  vec3 joint = ${vec3(SHOULDER)};
  joint.x *= b.x;
  vec4 w = modelMatrix * vec4(joint + d * r, 1.0);
  vWorld = w.xyz;
  // The wing leans into each stroke, and so does its light.
  vNormalW = mat3(modelMatrix) * (u + l * 0.6 * b.y * across);
  vFan = vec2(swing, b.w);
  vMist = mistFor(modelMatrix[3].xyz, w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
uniform vec4 uWing;
varying vec3 vWorld, vNormalW;
varying vec2 vFan;
varying float vMist;
${WING_FRAGMENT}
void main() {
  float r = vFan.y, swing = abs(vFan.x);
  // How much of the time there's a wing here: more near the body, and more where it stops to turn back.
  float chord = smoothstep(0.02, 0.3, r) * (1.0 - smoothstep(0.55, 1.0, r) * 0.75);
  float share = chord * 0.1 / (r + 0.16);
  float dwell = 0.8 / sqrt(1.16 - min(1.0, swing * swing)) * (1.0 - smoothstep(0.93, 1.16, swing));
  // Feathers leave faint blades in it, clearest where they slow down.
  float blades = noise(vec2(vFan.x * 21.0 + r * 3.0, r * 2.2)) * 0.6 + noise(vec2(vFan.x * 9.0 - r * 2.0, 7.0)) * 0.4;
  float streak = mix(1.0, 0.45 + 1.1 * blades, 0.25 + 0.6 * smoothstep(0.4, 1.0, swing));
  float alpha = share * dwell * streak * (1.0 - smoothstep(0.84, 1.0, r)) * 1.35;
  alpha = min(alpha, 0.6) * (1.0 - uWing.z);
  if (alpha < 0.004) discard;
  vec3 v = normalize(uEye - vWorld);
  vec3 n = normalize(vNormalW);
  if (dot(n, v) < 0.0) n = -n;
  vec3 base = mix(vec3(0.38, 0.23, 0.21), vec3(0.32, 0.27, 0.29), smoothstep(0.1, 0.5, r));
  gl_FragColor = air(wingLight(base, n, v, 1.0), vMist, vWorld);
  gl_FragColor.a = alpha;
}`,
  });

/**
 * The crimson topaz who shows the way. Call `set` whenever something changes and `step` every frame.
 * The group is moved to `at`; the twig he rests on passes 0.13 m below that, along the group's x.
 */
export function createHummingbird(air: Air): Part & { set(state: Flying): void; chirp(): void } {
  const flight = createFlight();
  const { pose } = flight;
  const state = { at: new Vector3(), velocity: new Vector3(), face: new Vector3(0, 0, 4), rest: 0 };

  const bodyUniforms = {
    uHead: { value: new Vector4(0, 0, 0, 1) },
    /** Spread, tipped up, swung to his left. */
    uTail: { value: new Vector4() },
    uTrail: { value: new Vector3() },
    uPerch: { value: new Matrix4() },
    uRest: { value: 0 },
    uBreath: { value: 0 },
    uFlash: { value: 0 },
    uBlink: { value: 0 },
    uTongue: { value: 0 },
    /** How far his head stays behind while the body sways under it, in his own directions. */
    uReach: { value: new Vector3() },
  };
  const rich = air.quality === 'rich';
  const wingUniforms = { uWing: { value: new Vector4(0, 0, 0, 1) }, uSweep: { value: 0 } };

  const parts = [
    new Mesh(bodyShape(rich), createPaint(air, { ...bodyLook, uniforms: bodyUniforms })),
    // The blur is made first, so that it's drawn first and the glimpse of a real wing lies over it.
    new Mesh(fanShape(), fanMaterial(air, wingUniforms)),
    new Mesh(wingShape(air.quality), wingMaterial(air, wingUniforms)),
  ];
  const bird = new Group();
  bird.add(...parts);
  const group = new Group();
  group.add(bird);

  const angles = new Euler(0, 0, 0, 'YXZ');
  const head = new Quaternion();
  const back = new Quaternion();
  const about = new Matrix4().makeRotationY(Math.PI);

  const held = new Vector3();
  const headAt = new Vector3();
  let holding = false;
  const apply = (dt: number) => {
    group.position.copy(state.at);
    bird.position.copy(pose.offset);
    bird.quaternion.setFromEuler(angles.set(-pose.pitch.at, pose.yaw.at, pose.roll.at));
    bird.updateMatrix();

    head.setFromEuler(angles.set(-pose.headPitch.at, pose.yaw.at + pose.headYaw.at, pose.headRoll.at));
    back.copy(bird.quaternion).invert();
    head.premultiply(back);
    if (head.w < 0) head.set(-head.x, -head.y, -head.z, -head.w);
    bodyUniforms.uHead.value.set(head.x, head.y, head.z, head.w);

    const r = pose.asleep;
    // His head hangs in the air as if it were nailed there, and his neck makes up for whatever the body does.
    headAt.set(0, -0.004, 0.1).applyQuaternion(bird.quaternion).add(bird.position);
    const reach = bodyUniforms.uReach.value;
    if (!dt || !holding) held.copy(headAt);
    else held.lerp(headAt, 1 - Math.exp(-dt * mix(2.6, 30, Math.max(r, clamp(pose.fast.at)))));
    holding = true;
    reach.copy(held).sub(headAt);
    const strained = reach.length();
    if (strained > 1e-5) reach.multiplyScalar((0.0095 * Math.tanh(strained / 0.0095)) / strained);
    reach.applyQuaternion(back);
    bodyUniforms.uBlink.value = clamp(pose.blink.at) * (1 - r);
    bodyUniforms.uTongue.value = clamp(pose.tongue.at);
    bodyUniforms.uTail.value.set(pose.fan.at, pose.tailPitch.at, pose.tailYaw.at, 0);
    bodyUniforms.uTrail.value.set(pose.lagX.at, pose.lagY.at, 0);
    bodyUniforms.uRest.value = smooth(0.1, 1, r);
    bodyUniforms.uBreath.value = pose.breath;
    bodyUniforms.uFlash.value = clamp(pose.flash.at);
    bodyUniforms.uPerch.value.copy(bird.matrix).invert();
    if (pose.way < 0) bodyUniforms.uPerch.value.multiply(about);

    const slow = smooth(0.04, 0.42, r);
    wingUniforms.uWing.value.set(pose.beat, smooth(0.28, 0.88, r), slow, mix(1, 0.55, slow));
    wingUniforms.uSweep.value = clamp(pose.fast.at);
  };
  flight.step(0, state);
  apply(0);

  return {
    group,
    set({ at, velocity, face, rest }) {
      state.at.copy(at);
      state.velocity.copy(velocity);
      state.face.copy(face);
      state.rest = rest;
    },
    chirp: flight.chirp,
    step({ dt }: Frame) {
      flight.step(dt, state);
      apply(dt);
    },
    dispose() {
      for (const { geometry, material } of parts) {
        geometry.dispose();
        material.dispose();
      }
    },
  };
}
