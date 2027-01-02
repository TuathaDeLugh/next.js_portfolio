import { JOBS, PROJECTS, whenRead } from '../content/live';

/**
 * The whole forest on one sheet: every place, every camera pose, where the big things stand, where the guide sits and where the
 * animals live. Metres. y is up, and the floor is at 0. Everything is arranged round a tall open shaft at x = 0, z = 0.
 *
 * The camera never leaves the shaft, and nothing solid ever enters it. That's what keeps every flight clear of trunks and leaves.
 */
export const SHAFT = 6.6;
/** Plants keep their stems outside this, so that their leaves stay out of the shaft. */
export const VERGE = 9.4;

export interface Spot3 {
  x: number;
  y: number;
  z: number;
}

/** yaw 0 looks along -z, and grows to the left. */
export interface Pose extends Spot3 {
  yaw: number;
  pitch: number;
}

/** A place on screen, -1 to 1 across and up, and how many metres away. */
export interface Seat {
  x: number;
  y: number;
  away: number;
}

export type Side = 'left' | 'right' | 'across';

export interface StopAt {
  id: string;
  pose: Pose;
  /** Which side the words are on, on a wide screen. Everything worth looking at is on the other side. */
  words: Side;
  /** When the picture has to sit in an empty box of the page: which box, and what goes in it. The camera moves until it fits. */
  fit?: { slot: string; what: 'leaf' | 'rings'; which: number };
  /** Where the guide hovers. */
  seat: Seat;
}

export type PlaceId = 'home' | 'about' | 'work' | 'experience' | 'contact' | 'garden' | 'garden/plant' | 'lost' | `work/${string}`;

export interface PlaceAt {
  id: PlaceId;
  path: string;
  /** Height on the map, in metres: from, to. */
  height: [number, number];
  /** Dark words on pale mist, or pale words on dark. */
  ink: 'dark' | 'pale';
  /** 0 is dawn, 1 is night. */
  night: number;
  /** Mist per metre. */
  thick: number;
  stops: StopAt[];
}

/** A pose inside the shaft: looking along `yaw` from `back` metres behind the middle and `side` metres to the right of it. */
export const inside = (yaw: number, back: number, y: number, pitch = 0, side = 0): Pose => ({
  x: Math.sin(yaw) * back + Math.cos(yaw) * side,
  y,
  z: Math.cos(yaw) * back - Math.sin(yaw) * side,
  yaw,
  pitch,
});
/** A point seen along `yaw` from the middle of the shaft: metres ahead, to the right, and its height. */
export const outside = (yaw: number, ahead: number, right: number, y: number): Spot3 => ({
  x: -Math.sin(yaw) * ahead + Math.cos(yaw) * right,
  y,
  z: -Math.cos(yaw) * ahead - Math.sin(yaw) * right,
});

/** Which way each place looks out of the shaft. */
export const YAW = { home: 0, about: 2.3, work: 1.05, experience: -2.55, lost: -1.2, garden: -0.4 } as const;

export interface LeafAt extends Spot3 {
  id: string;
  /** It faces back along this, towards the middle of the shaft. */
  yaw: number;
  words: Side;
}
/** Each project's leaf: where its middle is and which way it faces. They wind down round the shaft, each lower than the last. */
const layLeaves = () =>
  PROJECTS.map(({ id }, i): LeafAt => {
    const yaw = YAW.work - i * 1.12;
    const y = 24 - (PROJECTS.length > 1 ? (i * 17) / (PROJECTS.length - 1) : 0);
    return { id, yaw, ...outside(yaw, 9, 0, y), words: i % 2 ? 'right' : 'left' };
  });
/** The size of the picture on a leaf, in metres across, and of the leaf round it. */
export const PRINT = { wide: 3, leafLong: 5.5, leafHigh: 3.5 } as const;

/** The fallen giant: the middle of its cut end, which faces back along `yaw`, and how thick it is. */
export const GIANT = { yaw: YAW.experience, ...outside(YAW.experience, 8.6, 0, 2.05), radius: 2.3, long: 26 } as const;

/** The great tree of /about: its trunk, and the bough that the seed pods hang from. */
export const GREAT = { ...outside(YAW.about, 14, 6.2, 0), radius: 1.5, top: 43 } as const;
export const BOUGH = { from: outside(YAW.about, 13, 5.2, 35.6), to: outside(YAW.about, 9.2, -8.5, 36.4), radius: 0.34 } as const;
/** How far from the eye the pods and the night flowers hang, which puts them just outside the shaft. Their place on screen comes from the page. */
export const PODS_AWAY = 11.8;
export const FLOWERS_AWAY = 8.6;
/** The twig the guide sleeps on at night. */
export const PERCH = outside(YAW.home, 7.2, 3.3, 49.3);

const leafStop = (leaf: LeafAt, i: number): StopAt => ({
  id: leaf.id,
  pose: inside(leaf.yaw, -2, leaf.y),
  words: leaf.words,
  fit: { slot: `leaf-${leaf.id}`, what: 'leaf', which: i },
  seat: { x: leaf.words === 'left' ? 0.02 : -0.06, y: -0.66, away: 3.6 },
});
/** Which way the jaguar's stop looks, below the last leaf. */
const lowYaw = () => LEAVES[LEAVES.length - 1].yaw - 0.95;

const layPages = (): PlaceAt[] => [
  {
    id: 'home',
    path: '/',
    height: [52, 46],
    ink: 'dark',
    night: 0,
    thick: 0.011,
    stops: [
      { id: 'hello', pose: inside(YAW.home, 5, 53, -0.035), words: 'left', seat: { x: 0.12, y: -0.18, away: 3.4 } },
      { id: 'selected', pose: inside(YAW.home + 0.14, 4.5, 49.6, -0.05), words: 'left', seat: { x: 0.3, y: 0.3, away: 3.6 } },
      { id: 'onward', pose: inside(YAW.home + 0.34, 4, 46.2, -0.04), words: 'left', seat: { x: 0.16, y: -0.1, away: 3.4 } },
    ],
  },
  {
    id: 'about',
    path: '/about',
    height: [38, 30],
    ink: 'dark',
    night: 0,
    thick: 0.032,
    stops: [
      { id: 'who', pose: inside(YAW.about + 0.1, 1.2, 38.4, 0), words: 'left', seat: { x: 0.14, y: 0.34, away: 3.4 } },
      { id: 'does', pose: inside(YAW.about - 0.3, 4.6, 36, 0.03), words: 'left', seat: { x: 0.2, y: -0.42, away: 3.4 } },
      { id: 'skills', pose: inside(YAW.about, 4.6, 33.6, 0.02), words: 'across', seat: { x: 0.72, y: 0.62, away: 4 } },
      { id: 'how', pose: inside(YAW.about + 0.42, 0.6, 30.6, 0.02), words: 'left', seat: { x: 0.18, y: 0.3, away: 3.4 } },
    ],
  },
  {
    id: 'work',
    path: '/work',
    height: [24, 3],
    ink: 'pale',
    night: 0,
    thick: 0.04,
    stops: [...LEAVES.map(leafStop), { id: 'smaller', pose: inside(lowYaw(), 4.6, 3, -0.02), words: 'left', seat: { x: 0.24, y: 0.36, away: 3.6 } }],
  },
  {
    id: 'experience',
    path: '/experience',
    height: [1.5, 1.5],
    ink: 'pale',
    night: 0,
    thick: 0.042,
    stops: ['rings', ...JOBS.map((j) => j.id), 'education'].map((id) => ({
      id,
      pose: inside(YAW.experience, -2, 1.5),
      words: 'left',
      fit: { slot: 'rings', what: 'rings', which: 0 },
      seat: { x: -0.02, y: 0.56, away: 3.6 },
    })),
  },
  {
    id: 'contact',
    path: '/contact',
    height: [50, 50],
    ink: 'pale',
    night: 1,
    thick: 0.011,
    stops: [{ id: 'write', pose: inside(YAW.home, -1, 50.5, 0.05), words: 'left', seat: { x: 0.84, y: -0.52, away: 4.2 } }],
  },
  {
    id: 'garden',
    path: '/garden',
    height: [3, 3],
    ink: 'pale',
    night: 0,
    thick: 0.034,
    stops: [
      { id: 'commits', pose: inside(YAW.garden + 0.22, 0, 3, -0.16), words: 'left', seat: { x: 0.3, y: 0.34, away: 3.6 } },
    ],
  },
  {
    id: 'garden/plant',
    path: '/garden/plant',
    height: [1.6, 1.6],
    ink: 'pale',
    night: 0,
    thick: 0.034,
    stops: [
      { id: 'flowers', pose: inside(YAW.garden + 0.22, -1.6, 1.6, -0.09), words: 'left', seat: { x: 0.24, y: 0.4, away: 3.6 } },
    ],
  },
  {
    id: 'lost',
    path: '',
    height: [28, 28],
    ink: 'dark',
    night: 0,
    thick: 0.16,
    stops: [{ id: 'lost', pose: inside(YAW.lost, 3, 34, 0), words: 'left', seat: { x: 0.34, y: 0.02, away: 3 } }],
  },
];

/** A place of its own for each project, close beside its leaf on the same spot where /work shows it. Its corner, with a plant and an animal of its own, is to the right of the leaf. */
const layRoom = (leaf: LeafAt, i: number): PlaceAt => {
  const way = leaf.words === 'left' ? 1 : -1;
  return {
    id: `work/${leaf.id}`,
    path: `/work/${leaf.id}`,
    height: [leaf.y, leaf.y],
    ink: 'pale',
    night: 0,
    thick: 0.045,
    stops: [
      { id: 'top', pose: inside(leaf.yaw, -3.5, leaf.y), words: leaf.words, fit: { slot: 'leaf', what: 'leaf', which: i }, seat: { x: -0.04 * way, y: -0.7, away: 3.2 } },
      { id: 'story', pose: inside(leaf.yaw - 0.6, 0.4, leaf.y - 0.4, 0.01), words: 'left', seat: { x: 0.34, y: 0.34, away: 3.4 } },
      { id: 'next', pose: inside(leaf.yaw - 0.82, 2.4, leaf.y - 1, -0.03), words: 'left', seat: { x: 0.3, y: 0.1, away: 3.4 } },
    ],
  };
};

export type Species = 'macaws' | 'toucan' | 'sloth' | 'morphos' | 'frog' | 'jaguar' | 'ants';
/** Where an animal lives: the middle of it, and which way it faces (back along `yaw`, towards the shaft). Always on the side away from the words. */
export interface Home extends Spot3 {
  who: Species;
  yaw: number;
}
const home = (who: Species, yaw: number, ahead: number, right: number, y: number, turn = 0): Home => ({ who, yaw: yaw + turn, ...outside(yaw, ahead, right, y) });
/** Each project's corner gets the next of these. */
const CORNERS: Species[] = ['toucan', 'morphos', 'frog', 'frog', 'morphos'];
const layHomes = (): Home[] => [
  home('macaws', 0.12, 46, 2, 57.5),
  home('toucan', YAW.about + 0.1, 7.6, 3.1, 38.1, -0.5),
  home('sloth', YAW.about + 0.42, 8.1, 2.7, 31.5, -0.2),
  home('jaguar', lowYaw(), 8.3, 2.9, 3.1, -0.25),
  // On the same limb.
  home('ants', lowYaw(), 8.3, 2.9, 3.1, -0.25),
  ...LEAVES.map(layCorner),
];
/** The next leaf opens right below a corner. With many projects they come close together, and then whoever lives there moves up. */
const upBy = () => (LEAVES.length > 1 ? Math.min(2, Math.max(0, 4.25 - (LEAVES[0].y - LEAVES[1].y))) : 0);
const layCorner = (leaf: LeafAt, i: number) => home(CORNERS[i % CORNERS.length], leaf.yaw - 0.6, 8.2, 2.7, leaf.y + upBy() - (CORNERS[i % CORNERS.length] === 'morphos' ? -0.1 : 0.5), -0.3);
/** Who lives in a project's corner. */
export const cornerHome = (i: number) => HOMES[HOMES.length - LEAVES.length + i];

export let LEAVES: readonly LeafAt[] = [];
export let PLACES: readonly PlaceAt[] = [];
export let HOMES: readonly Home[] = [];
// The owner can add projects and jobs, so the map is drawn again whenever they change.
whenRead(() => {
  LEAVES = layLeaves();
  PLACES = [...layPages(), ...LEAVES.map(layRoom)];
  HOMES = layHomes();
});

/** The way each project's corner lies from the middle of the shaft. */
export const cornerYaw = (i: number) => LEAVES[i].yaw - 0.9;
export const placeOf = (id: string) => PLACES.find((p) => p.id === id) ?? PLACES.find((p) => p.id === 'lost')!;
/** The place an address belongs to. */
export const placeAt = (path: string) => PLACES.find((p) => p.path && p.path === (path.replace(/\/+$/, '') || '/')) ?? placeOf('lost');
