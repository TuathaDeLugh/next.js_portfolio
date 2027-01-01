import type { Pose, Spot3 } from './places';

/** Where each stop on the page holds still, in pixels of scroll. */
export interface Hold {
  from: number;
  to: number;
}

/** Position on the page: 2 means parked at the third stop, 2.5 means halfway to the fourth. */
export function routeAt(scroll: number, holds: readonly Hold[]): number {
  for (let i = 0; i < holds.length; i++) {
    if (scroll <= holds[i].to + 1) {
      if (i === 0 || scroll >= holds[i].from - 1) return i;
      const left = holds[i - 1].to;
      return i - 1 + (scroll - left) / (holds[i].from - left);
    }
  }
  return Math.max(0, holds.length - 1);
}

/** How far a stop is from being in place: 1 is a screen away below, 0 is here, -1 is a screen past. */
export function approach(scroll: number, hold: Hold, screen: number): number {
  // Browsers round scroll positions, so being a pixel off still counts as here.
  if (scroll > hold.from - 1.5 && scroll < hold.to + 1.5) return 0;
  if (scroll < hold.from) return Math.min(1, (hold.from - scroll) / screen);
  return Math.max(-1, (hold.to - scroll) / screen);
}

/** The screen and the lens. */
export interface Lens {
  width: number;
  height: number;
  /** Degrees, from top to bottom. */
  fov: number;
}
/** A tall screen gets a wider lens, or it would look through a keyhole. */
export const lensFor = (width: number, height: number): Lens => ({ width, height, fov: height > width ? 56 : 42 });
/** Pixels that one metre takes up one metre away. */
export const focal = ({ height, fov }: Lens) => height / 2 / Math.tan((fov * Math.PI) / 360);

/** A box on the page while its stop is parked, in pixels: its middle and its size. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ahead = (yaw: number, pitch: number): Spot3 => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
const rightOf = (yaw: number): Spot3 => ({ x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) });
const upOf = (yaw: number, pitch: number): Spot3 => ({ x: Math.sin(yaw) * Math.sin(pitch), y: Math.cos(pitch), z: Math.cos(yaw) * Math.sin(pitch) });

/** Where the camera has to stand, looking along `yaw`, for something `wide` metres across at `at` to fill a box. It looks straight at it, so nothing is skewed. */
export function fitPose(at: Spot3 & { yaw: number }, wide: number, box: Box, lens: Lens): Pose {
  const f = focal(lens);
  const away = (wide * f) / box.width;
  const x = ((box.x - lens.width / 2) * away) / f;
  const y = ((lens.height / 2 - box.y) * away) / f;
  const front = ahead(at.yaw, 0);
  const right = rightOf(at.yaw);
  return { x: at.x - front.x * away - right.x * x, y: at.y - y, z: at.z - front.z * away - right.z * x, yaw: at.yaw, pitch: 0 };
}

/** The point `away` metres from the eye that shows at a place on screen, in pixels. */
export function pointAt(pose: Pose, px: number, py: number, away: number, lens: Lens): Spot3 {
  const f = focal(lens);
  const x = ((px - lens.width / 2) * away) / f;
  const y = ((lens.height / 2 - py) * away) / f;
  const front = ahead(pose.yaw, pose.pitch);
  const right = rightOf(pose.yaw);
  const up = upOf(pose.yaw, pose.pitch);
  return { x: pose.x + front.x * away + right.x * x + up.x * y, y: pose.y + front.y * away + up.y * y, z: pose.z + front.z * away + right.z * x + up.z * y };
}

/** Where a point shows on screen, in pixels, and how far in front of the eye it is. */
export function project(pose: Pose, { x, y, z }: Spot3, lens: Lens) {
  const d = { x: x - pose.x, y: y - pose.y, z: z - pose.z };
  const dot = (a: Spot3) => a.x * d.x + a.y * d.y + a.z * d.z;
  const away = dot(ahead(pose.yaw, pose.pitch));
  const f = focal(lens) / Math.max(1e-4, away);
  return { x: lens.width / 2 + dot(rightOf(pose.yaw)) * f, y: lens.height / 2 - dot(upOf(pose.yaw, pose.pitch)) * f, away };
}

const ease = (s: number) => s * s * (3 - 2 * s);
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The camera between two stops of one page, `k` from 0 to 1. It looks a little where it's going. */
export function between(a: Pose, b: Pose, k: number): Pose {
  const s = Math.min(1, Math.max(0, k));
  const e = ease(s);
  const steep = Math.max(-0.3, Math.min(0.3, (b.y - a.y) * 0.035));
  return {
    x: a.x + (b.x - a.x) * e,
    y: a.y + (b.y - a.y) * e,
    z: a.z + (b.z - a.z) * e,
    yaw: a.yaw + turnTo(a.yaw, b.yaw) * e,
    pitch: a.pitch + (b.pitch - a.pitch) * e + steep * Math.sin(Math.PI * s) ** 2,
  };
}
