import { turnTo } from './journey';
import { type Pose, SHAFT, type Spot3 } from './places';

/** How close to the trunks the camera may come: it stays this far inside the shaft. */
const INSIDE = SHAFT - 0.4;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Keeps a point inside the shaft, bending its way gently along the wall instead of stopping dead at it. */
export function keepInside<T extends Spot3>(p: T): T {
  const r = Math.hypot(p.x, p.z);
  const soft = INSIDE - 1;
  if (r <= soft) return p;
  const held = soft + 1 - Math.exp(-(r - soft));
  return { ...p, x: (p.x / r) * held, z: (p.z / r) * held };
}

/** Seconds from one place to another: long enough to feel the distance, short enough that nobody waits. */
export function secondsFor(a: Pose, b: Pose) {
  const far = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  return Math.min(2.5, Math.max(1.2, 1.12 + far * 0.026 + Math.abs(turnTo(a.yaw, b.yaw)) * 0.14));
}

/** Gets going quickly and comes in softly. Still at both ends. */
export function pace(k: number) {
  const t = Math.min(1, Math.max(0, k));
  const u = 1 - (1 - t) ** 1.45;
  return u * u * u * (u * (6 * u - 15) + 10);
}

export interface Flight {
  from: Pose;
  /** How fast each part of the pose was changing at the start, per second. */
  speed: Pose;
  seconds: number;
}

/**
 * Where the camera is, `time` seconds into a flight that ends at `to`. `to` may move while it's under way.
 *
 * The path is a single Bézier curve. Its four corners all lie inside the shaft, and such a curve never leaves the space between its corners, so
 * it can't touch a trunk. Whatever speed the camera had at the start is carried along and dies away, so a change of mind is a turn and not a jolt.
 */
export function flightAt({ from, speed, seconds }: Flight, to: Pose, time: number): Pose & { roll: number } {
  const t = Math.min(seconds, Math.max(0, time));
  const s = pace(t / seconds);
  const drop = to.y - from.y;
  const far = Math.hypot(to.x - from.x, drop, to.z - from.z);
  // A long way leads through the middle of the shaft. Neighbours are reached directly.
  const middle = Math.min(1, Math.max(0, (Math.abs(drop) - 5) / 12));
  const pull = lerp(1, 0.25, middle);
  const a = { x: lerp(lerp(from.x, to.x, 1 / 3), from.x * pull, middle), y: from.y + drop * lerp(1 / 3, 0.26, middle), z: lerp(lerp(from.z, to.z, 1 / 3), from.z * pull, middle) };
  const b = { x: lerp(lerp(from.x, to.x, 2 / 3), to.x * pull, middle), y: to.y - drop * lerp(1 / 3, 0.26, middle), z: lerp(lerp(from.z, to.z, 2 / 3), to.z * pull, middle) };
  const r = 1 - s;
  const on = (p0: number, p1: number, p2: number, p3: number) => r * r * r * p0 + 3 * r * r * s * p1 + 3 * r * s * s * p2 + s * s * s * p3;

  const short = Math.min(seconds, 0.9);
  const carry = t < short ? t * (1 - t / short) ** 2 : 0;
  // It looks a little where it's going, most of all on a long way down.
  const dive = Math.max(-0.55, Math.min(0.42, (drop / Math.max(6, far)) * Math.min(1, far / 26) * 0.6));
  const arch = Math.sin(Math.PI * s) ** 2;
  const round = turnTo(from.yaw, to.yaw);
  const p = {
    x: on(from.x, a.x, b.x, to.x) + speed.x * carry,
    y: on(from.y, a.y, b.y, to.y) + speed.y * carry,
    z: on(from.z, a.z, b.z, to.z) + speed.z * carry,
  };
  // Poses on the page may stand near the edge, so the wall only counts once it's under way.
  const held = keepInside(p);
  const k = Math.min(1, arch * 4);
  return {
    x: lerp(p.x, held.x, k),
    y: p.y,
    z: lerp(p.z, held.z, k),
    yaw: from.yaw + round * s + speed.yaw * carry,
    pitch: lerp(from.pitch, to.pitch, s) + dive * arch + speed.pitch * carry,
    roll: -round * arch * 0.05,
  };
}
