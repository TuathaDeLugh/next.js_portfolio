import type { Vector3 } from 'three';

// Everything made of wood. The makers are in ./timber: pictures of leaves and bark, the shapes of crowns, and how they're drawn.
export { createBough, createLianas, twigs } from './timber/bough';
export { createCrowns } from './timber/crown';
export { painted, paintJobs } from './timber/pictures';
export { barkOf, createTrunks, trunkAt, youngCrown } from './timber/trunk';

/** 0 is for right beside the eye, 1 for the middle distance, 2 for far off in the mist. */
export type Detail = 0 | 1 | 2;

export interface TrunkItem {
  x: number;
  z: number;
  /** Thickness at breast height, from the middle to the bark. */
  radius: number;
  height: number;
  turn: number;
  /** 0 to 1: how far the plank buttresses run out. */
  buttress: number;
  /** Metres it drifts sideways for each metre it climbs, towards `turn`. */
  lean?: number;
  /** Whether its top is taken care of. A trunk with buttresses and no top grows a small crown of its own. */
  topped?: boolean;
}

export interface CrownItem {
  /** The middle of its base, where the trunk ends. */
  at: readonly [number, number, number];
  radius: number;
  /** The same as its trunk's, so that the bark goes on from one to the other. */
  turn: number;
  /** -1 to 1: towards blue, or towards yellow. Beyond 1 its young leaves are bronze, and 2 is as far as that goes. */
  hue: number;
  /** 0.7 to 1.3. */
  value: number;
  /** Which sort of tree: 0 kapok, 1 Dipteryx, both of them emergents, and 2 to 5 for the closed canopy. Young trees have two sorts of their own. */
  shape: number;
  /** A young tree, which has a small thin crown. All the crowns that are made together are either young or not. */
  young?: boolean;
  /** How high it is for its width. */
  tall?: number;
  /** How thick the trunk is where the crown begins, in metres, and its bark (0 furrowed, 1 smooth), so that one goes on into the other. */
  stem?: number;
  bark?: number;
}

export interface LianaItem {
  from: Vector3;
  to: Vector3;
  /** How far it hangs below a straight line, in metres. */
  sag: number;
  radius: number;
}

export interface BoughOptions {
  /** 0 to 1: how much moss lies along the top. */
  moss?: number;
  /** Wisps of moss hanging below, for each metre. */
  wisps?: number;
  /** Its thickness at the end, as a part of `radius`. */
  end?: number;
  seed?: number;
}
