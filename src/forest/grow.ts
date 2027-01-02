import { CatmullRomCurve3, Group, type Mesh, type Object3D, type PerspectiveCamera, Quaternion, Sphere, Vector3 } from 'three';
import { GROWTH } from '../content/garden';
import { JOBS, PROJECTS } from '../content/live';
import { createAnts } from './animals/ants';
import { createFrog } from './animals/frog';
import { antRoad, createJaguar, TRUNK } from './animals/jaguar';
import { createCloseBy, createMacaws } from './animals/macaws';
import { createMorphos } from './animals/morphos';
import { createSloth, STEM } from './animals/sloth';
import { createToucan } from './animals/toucan';
import { createFlowers, type Flowers } from './flowers';
import { createFoliage, type Kind, type Planting, shapeOf } from './foliage';
import { createGiant, type Giant } from './giant';
import { type Air, clamp, createRandom, type Creature, type Frame, mix, smooth } from './kit';
import { createLeaf, type Leaf, sweeps } from './leaf';
import { createShafts } from './motes';
import { BOUGH, cornerHome, cornerYaw, GIANT, GREAT, HOMES, type Home, LEAVES, outside, PERCH, type PlaceId, placeOf, PRINT, SHAFT, YAW } from './places';
import { BROMELIAD, bromeliad } from './plants/bromeliad';
import { CACAO, CACAO_LEAF, pods as cacaoPods } from './plants/cacao';
import { HAND, STONE, TWIGS, WINDFALL } from './plants/debris';
import { FERN, CROZIER, rosette, treeFern } from './plants/fern';
import { aim, FIG, fig } from './plants/fig';
import { createGround, floorAt, lay, layRoot, LITTER, MUSHROOM, ROOT, SEEDLING, type Thing, waterAt } from './plants/floor';
import { ownPlants, visitorsPlants } from './plants/garden';
import { BRACKET, bracket, CUPS } from './plants/fungi';
import { HELICONIA, HELICONIA_FLOWER, heliconia } from './plants/heliconia';
import { HOTLIPS } from './plants/hotlips';
import { climber, MONSTERA } from './plants/monstera';
import { BEARD, MOSS, SELAGINELLA } from './plants/moss';
import { ORCHID } from './plants/orchid';
import { FAN, HEART, PALM } from './plants/palm';
import { passion, PASSION_FLOWER, PASSION_LEAF } from './plants/passion';
import { creeper, PHILODENDRON } from './plants/philodendron';
import { createStream, WATER } from './plants/stream';
import { strangler } from './plants/strangler';
import { createStems, type Stem } from './plants/wood';
import { createPods, type Pods } from './pods';
import { orderSculptures } from './sculptures';
import { barkOf, createBough, createCrowns, createLianas, createTrunks, type CrownItem, type Detail, type LianaItem, painted, paintJobs, trunkAt, type TrunkItem, twigs, youngCrown } from './trees';

/** Parts of the forest that are grown when somebody is about to see them. `trees` is always there. */
export type Zone = 'trees' | 'crown' | 'under' | 'floor';
/** What has to stand before a place can be seen. From high up on /work the floor is lost in the mist, so nobody waits for it there. */
export function zonesFor(id: PlaceId, stop = 0): Zone[] {
  if (id === 'home' || id === 'contact') return ['trees'];
  if (id === 'about') return ['trees', 'crown'];
  if (id === 'experience' || id.startsWith('garden')) return ['trees', 'floor'];
  if (id === 'work') return (placeOf(id).stops[stop]?.pose.y ?? 0) > 18 ? ['trees', 'under'] : ['trees', 'under', 'floor'];
  return ['trees', 'under'];
}

/** Something in the forest, and the ball it fits in, so it's only drawn and moved when it can be seen. */
export interface Item {
  object: Object3D;
  ball: Sphere;
  step?(frame: Frame): void;
  /** Its animal, and the group that stands at its home. */
  creature?: Creature;
  /** How high it reaches, where that isn't the top of its ball. */
  top?: number;
  zone: Zone;
}

/** The year with its fraction: the middle of 2024 is 2024.5. */
export const yearOf = (date: Date) => {
  const year = date.getUTCFullYear();
  return year + (date.getTime() - Date.UTC(year, 0, 1)) / (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1));
};

const UP = new Vector3(0, 1, 0);
const v3 = ({ x, y, z }: { x: number; y: number; z: number }) => new Vector3(x, y, z);
const list = ({ x, y, z }: { x: number; y: number; z: number }) => [x, y, z] as const;

/** Where the trees stand. Plain numbers, so it can be checked without drawing anything. */
export function treeMap(small: boolean) {
  const random = createRandom(2027);
  const trunks: (TrunkItem & { far: number; crown: CrownItem | null })[] = [];
  const great = v3(GREAT);
  const log = outside(GIANT.yaw, 1, 0, 0);
  const taken: [number, number, number][] = [];
  const free = (x: number, z: number, room: number) => taken.every(([a, b, r]) => Math.hypot(a - x, b - z) > r + room);

  /** The giants that stand out above the rest. They're put where the opening picture needs them: ahead, to the right, how high, how wide. */
  const giants = [
    [33, 15.5, 47.5, 11.5],
    [58, 1, 45.5, 10],
    [84, 37, 47, 11],
    [104, 12, 46, 10.5],
    [70, -31, 46.5, 11],
    [47, 41, 45, 9.5],
    [122, -18, 46, 11],
    [41, -27, 44, 9],
  ] as const;
  for (const [i, [ahead, right, high, wide]] of giants.entries()) {
    const { x, z } = outside(YAW.home + 0.1, ahead, right, 0);
    const turn = random() * 6.28;
    const trunk = { x, z, radius: random.between(0.95, 1.3), height: high, turn, buttress: random.between(0.7, 1), lean: 0.012 };
    taken.push([x, z, 5]);
    trunks.push({ ...trunk, far: Math.hypot(x, z), crown: { at: list(atTop(trunk)), radius: wide, turn, hue: random.between(-0.2, 0.3), value: random.between(0.95, 1.1), shape: i % 3 === 1 ? 1 : 0 } });
  }
  {
    const trunk = { x: great.x, z: great.z, radius: GREAT.radius, height: 41, turn: 1.2, buttress: 1, lean: 0 };
    taken.push([great.x, great.z, 6]);
    trunks.push({ ...trunk, far: Math.hypot(great.x, great.z), crown: { at: list(atTop(trunk)), radius: 8.5, turn: 1.2, hue: 0.1, value: 1, shape: 2 } });
  }
  function atTop(t: TrunkItem) {
    return trunkAt(t, t.height).at;
  }
  // The rest stand about as far apart as their crowns are wide, and further off only the crowns are worth growing.
  const most = small ? 95 : 128;
  for (let i = 0; i < 9000; i++) {
    const far = Math.sqrt(random()) * most;
    const way = random() * Math.PI * 2;
    const [x, z] = [Math.cos(way) * far, Math.sin(way) * far];
    const wide = random.between(5.6, 8.6) * mix(0.9, 1.15, smooth(30, 90, far));
    const radius = random.between(0.28, 0.62);
    const room = wide * 0.66;
    // Trunks stay well out of the shaft, and crowns stay at its edge.
    if (far < SHAFT + 5.4 + radius || far < SHAFT + wide * 0.97 || !free(x, z, room)) continue;
    // Nobody grows through the fallen giant.
    const along = (x * log.x + z * log.z) / Math.hypot(log.x, log.z);
    const beside = Math.abs(x * log.z - z * log.x) / Math.hypot(log.x, log.z);
    if (along > 4 && along < 40 && beside < 4.4) continue;
    taken.push([x, z, room]);
    const trunk = { x, z, radius, height: random.between(33.5, 38), turn: random() * 6.28, buttress: random() < 0.35 ? random.between(0.3, 0.9) : random.between(0, 0.2), lean: random.between(0, 0.03) };
    trunks.push({ ...trunk, far, crown: { at: list(atTop(trunk)), radius: wide, turn: random() * 6.28, hue: random.between(-0.45, 0.6), value: random.between(0.84, 1.16), shape: 1 } });
  }
  // Young trees between them, which never reach the light. They give the understorey its uprights.
  const slim: (TrunkItem & { far: number; crown: CrownItem | null })[] = [];
  for (let i = 0; i < 900 && slim.length < (small ? 26 : 52); i++) {
    const far = random.between(SHAFT + 3.6, 34);
    const way = random() * Math.PI * 2;
    const [x, z] = [Math.cos(way) * far, Math.sin(way) * far];
    if (!taken.every(([a, b]) => Math.hypot(a - x, b - z) > 2.2)) continue;
    const along = (x * log.x + z * log.z) / Math.hypot(log.x, log.z);
    if (along > 4 && along < 40 && Math.abs(x * log.z - z * log.x) / Math.hypot(log.x, log.z) < 3.6) continue;
    taken.push([x, z, 0.5]);
    slim.push({ x, z, far, radius: random.between(0.09, 0.2), height: random.between(18, 33), turn: random() * 6.28, buttress: 0, lean: random.between(0, 0.02), topped: true, crown: null });
  }
  for (const all of [trunks, slim])
    for (const t of all) {
      const { x, z } = aside(t);
      if (x === t.x && z === t.z) continue;
      if (t.crown) t.crown = { ...t.crown, at: [t.crown.at[0] + x - t.x, t.crown.at[1], t.crown.at[2] + z - t.z] };
      Object.assign(t, { x, z, far: Math.hypot(x, z) });
    }
  shapeCrowns(trunks, slim);
  // Nearest first, so what stands behind something else is never painted.
  return { trunks: trunks.sort((a, b) => a.far - b.far), slim: slim.sort((a, b) => a.far - b.far) };
}

type Standing = TrunkItem & { far: number; crown: CrownItem | null };
/** The tree that the guide's limb grows out of. It has broken through the canopy beside the opening picture. */
const hostOf = (trunks: readonly Standing[]) => {
  const { x, z } = outside(YAW.home, 7.5, 14, 0);
  return trunks.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b));
};
/** Gives every tree its top. The crowns of the canopy grow until they almost touch and keep a gap between them, as real ones do, and young trees get a thin one of their own. */
function shapeCrowns(trunks: Standing[], slim: Standing[]) {
  const random = createRandom(52);
  const host = hostOf(trunks);
  Object.assign(host, { height: 42.5, radius: 0.78, buttress: 0.9 });
  host.crown = { ...host.crown!, at: list(trunkAt(host, host.height).at), radius: 6.7, turn: host.turn, shape: 1, tall: 1.05 };
  const canopy = trunks.filter((t) => t.height < 40);
  const sizes = canopy.map(({ crown }) => ({ most: crown!.radius * 1.35, now: 3.1, at: crown!.at }));
  const tallOnes = trunks.filter((t) => t.height >= 40).map(({ crown }) => crown!);
  for (let more = true; more; ) {
    more = false;
    for (const one of sizes) {
      const next = one.now + 0.14;
      if (next > one.most || sizes.some((o) => o !== one && Math.hypot(o.at[0] - one.at[0], o.at[2] - one.at[2]) < (o.now + next) * 0.95)) continue;
      // Under a giant there's room below its limbs, but not beside its crown.
      if (tallOnes.some((o) => o.at[1] < 44 && Math.hypot(o.at[0] - one.at[0], o.at[2] - one.at[2]) < o.radius * 0.72 + next)) continue;
      one.now = next;
      more = true;
    }
  }
  canopy.forEach((t, i) => {
    const wide = t.crown!.radius;
    const chance = random();
    // A few flush with young bronze leaves.
    const flush = t.far > 30 && random() < 0.03;
    t.crown = { ...t.crown!, radius: sizes[i].now, turn: t.turn, shape: 2 + Math.floor(random() * 3.999), tall: Math.sqrt(wide / sizes[i].now) * mix(0.98, 1.4, chance), hue: flush ? 1.5 + random() * 0.4 : t.crown!.hue };
  });
  for (const t of trunks) Object.assign(t, { topped: true, crown: { ...t.crown!, stem: trunkAt(t, t.height).radius, bark: barkOf(t.turn, t.x) } });

  // Things that a young crown mustn't grow into: the projects' leaves, the animals, and the bough with the pods.
  const [from, to] = [v3(BOUGH.from), v3(BOUGH.to)];
  const kept = [...LEAVES.map((l) => ({ at: v3(l), room: 3.5 })), ...HOMES.filter((h) => h.who !== 'macaws').map((h) => ({ at: v3(h), room: 2.6 })), ...[0, 0.25, 0.5, 0.75, 1].map((k) => ({ at: from.clone().lerp(to, k), room: 2.8 }))];
  const everyone = [...trunks, ...slim];
  for (const t of slim) {
    const room = everyone.reduce((least, o) => (o === t ? least : Math.min(least, Math.hypot(o.x - t.x, o.z - t.z) - o.radius)), 9);
    const wide = Math.min(1.6 + t.radius * 4, t.far - SHAFT - 0.3, Math.max(1.3, room * 0.95));
    for (let tries = 0; tries < 12; tries++) {
      const crown = youngCrown(t, wide);
      const middle = new Vector3(...crown.at).add(new Vector3(0, wide * crown.tall * 0.6, 0));
      if (kept.every(({ at, room }) => at.distanceTo(middle) > room + wide)) break;
      t.height += 1.3;
    }
    // It hasn't reached the crowns above it yet.
    for (const { crown } of trunks) if (Math.hypot(crown!.at[0] - t.x, crown!.at[2] - t.z) < crown!.radius + wide * 0.6) t.height = Math.min(t.height, crown!.at[1] - wide * 1.9);
    t.crown = youngCrown(t, wide);
  }
}

/** Whether a project's leaf passes through this point while it opens. */
const brushes = (x: number, y: number, z: number, room?: number, before?: boolean) =>
  LEAVES.some((leaf) => {
    const [dx, dy, dz] = [x - leaf.x, y - leaf.y, z - leaf.z];
    if (Math.abs(dy) > 6 || Math.abs(dx) > 7 || Math.abs(dz) > 7) return false;
    const [c, s] = [Math.cos(leaf.yaw), Math.sin(leaf.yaw)];
    return sweeps(leaf.words === 'left' ? 1 : -1, dx * c - dz * s, dy, dx * s + dz * c, room, before);
  });
/** Whether a leaf would open into this trunk, or into what climbs it. */
const inTheWay = (t: TrunkItem) =>
  LEAVES.some((leaf) => {
    if (Math.hypot(leaf.x - t.x, leaf.z - t.z) > 9) return false;
    for (let y = Math.max(0, leaf.y - 5); y < Math.min(t.height, leaf.y + 5); y += 0.25) {
      const { at, radius } = trunkAt(t, y);
      for (let i = 0; i < 9; i++) if (brushes(at.x + (i && Math.cos(i * 0.785) * (radius + 0.12)), y, at.z + (i && Math.sin(i * 0.785) * (radius + 0.12)), 0.15, true)) return true;
    }
    return false;
  });
/** A branch, lifted as far as it takes for the leaf below it to open. */
function lifted(branch: (lift: number) => Vector3[], radius: number) {
  for (let lift = 0; lift < 3; lift += 0.2) {
    const path = branch(lift);
    const curve = new CatmullRomCurve3(path, false, 'centripetal');
    const touches = curve.getPoints(30).some(({ x, y, z }) => [0, -radius - 0.2, radius + 0.1].some((off) => brushes(x, y + off, z, radius + 0.1)));
    if (!touches) return path;
  }
  return branch(0);
}
/** The same tree, a little further from the shaft if a leaf needs the room. */
function aside<T extends TrunkItem>(t: T): T {
  const far = Math.hypot(t.x, t.z);
  for (let off = 0; off < 4; off += 0.2) {
    const moved = { ...t, x: t.x * (1 + off / far), z: t.z * (1 + off / far) };
    if (!inTheWay(moved)) return moved;
  }
  return t;
}

/** Grows the forest, a little at a time so the page never stops answering. */
export function createGarden(air: Air, camera: PerspectiveCamera, small: boolean, onTimed?: (what: string, ms: number) => void) {
  const group = new Group();
  const items: Item[] = [];
  /** When the leaves and the bark can be drawn. The painting starts right away. */
  const ready = painted(air);
  const { trunks, slim } = treeMap(small);
  /** Fewer plants on a phone. */
  const some = (n: number) => Math.max(1, Math.round(n * (small ? 0.55 : 1)));
  const rich = air.quality === 'rich';
  /** More of something on a real graphics card. */
  const more = (n: number, other: number) => (rich ? n : some(other));

  const sculptures = typeof Worker === 'undefined' ? null : orderSculptures({ ...SEEDS, fine: air.quality === 'rich' });

  const leaves: Leaf[] = [];
  const own: { giant: Giant | null; pods: Pods | null; flowers: Flowers | null } = { giant: null, pods: null, flowers: null };
  let zone: Zone = 'trees';

  function add(object: Object3D, ball?: Sphere, extra: Partial<Item> = {}) {
    group.add(object);
    object.updateMatrixWorld(true);
    let around = ball;
    if (!around) {
      const mesh = object as Mesh;
      const own = mesh.geometry?.boundingSphere ?? (mesh.geometry?.computeBoundingSphere(), mesh.geometry?.boundingSphere);
      around = own ? own.clone().applyMatrix4(object.matrixWorld) : new Sphere(new Vector3(), 1e6);
    }
    const item: Item = { object, ball: around, zone, ...extra };
    items.push(item);
    return item;
  }

  // ---- plants, in beds that are drawn together ----

  const beds = new Map<string, { kind: Kind; detail: Detail; list: Planting[] }>();
  const names = new Map<Kind, number>();
  const point = new Vector3();
  /** The nearest any part of it comes to the middle of the shaft. */
  function reachOf(kind: Kind, detail: Detail, { at, turn, size }: Planting) {
    const corners = shapeOf(kind, detail, air.quality).getAttribute('position');
    const skip = Math.max(1, Math.floor(corners.count / 60));
    let near = Infinity;
    for (let i = 0; i < corners.count; i += skip) {
      point.fromBufferAttribute(corners, i).multiplyScalar(size).applyQuaternion(turn);
      near = Math.min(near, Math.hypot(point.x + at[0], point.z + at[2]));
      if (hides(point.x + at[0], point.y + at[1], point.z + at[2])) return 0;
    }
    return near;
  }
  /** How far the longest tip of a plant is from its foot. */
  const reachFrom = (kind: Kind) => {
    const { center, radius } = shapeOf(kind, 1, air.quality).boundingSphere!;
    return center.length() + radius;
  };
  /** Whether something at this spot would stand in front of the picture on a project's leaf, or in the way while it opens. */
  const hides = (x: number, y: number, z: number) =>
    brushes(x, y, z, 0) ||
    LEAVES.some((leaf) => {
      if (Math.abs(y - leaf.y) > PRINT.leafHigh / 2) return false;
      const ahead = (x * leaf.x + z * leaf.z) / Math.hypot(leaf.x, leaf.z);
      return ahead > 0 && ahead < 9.5 && Math.hypot(x, z) ** 2 - ahead ** 2 < (PRINT.wide * 0.78) ** 2;
    });
  /** Wind and a little more, so a gust doesn't blow a leaf into somebody's way. */
  const CLEAR = SHAFT + 0.35;
  function plant(kind: Kind, plantings: readonly Planting[], low = false) {
    for (const given of plantings) {
      let it = given;
      const far = Math.hypot(it.at[0], it.at[2]);
      // With a real graphics card, what counts is the nearest tip of it, for a palm leaf is four metres long.
      const near = rich ? far - 0.7 * reachFrom(kind) * it.size : far;
      const detail: Detail = near < (rich ? (low ? 9 : 10) : 12.5) ? (small ? 1 : 0) : near < (rich ? (low ? 14 : 16.5) : 20) ? 1 : 2;
      // What lies on the ground is lower than the camera ever comes.
      if (!low && far < CLEAR + 7) {
        // Nothing may reach into the shaft. What does is moved back, and left out if that isn't enough.
        for (let tries = 0; tries < 2; tries++) {
          const short = CLEAR - reachOf(kind, detail, it);
          if (short <= 0) break;
          const out = Math.hypot(it.at[0], it.at[2]) || 1;
          const k = 1 + (short + 0.05) / out;
          it = { ...it, at: [it.at[0] * k, it.at[1], it.at[2] * k] };
        }
        if (reachOf(kind, detail, it) < CLEAR || Math.hypot(it.at[0], it.at[2]) - far > 1.8) continue;
      }
      if (!names.has(kind)) names.set(kind, names.size);
      // Neighbours are drawn together: an eighth of the way round, and seven metres of height.
      const key = `${zone} ${names.get(kind)} ${detail} ${Math.floor(((Math.atan2(it.at[0], it.at[2]) / Math.PI + 1) / 2) * 7.999)} ${Math.floor(it.at[1] / 7)}`;
      const bed = beds.get(key);
      if (bed) bed.list.push(it);
      else beds.set(key, { kind, detail, list: [it] });
    }
  }
  function flush() {
    const far = ({ at }: Planting) => Math.hypot(at[0], at[2]);
    // Without a real graphics card, a draw call for three plants at the back isn't worth it.
    const jobs = [...beds.values()].filter(({ detail, list: all }) => rich || all.length > [1, 4, 12][detail]).map(({ kind, detail, list: all }) => () => void add(createFoliage(air, kind, detail, all.sort((a, b) => far(a) - far(b)))));
    beds.clear();
    for (const all of stems.values()) jobs.push(() => void add(createStems(air, all)));
    stems.clear();
    return jobs;
  }
  const stems = new Map<string, Stem[]>();
  /** Stems and roots that hold on to one tree. What stands together is drawn together. */
  function wood(all: readonly Stem[]) {
    for (const stem of all) {
      const { x, y, z } = stem.path[0];
      const key = `${zone} ${rich ? `${Math.floor(((Math.atan2(x, z) / Math.PI + 1) / 2) * 4.999)} ${Math.floor(y / 11)}` : 0}`;
      stems.set(key, [...(stems.get(key) ?? []), stem]);
    }
  }

  // ---- small helpers for arranging ----

  /** The trunks nearest to a spot, for something to climb or sit on. */
  const near = (x: number, z: number, n = 1) => [...trunks, ...slim].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, n);
  const xz = ({ x, z }: { x: number; z: number }) => [x, z, 6] as const;
  /** Which way somebody at the middle of the shaft is, seen from here. */
  const inward = (x: number, z: number) => Math.atan2(-x, -z);
  const bark = (t: TrunkItem, y: number, yaw: number) => {
    const { at, radius } = trunkAt(t, y);
    return new Vector3(at.x + Math.sin(yaw) * radius * 0.94, y, at.z + Math.cos(yaw) * radius * 0.94);
  };
  /** A Monstera up a trunk, from one height to another. */
  function climb(random: ReturnType<typeof createRandom>, t: TrunkItem, { from, high, count, size, around, turn = inward(t.x, t.z) }: { from: number; high: number; count: number; size: number; around: number; turn?: number }) {
    const top = Math.min(high, t.height - from - 1.5);
    if (top < 1) return;
    const made = climber(random, { trunk: (y) => trunkAt(t, y), from, high: top, count, size, around, turn, rich });
    plant(MONSTERA, made.leaves);
    wood(made.stems);
  }
  /** What lives on bark: one plant at a height, on the side that looks along `yaw`. */
  function perch(random: ReturnType<typeof createRandom>, t: TrunkItem, y: number, yaw: number, what: 'bromeliad' | 'fern' | 'orchid' | 'bracket', size = 1) {
    const at = bark(t, y, yaw);
    const out = new Vector3(Math.sin(yaw), 0.3, Math.cos(yaw));
    if (what === 'bromeliad') plant(BROMELIAD, bromeliad(random, { at: list(at), out, size: size * random.between(0.85, 1.25), young: 1, hue: random.between(-0.2, 0.5) }));
    else if (what === 'fern') plant(FERN, rosette(random, { at: list(at), count: 7, size: size * random.between(0.6, 0.95), rise: 0.1 }));
    else if (what === 'bracket') plant(BRACKET, [bracket(random, at, yaw, size)]);
    else orchid(random, at, out, size);
  }
  /** An orchid that leans out from `at`, with its flowers to the middle of the shaft. */
  const orchid = (random: ReturnType<typeof createRandom>, at: Vector3, out: Vector3, size = 1) => {
    const yaw = inward(at.x, at.z) + random.between(-0.4, 0.4);
    plant(ORCHID, [{ at: list(at), turn: aim(new Vector3(0, 1, 0).addScaledVector(out, 0.55), new Vector3(Math.sin(yaw), 0.1, Math.cos(yaw))), size: size * random.between(0.95, 1.2), hue: random.between(-0.05, 0.05), value: random.between(0.98, 1.1) }]);
  };
  /** Moss that hangs from the underside of a limb. */
  const beards = (random: ReturnType<typeof createRandom>, curve: CatmullRomCurve3, radius: number, count: number, size = 1) => {
    for (let i = 0; i < count; i++) {
      const at = curve.getPointAt(clamp((i + random()) / count, 0.02, 0.97)).add(new Vector3(0, -radius * 0.8, 0));
      plant(BEARD, [{ at: list(at), turn: new Quaternion().setFromAxisAngle(UP, random() * 6.28), size: size * random.between(0.6, 1.35), hue: random.between(-0.2, 0.3), value: random.between(0.88, 1.12) }]);
    }
  };
  /** A passion flower along a path, with its leaves towards the middle of the shaft. */
  const twine = (random: ReturnType<typeof createRandom>, path: readonly Vector3[], leaves: number, flowers: number, size = 1.3) => {
    const middle = path[path.length >> 1];
    const vine = passion(random, path, { facing: inward(middle.x, middle.z), leaves, flowers, size });
    wood(vine.stems);
    plant(PASSION_LEAF, vine.leaves);
    plant(PASSION_FLOWER, vine.flowers);
  };
  /** Every bit of it stays out of the shaft. */
  const clear = (path: readonly Vector3[]) =>
    path.every((p, i) => !i || [0, 0.25, 0.5, 0.75, 1].every((k) => point.lerpVectors(path[i - 1], p, k) && Math.hypot(point.x, point.z) > CLEAR && !hides(point.x, point.y, point.z)));
  /** A limb with leaves along it. */
  function limb(random: ReturnType<typeof createRandom>, points: Vector3[], radius: number, leafy: number, size = 1, end = 0.3) {
    const bough = createBough(air, points, radius, { seed: Math.floor(random() * 1000), end });
    add(bough);
    for (const t of twigs(random, points, some(leafy), radius, end)) plant(FIG, [{ ...t, size: t.size * size }]);
    return new CatmullRomCurve3([...points], false, 'centripetal');
  }
  /** A long thin branch of the nearest tree that can reach there, with its leaves in the light at its end. */
  function spray(random: ReturnType<typeof createRandom>, yaw: number, ahead: number, right: number, y: number, size = 1, twigsOn = 3) {
    const tip = v3(outside(yaw, ahead, right, y));
    for (const t of near(tip.x, tip.z, 9)) {
      if (t.height < y + 1 || Math.hypot(t.x - tip.x, t.z - tip.z) < 0.9) continue;
      const long = Math.hypot(t.x - tip.x, t.z - tip.z);
      const foot = y - long * random.between(0.12, 0.3);
      const from = trunkAt(t, foot).at;
      const edge = trunkAt(t, foot).radius;
      // It leaves the trunk sideways, as seen from the shaft, so that nobody looks at its foot head on. Then up, over, and down a little under the weight of the leaves.
      const way = inward(from.x, from.z);
      const aside = new Vector3(Math.cos(way), 0, -Math.sin(way));
      const sign = aside.dot(tip) - aside.dot(from) < 0 ? -1 : 1;
      const out = from.clone().addScaledVector(aside, sign * (edge + 0.16)).setY(foot + 0.12);
      const path = [from, out, from.clone().lerp(tip, 0.38).addScaledVector(aside, sign * (edge * 0.5 + 0.1)).setY(mix(foot, y, 0.6)), from.clone().lerp(tip, 0.74).setY(mix(foot, y, 1.02) + 0.05), tip];
      if (!clear(path)) continue;
      const thick = 0.016 + 0.0065 * long;
      wood([{ path, from: thick * 1.5, to: thick * 0.28, sort: 'root', pieces: rich ? 6 : 2, sides: rich ? 7 : 4, open: 0.75 }]);
      if (rich) {
        // Where it leaves the trunk, the bark swells round it.
        const curve = new CatmullRomCurve3(path);
        wood([{ path: [0, 0.35, 0.7, 1].map((k) => curve.getPointAt(Math.min(0.9, (edge * 0.35 + (edge * 0.65 + thick * 6) * k) / long))), from: Math.min(thick * 3.6, edge * 0.8), to: thick * 1.3, sort: 'root', pieces: 3, sides: 9, open: 0.75 }]);
      }
      const hue = random.between(-0.2, 0.3);
      for (const twig of twigs(random, path, rich ? 7 + Math.round(long * 1.1) : Math.max(1, twigsOn - 2), thick, 0.3)) plant(FIG, [{ ...twig, size: twig.size * size, hue: clamp(twig.hue * 0.5 + hue, -1, 1), age: random.between(0.15, 0.9) }]);
      plant(FIG, fig(random, { at: list(tip), along: tip.clone().sub(path[3]), size, twigs: rich ? 3 : 1, hue, value: random.between(0.9, 1.1) }));
      if (rich && random() < 0.4) beards(random, new CatmullRomCurve3(path), thick, 2, 0.6);
      return;
    }
  }
  function palm(random: ReturnType<typeof createRandom>, spot: { x: number; z: number }, y: number, kind: Kind, size: number, count = 11) {
    const at = aside({ ...spot, radius: size * 0.035 + 0.04, height: y, turn: 0, buttress: 0 });
    plant(kind, rosette(random, { at: [at.x, y, at.z], count: some(count), size, rise: kind === FAN ? 0.45 : 0.6 }));
    if (rich && kind === PALM) plant(HEART, [{ at: [at.x, y + 0.02, at.z], turn: new Quaternion().setFromAxisAngle(UP, random() * 6.28), size: size * 0.62, hue: random.between(-0.1, 0.2), value: 1 }]);
    return { x: at.x, z: at.z, radius: size * 0.035 + 0.04, height: y, turn: random() * 6.28, buttress: 0, lean: 0 } satisfies TrunkItem;
  }

  function fernTree(random: ReturnType<typeof createRandom>, x: number, z: number, high: number, size: number) {
    // As thick as it is, and as far as it leans.
    const at = aside({ x, z, radius: 0.07 * size + 0.03 * high, height: high + 1, turn: 0, buttress: 0 });
    const fern = treeFern(random, { foot: new Vector3(at.x, floorAt(at.x, at.z), at.z), high, size, count: some(13), lean: 0.03 });
    wood(rich ? fern.trunk : fern.trunk.slice(0, 1));
    plant(FERN, rich ? fern.fronds : fern.fronds.slice(0, some(13)));
    if (rich) plant(CROZIER, fern.rolled);
  }

  // ---- animals ----

  function settle(home: Home, creature: Creature, reach: number) {
    const place = new Group();
    place.position.set(home.x, home.y, home.z);
    place.rotation.y = home.yaw;
    place.add(creature.group);
    return add(place, new Sphere(new Vector3(home.x, home.y, home.z), reach), { creature, step: (f) => creature.step?.(f) });
  }
  /** The tree that an animal's branch grows out of. Trunks sway a little on their way up, so it's stood where it meets the branch. It leans out of the shaft if a leaf opens higher up. */
  function holding(home: Home, join: readonly [number, number, number], tree: Omit<TrunkItem, 'x' | 'z'>): TrunkItem {
    const meet = new Vector3(...join).applyAxisAngle(UP, home.yaw).add(v3(home));
    const stand = (way: Partial<TrunkItem>): TrunkItem => {
      const leaning = { ...tree, ...way };
      const { x, z } = meet.clone().sub(trunkAt({ ...leaning, x: 0, z: 0 }, home.y + join[1]).at);
      return { ...leaning, x, z };
    };
    const upright = stand({});
    if (!inTheWay(upright)) return upright;
    for (let lean = 0.01; lean < 0.2; lean += 0.01) {
      const t = stand({ lean, turn: Math.atan2(meet.z, meet.x) });
      if (!inTheWay(t)) return t;
    }
    return upright;
  }
  const turned = new Quaternion();
  /** Leaves on the branch an animal came with. */
  function dress(random: ReturnType<typeof createRandom>, home: Home, all: readonly { at: Vector3; out: Vector3 }[], size: number) {
    turned.setFromAxisAngle(UP, home.yaw);
    for (const { at, out } of all) {
      const from = at.clone().applyQuaternion(turned).add(v3(home));
      plant(FIG, fig(random, { at: list(from), along: out.clone().applyQuaternion(turned).normalize(), size, twigs: 1, hue: random.between(-0.2, 0.3) }));
    }
  }
  /** The nearest spot that isn't in the creek. */
  function ashore({ x, z }: { x: number; z: number }) {
    for (let off = 0; off < 3; off += 0.3)
      for (let i = 0; i < (off ? 12 : 1); i++) {
        const spot = { x: x + Math.cos(i * 0.5236) * off, z: z + Math.sin(i * 0.5236) * off };
        if (waterAt(spot.x, spot.z) < -0.06 && Math.hypot(spot.x, spot.z) > Math.min(8, Math.hypot(x, z))) return spot;
      }
    return { x, z };
  }
  /** Places on the floor that somebody has looked after: where, ahead and to the right, how large, and what. */
  function finds(random: ReturnType<typeof createRandom>, yaw: number, all: typeof EXPERIENCE) {
    for (const [what, ahead, right, size] of all) {
      const { x, z } = outside(yaw, ahead, right, 0);
      const at = [x, floorAt(x, z), z] as const;
      if (what === 'creeper') plant(PHILODENDRON, creeper(random, { at, facing: inward(x, z), count: 9, size, ground: floorAt }), true);
      else if (what === 'hotlips') plant(HOTLIPS, [{ at, turn: new Quaternion().setFromAxisAngle(UP, inward(x, z) + random.between(-0.3, 0.3)), size, hue: random.between(-0.2, 0.1), value: 1.05, age: 0.5 }]);
      else {
        const kind = { stone: STONE, moss: MOSS, lace: SELAGINELLA, cups: CUPS, windfall: WINDFALL, hand: HAND, mushroom: MUSHROOM }[what];
        const many = { stone: 1, moss: 4, lace: 5, cups: 1, windfall: 1, hand: 1, mushroom: 3 }[what];
        for (let i = 0; i < many; i++) {
          const [a, b] = [x + (i ? random.between(-0.45, 0.45) : 0) * size, z + (i ? random.between(-0.45, 0.45) : 0) * size];
          if (what !== 'stone' && waterAt(a, b) > -0.02) continue;
          plant(kind, [lay(random, { x: a, z: b, size: size * random.between(0.8, 1.15), ...(what === 'cups' && { yaw: inward(x, z) + 0.3 }) })], true);
        }
      }
    }
  }
  /** A cacao tree: a thin crooked stem with its pods right on the bark. */
  function cacaoTree(random: ReturnType<typeof createRandom>, yaw: number, ahead: number, right: number) {
    const { x, z } = outside(yaw, ahead, right, 0);
    const ground = floorAt(x, z);
    const bend = (y: number) => ({ at: new Vector3(x + 0.07 * Math.sin(y * 1.1), y, z + 0.06 * Math.sin(y * 1.7 + 1)), radius: 0.095 - 0.009 * y });
    const fork = ground + 4.1;
    const facing = inward(x, z);
    wood([{ path: Array.from({ length: 9 }, (_, i) => bend(mix(ground - 0.15, fork, i / 8)).at), from: 0.105, to: 0.062, sort: 'root', pieces: 3, sides: 12, open: 0.7 }]);
    plant(CACAO, cacaoPods(random, (y, way) => bend(y).at.add(new Vector3(Math.sin(way), 0, Math.cos(way)).multiplyScalar(bend(y).radius * 0.9)), { from: 0.9, to: 3.9, count: 13, facing }));
    /** Big leaves that hang to both sides of a twig. */
    const dress = (curve: CatmullRomCurve3, from: number, many: number) => {
      for (let j = 0; j < many; j++) {
        const t = mix(from, 1, (j + 0.5) / many);
        const go = curve.getTangentAt(t).setY(0).normalize().applyAxisAngle(UP, (j % 2 ? 1 : -1) * random.between(0.5, 1.15));
        const young = j > many - 3;
        go.y = young ? random.between(-2.2, -1.2) : random.between(-1.3, -0.25);
        // They turn to the light, which here comes from the open shaft.
        plant(CACAO_LEAF, [{ at: list(curve.getPointAt(t)), turn: aim(go, new Vector3(Math.sin(facing) * 0.9, 0.8, Math.cos(facing) * 0.9)), size: young ? 0.85 : random.between(1.15, 1.7), hue: random.between(-0.2, 0.3), value: random.between(0.9, 1.12), age: young ? random.between(0, 0.3) : random.between(0.35, 0.95) }]);
      }
    };
    // The stem ends in a fork of five, as it does on every cacao, and each of those forks again.
    for (let i = 0; i < 5; i++) {
      const way = facing + 0.5 + i * 1.257 + random.between(-0.2, 0.2);
      const out = new Vector3(Math.sin(way), 0, Math.cos(way));
      const long = random.between(1.4, 1.9);
      const reach = (from: Vector3, dir: Vector3, far: number, rise: number) => [0, 0.35, 0.7, 1].map((k) => from.clone().addScaledVector(dir, far * k).add(new Vector3(0, rise * (1.7 * k - 0.7 * k * k), 0)));
      const limb = reach(bend(fork - 0.02).at, out, long, 0.75);
      if (!clear(limb)) continue;
      wood([{ path: limb, from: 0.05, to: 0.009, sort: 'root', pieces: 4, sides: 8, open: 0.7 }]);
      const curve = new CatmullRomCurve3(limb);
      dress(curve, 0.28, 15);
      for (const side of [-1, 1]) {
        const twig = reach(curve.getPointAt(0.42 + side * 0.07), out.clone().applyAxisAngle(UP, side * 0.75), long * 0.6, 0.16);
        if (!clear(twig)) continue;
        wood([{ path: twig, from: 0.018, to: 0.005, sort: 'root', pieces: 3, sides: 6, open: 0.7 }]);
        dress(new CatmullRomCurve3(twig), 0.15, 11);
      }
    }
  }
  const homeOf = (who: Home['who']) => HOMES.find((h) => h.who === who)!;

  // ---- the zones ----

  type Job = () => void | Promise<void>;
  const zones: Record<Zone, () => Job[]> = {
    trees: () => {
      const sector = (x: number, z: number, n: number) => Math.floor(((Math.atan2(x, z) / Math.PI + 1) / 2) * (n - 0.001));
      // First the pictures of leaves and bark that every tree is painted with.
      const jobs: Job[] = paintJobs(air);
      const groups = <T,>(all: readonly T[], key: (t: T) => string) => {
        const found = new Map<string, T[]>();
        for (const t of all) found.set(key(t), [...(found.get(key(t)) ?? []), t]);
        return found;
      };
      for (const [key, some] of groups([...trunks.filter((t) => t.far < 58 || t.height > 42), ...slim], (t) => `${t.far < (t.radius < 0.21 ? 11 : 19) ? 0 : t.far < 34 ? 1 : 2} ${t.height > 42 ? 'giant' : sector(t.x, t.z, 6)}`)) {
        const ball = new Sphere().setFromPoints(some.flatMap((t) => [new Vector3(t.x, 0, t.z), new Vector3(t.x, t.height, t.z)]));
        ball.radius += 3;
        jobs.push(() => void add(createTrunks(air, some, +key[0] as Detail), ball, { top: Math.max(...some.map((t) => t.height)) }));
      }
      const rich = air.quality === 'rich';
      const [near, middle] = rich ? [24, 64] : small ? [18, 50] : [24, 52];
      for (const [key, some] of groups([...trunks, ...slim].filter((t) => t.crown), (t) => {
        const young = t.crown!.young;
        // The giants stand against the sky, so they keep their branches from further off.
        const far = t.height > 43 ? t.far * 0.72 : t.far;
        const detail = young ? (far < 17 ? 0 : far < 26 ? 1 : 2) : far < near ? 0 : far < middle ? 1 : 2;
        return `${detail} ${young ? 'young' : ''} ${sector(t.x, t.z, young ? 5 : rich ? 8 : 6)} ${rich && t.far > 92 ? 1 : 0}`;
      })) {
        const crowns = some.map((t) => t.crown!);
        const ball = new Sphere().setFromPoints(crowns.map((c) => new Vector3(c.at[0], c.at[1] + c.radius * 0.4, c.at[2])));
        ball.radius += Math.max(...crowns.map((c) => c.radius)) * 1.25;
        jobs.push(() => void add(createCrowns(air, crowns, +key[0] as Detail), ball, { top: Math.max(...crowns.map((c) => c.at[1] + c.radius * (c.tall ?? 1) * 1.3)) }));
      }
      jobs.push(() => {
        // The limb the guide sleeps on. It comes out of the crown of the tree beside the opening picture, with its own small garden.
        const random = createRandom(77);
        const host = hostOf(trunks).crown!;
        const inside = new Vector3(...host.at).lerp(v3(outside(YAW.home, 7.7, 8.6, host.at[1] + 4.4)), 0.72).setY(host.at[1] + 3.4);
        const points = [inside, v3(outside(YAW.home, 7.8, 8.3, 48.1)), v3(outside(YAW.home, 7.7, 5.9, 49)), v3({ ...PERCH, y: PERCH.y - 0.13 }), v3(outside(YAW.home, 7.05, 2.2, 49.24)), v3(outside(YAW.home, 7.1, 1.5, 49.45))];
        const curve = limb(random, points, 0.13, 24, 0.62, 0.3);
        for (const t of [0.3, 0.44, 0.54]) plant(BROMELIAD, bromeliad(random, { at: list(curve.getPointAt(t).add(new Vector3(0, 0.07, 0))), out: new Vector3(random.between(-0.4, 0.4), 1, 0.3), size: random.between(0.42, 0.62), young: 1, hue: random.between(0, 0.4) }));
        plant(FERN, rosette(random, { at: list(curve.getPointAt(0.37).add(new Vector3(0, 0.05, 0))), count: 7, size: 0.42, rise: 0.15 }));
        const flowers = createFlowers(air, PROJECTS.length);
        own.flowers = flowers;
        add(flowers.group, new Sphere(v3(outside(YAW.home, 9, 2, 49)), 9), { step: (f) => flowers.step?.(f) });
        const macaws = homeOf('macaws');
        settle(macaws, createMacaws(air, { count: small ? 4 : 7, seed: 5, span: 110 }), 62);

        // A pair of toucans further out on the limb, facing each other. At night that's past the edge of the picture.
        for (const [right, way, seed] of [[4.35, 1, 21], [5.95, -1, 34]] as const) {
          let t = 0;
          while (t < 1 && curve.getPointAt(t).x > right) t += 0.005;
          const at = curve.getPointAt(t).add(new Vector3(0, 0.04, 0));
          const toucan = createToucan(air, { seed, bare: true });
          toucan.group.scale.x = way;
          sculptures?.dress('toucan', toucan);
          settle({ who: 'toucan', yaw: YAW.home, x: at.x, y: at.y, z: at.z }, toucan, 1.5);
        }
      });
      jobs.push(() => {
        // Two flocks close by.
        for (const { at, reach, birds } of createCloseBy(air, small)) settle({ who: 'macaws', yaw: YAW.home, x: at.x, y: at.y, z: at.z }, birds, reach);
      });
      return jobs;
    },

    crown: () => {
      const random = createRandom(38);
      const jobs: Job[] = [];
      jobs.push(() => {
        const [from, to] = [v3(BOUGH.from), v3(BOUGH.to)];
        const points = [v3({ ...outside(YAW.about, GREAT_AHEAD, GREAT_RIGHT, 34.6) }), from, from.clone().lerp(to, 0.45).add(new Vector3(0, 0.35, 0)), to, v3(outside(YAW.about, 10.4, -14, 37.4))];
        const curve = limb(random, points, BOUGH.radius, 46, 1.05, 0.34);
        // Bromeliads and ferns sit along the top of it.
        if (rich) {
          for (const [t, side] of [[0.2, 0.5], [0.34, 0.7], [0.52, 0.4], [0.66, 0.6], [0.83, 0.5]] as const) {
            const at = curve.getPointAt(t);
            const way = inward(at.x, at.z);
            const out = new Vector3(Math.sin(way), 0, Math.cos(way));
            orchid(random, at.addScaledVector(out, BOUGH.radius * side * 1.2).add(new Vector3(0, BOUGH.radius * (1 - side * 0.5), 0)), out, 1.15);
          }
          beards(random, curve, BOUGH.radius * 0.75, 26, 1.1);
          const swing = (a: number, b: number, sag: number) => {
            const [p, q] = [curve.getPointAt(a), curve.getPointAt(b)];
            const out = new Vector3(-p.x, 0, -p.z).normalize().multiplyScalar(BOUGH.radius * 1.05);
            return Array.from({ length: 11 }, (_, i) => p.clone().lerp(q, i / 10).add(out).add(new Vector3(0, -sag * 4 * (i / 10) * (1 - i / 10) + BOUGH.radius * 0.4, 0)));
          };
          twine(random, swing(0.16, 0.36, 0.75), 24, 5);
          twine(random, swing(0.3, 0.44, 0.4), 16, 3);
          twine(random, swing(0.62, 0.8, 0.9), 22, 3);
        }
        for (let i = 0; i < more(24, 13); i++) {
          const t = random.between(0.08, 0.92);
          const at = curve.getPointAt(t).add(new Vector3(0, BOUGH.radius * 0.7, 0));
          if (i % 3) plant(BROMELIAD, bromeliad(random, { at: list(at), out: new Vector3(random.between(-0.5, 0.5), 1, random.between(-0.5, 0.5)), size: random.between(0.7, 1.15), young: i % 2, hue: random.between(-0.2, 0.4) }));
          else plant(FERN, rosette(random, { at: list(at), count: 7, size: random.between(0.5, 0.85), rise: 0.2 }));
        }
        const pods = createPods(air, 4);
        own.pods = pods;
        for (let i = 0; i < 4; i++) pods.place(i, v3(outside(YAW.about, 7.3, (i - 1.5) * 2.1, 34.3)), 2, 36);
        add(pods.group, new Sphere(v3(outside(YAW.about, 8, 0, 34.5)), 8), { step: (f) => pods.step?.(f) });
      });
      jobs.push(() => {
        // The great trunk, with its climber and its gardens.
        const great = trunks.find((t) => t.radius === GREAT.radius)!;
        const face = inward(great.x, great.z);
        climb(random, great, { from: 24, high: 13, count: more(64, 24), size: 1.05, around: 0.55 });
        for (let i = 0; i < more(16, 9); i++) {
          const yaw = face + random.between(-1, 1);
          const at = bark(great, random.between(29, 39.5), yaw);
          plant(BROMELIAD, bromeliad(random, { at: list(at), out: new Vector3(Math.sin(yaw), 0.3, Math.cos(yaw)), size: random.between(0.8, 1.3), young: i % 3 ? 0 : 1, hue: random.between(-0.2, 0.5) }));
        }
        if (!rich) return;
        for (const [y, off, what, size] of [[38.6, 0.5, 'orchid', 1.2], [36.9, -0.3, 'orchid', 1.1], [33.2, 0.35, 'orchid', 1.15], [37.8, -0.7, 'fern', 1], [34.9, 0.7, 'fern', 1.1], [31.4, -0.2, 'fern', 1], [32.3, 0.85, 'bracket', 2]] as const) perch(random, great, y, face + off, what, size);
      });
      jobs.push(() => {
        if (!rich) return;
        // The neighbours carry gardens too, high up where there's light.
        for (const t of [...trunks, ...slim].filter((t) => t.far < 24 && t.radius < 1)) {
          const face = inward(t.x, t.z);
          const top = Math.min(t.height - 2, 39);
          for (let y = random.between(25.5, 28); y < top; y += random.between(1.6, 3.6)) perch(random, t, y, face + random.between(-0.9, 0.9), random() < 0.5 ? 'bromeliad' : random() < 0.6 ? 'fern' : 'orchid', t.radius > 0.25 ? 1 : 0.75);
          if (t.radius > 0.3 && random() < 0.7) climb(random, t, { from: 23, high: random.between(5, 11), count: 22, size: 0.9, around: 0.6 });
        }
      });
      jobs.push(() => {
        // Leafy limbs of the neighbours, above and below and to both sides, so the page stands inside a crown.
        for (const [yaw, ahead, right, y, size] of [
          [YAW.about + 0.1, 9.6, 6.6, 40.4, 1.2], [YAW.about + 0.1, 9.2, 5.6, 36.6, 1.1], [YAW.about + 0.1, 10.5, -5.5, 41, 1.2], [YAW.about + 0.1, 12, 1.5, 41.6, 1.3], [YAW.about + 0.1, 10.5, 1.2, 35.6, 1],
          [YAW.about - 0.3, 9.4, 5.8, 38.2, 1.1], [YAW.about - 0.3, 10.2, 3.6, 33, 1.2], [YAW.about - 0.3, 11.5, -4, 39, 1.3], [YAW.about - 0.3, 9.5, 7.2, 34.6, 1.1],
          [YAW.about + 0.42, 9.2, 5.6, 32.9, 1.1], [YAW.about + 0.42, 10, 4.2, 28.4, 1.2], [YAW.about + 0.42, 9.8, 0.6, 33.6, 1], [YAW.about + 0.42, 10.8, -4.4, 32, 1.2], [YAW.about + 0.42, 9.4, 6.4, 29.6, 1],
          [YAW.about, 9.6, -7.4, 32.4, 1.1], [YAW.about, 9.8, 7.6, 31.4, 1.1], [YAW.about, 11.5, -2.4, 30.2, 1.2], [YAW.about, 11, 3.4, 30.4, 1.2],
          ...(rich ? ([[YAW.about + 0.1, 8.6, 5.4, 41.6, 1.1], [YAW.about - 0.3, 8.9, 6.6, 31.9, 1.2], [YAW.about - 0.3, 13, 1.5, 32, 1.2], [YAW.about + 0.42, 8.4, 6.2, 27.6, 1.2], [YAW.about + 0.42, 12.5, 2, 27.2, 1.2], [YAW.about + 0.42, 9.8, 7.4, 34.2, 1.1]] as const) : []),
        ] as const)
          spray(random, yaw, ahead, right, y, size * random.between(0.9, 1.15), some(4));
      });
      jobs.push(() => {
        const toucan = homeOf('toucan');
        const bird = createToucan(air, { seed: 4 });
        sculptures?.dress('toucan', bird);
        settle(toucan, bird, 2.4);
        turned.setFromAxisAngle(UP, toucan.yaw);
        const way = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(turned).add(v3(toucan));
        limb(random, [way(4.2, -0.6, -1.4), way(2.6, -0.28, -0.5), way(1.15, 0, 0)], 0.1, 12, 0.8, 0.6);
      });
      jobs.push(async () => {
        const made = await sculptures?.sloth;
        const at = homeOf('sloth');
        const sloth = createSloth(air, { seed: SEEDS.sloth, made: made ?? undefined });
        sculptures?.dress('sloth', sloth);
        settle(at, sloth, 3.4);
        dress(random, at, sloth.twigs, 0.8);
        const tree = holding(at, STEM, { radius: 0.3, height: 35, turn: 2, buttress: 0, lean: 0 });
        add(createTrunks(air, [tree], air.quality === 'rich' ? 1 : 2), new Sphere(new Vector3(tree.x, 17, tree.z), 20), { top: tree.height });
      });
      return jobs;
    },

    under: () => {
      const random = createRandom(24);
      const jobs: Job[] = [];
      const palms: TrunkItem[] = [];
      PROJECTS.forEach(({ shot }, i) => {
        jobs.push(() => {
          const at = LEAVES[i];
          const leaf = createLeaf(air, { aspect: shot.width / shot.height, way: at.words === 'left' ? 1 : -1, seed: 11 + i * 7 });
          leaves[i] = leaf;
          const place = new Group();
          place.position.set(at.x, at.y, at.z);
          place.rotation.y = at.yaw;
          place.add(leaf.group);
          add(place, new Sphere(v3(at), 5.5), { step: (f) => leaf.step?.(f) });
        });
        jobs.push(() => corner(i));
      });
      const makers = [cornerOfFigs, cornerOfPalms, cornerOfMonsteras, cornerOfBromeliads, cornerOfHeliconias];
      function corner(i: number) {
        const yaw = cornerYaw(i);
        const y = LEAVES[i].y;
        makers[i % makers.length](yaw, y, cornerHome(i));
        // Behind every leaf there's some depth: whatever climbs the trunk nearest to it.
        const behind = outside(LEAVES[i].yaw, 13.5, LEAVES[i].words === 'left' ? 4.6 : -4.6, 0);
        for (const t of near(behind.x, behind.z, 2)) climb(random, t, { from: Math.max(0, y - 6), high: 10, count: more(34, 18), size: 0.95, around: 0.6 });
      }
      function cornerOfFigs(yaw: number, y: number, resident: Home) {
        const toucan = resident;
        settle(toucan, createToucan(air, { seed: 12 }), 2.4);
        turned.setFromAxisAngle(UP, toucan.yaw);
        const way = (x: number, h: number, z: number) => new Vector3(x, h, z).applyQuaternion(turned).add(v3(toucan));
        const curve = limb(random, lifted((lift) => [way(5, -0.9 + lift, -2), way(2.8, -0.3 + lift * 0.6, -0.6 - lift * 0.2), way(1.15, 0, 0)], 0.13), 0.13, 16, 0.9, 0.5);
        for (const t of [0.15, 0.4, 0.62]) plant(BROMELIAD, bromeliad(random, { at: list(curve.getPointAt(t).add(new Vector3(0, 0.08, 0))), out: UP, size: 0.8, young: 1, hue: 0.3 }));
        if (rich) {
          // An orchid beside the bird, moss under it, and a passion flower that has found the same branch.
          const face = new Vector3(-toucan.x, 0, -toucan.z).normalize();
          for (const t of [0.27, 0.52]) orchid(random, curve.getPointAt(t).addScaledVector(face, 0.09).add(new Vector3(0, 0.05, 0)), face, 1);
          beards(random, curve, 0.1, 9, 0.9);
          twine(random, Array.from({ length: 12 }, (_, i) => curve.getPointAt(0.06 + i * 0.062).addScaledVector(face, 0.13 + 0.05 * Math.sin(i)).add(new Vector3(0, -0.16 - 0.34 * Math.sin((i / 11) * Math.PI), 0))), 26, 4);
          // The tree behind is in the arms of a strangler fig.
          const host = near(...xz(outside(yaw + 0.2, 13, 2.5, 0))).find((t) => t.radius > 0.25) ?? trunks[1];
          wood(strangler(random, { trunk: (h) => trunkAt(host, h), from: Math.max(0, y - 16), to: Math.min(host.height - 3, y + 9), facing: inward(host.x, host.z) }));
        }
        for (const [ahead, right, up, size] of [[9.4, 5.2, 1.9, 1.2], [9, 4.4, -2.2, 1.1], [10.6, 0.6, 2.6, 1.1], [11, -1.4, -2.4, 1.2]] as const) spray(random, yaw + 0.3, ahead, right, y + up, size, some(4));
      }
      function cornerOfPalms(yaw: number, y: number, resident: Home) {
        settle(resident, createMorphos(air, { count: some(7), seed: 3, spread: [1.5, 1.3, 0.9] }), 4);
        for (const [ahead, right, up, size, kind] of [[11.4, 4.4, -1.6, 3.4, PALM], [12.6, -1.2, 0.6, 3.6, PALM], [10.6, 1.8, -3.2, 1.9, FAN], [14, 5.6, 1.6, 3.6, PALM], [11, -3.6, -3.4, 2, FAN]] as const)
          palms.push(palm(random, outside(yaw + 0.2, ahead, right, 0), y + up, kind, size));
        if (!rich) return;
        for (const [ahead, right, up, size, kind] of [[9.6, 5.9, -2.6, 1.9, FAN], [12.5, 3, -4.6, 2, FAN], [13.5, -5, 1.5, 3.4, PALM]] as const) palms.push(palm(random, outside(yaw + 0.2, ahead, right, 0), y + up, kind, size));
        const host = palms[palms.length - 6];
        for (const [h, off, what] of [[y - 3, 0.3, 'bromeliad'], [y - 3.9, -0.4, 'orchid'], [y - 4.8, 0.2, 'fern']] as const) perch(random, host, h, inward(host.x, host.z) + off, what, 0.8);
      }
      function cornerOfMonsteras(yaw: number, y: number, resident: Home) {
        const frog = createFrog(air, { seed: 6 });
        sculptures?.dress('frog', frog);
        settle(resident, frog, 2);
        for (const [ahead, right, radius] of [[11.2, 3.6, 0.34], [12.4, -0.6, 0.28], [10.4, 6, 0.22]] as const) {
          const at = outside(yaw + 0.25, ahead, right, 0);
          const t = aside({ x: at.x, z: at.z, radius, height: 43, turn: random() * 6.28, buttress: 0.1, lean: 0 });
          palms.push(t);
          climb(random, t, { from: y - 5, high: 8.5, count: more(40, 24), size: 1.15, around: 0.62 });
          if (rich) for (const [up, off, what] of [[1.1, 0.5, 'bracket'], [-1.3, -0.6, 'bracket'], [4.2, 0.1, 'bromeliad'], [5.4, -0.5, 'fern'], [3.1, 0.7, 'orchid']] as const) perch(random, t, y + up * random.between(0.85, 1.15), inward(t.x, t.z) + off, what, what === 'bracket' ? 1.5 : 1);
        }
        const foot = aside({ ...outside(yaw + 0.3, 9.9, 2.9, 0), radius: 0.3, height: y - 1, turn: 0, buttress: 0 });
        const fern = treeFern(random, { foot: new Vector3(foot.x, y - 8, foot.z), high: 6.1, size: 1.35, count: some(10), lean: 0.02 });
        wood(rich ? [{ ...fern.trunk[0], from: fern.trunk[0].to }, ...fern.trunk.slice(1, 24)] : fern.trunk.slice(0, 1));
        // It stands on the side of a tree, so only its upper part is seen here.
        plant(FERN, rich ? fern.fronds : fern.fronds.slice(0, some(10)));
        if (rich) plant(CROZIER, fern.rolled);
      }
      function cornerOfBromeliads(yaw: number, y: number, resident: Home) {
        const at = resident;
        turned.setFromAxisAngle(UP, at.yaw);
        const way = (x: number, h: number, z: number) => new Vector3(x, h, z).applyQuaternion(turned).add(v3(at));
        const path = lifted((lift) => [way(4.6, -1.5 + lift, -1.6), way(2.4, -0.55 + lift * 0.5, -0.35), way(0.4, -0.12, 0.1), way(-1.8, 0.1, -0.3), way(-4, 0.7, -1.6)], 0.19);
        const curve = limb(random, path, 0.19, 12, 0.8, 0.75);
        const frog = createFrog(air, { seed: 15 });
        sculptures?.dress('frog', frog);
        settle({ ...at, y: at.y + 0.5 }, frog, 2);
        for (const t of [0.1, 0.24, 0.55, 0.7, 0.9]) plant(BROMELIAD, bromeliad(random, { at: list(curve.getPointAt(t).add(new Vector3(0, -0.02, 0))), out: new Vector3(random.between(-0.4, 0.4), -0.2, 0.9).applyQuaternion(turned), size: random.between(0.85, 1.2), young: 1, hue: random.between(-0.1, 0.5) }));
        for (const t of [0.35, 0.82]) plant(FERN, rosette(random, { at: list(curve.getPointAt(t).add(new Vector3(0, -0.16, 0))), count: 8, size: 0.9, rise: 0 }));
        if (rich) {
          const face = new Vector3(-at.x, 0, -at.z).normalize();
          for (const t of [0.17, 0.62]) orchid(random, curve.getPointAt(t).addScaledVector(face, 0.16), face, 1);
          beards(random, curve, 0.16, 20, 1);
          for (const t of [0.3, 0.42, 0.5]) plant(SELAGINELLA, [{ at: list(curve.getPointAt(t).add(new Vector3(0, 0.16, 0))), turn: new Quaternion().setFromAxisAngle(UP, t * 20), size: 0.8, hue: random.between(-0.5, 0), value: 1 }]);
        }
        palms.push(palm(random, outside(yaw + 0.2, 13, 1, 0), y - 1, PALM, 3.6));
        palms.push(palm(random, outside(yaw + 0.2, 11.6, 5.2, 0), y - 3.4, FAN, 2));
      }
      function cornerOfHeliconias(yaw: number, y: number, resident: Home) {
        settle(resident, createMorphos(air, { count: some(5), seed: 21, spread: [1.4, 1.1, 0.8] }), 4);
        for (const [ahead, right, size] of [[10.8, 2.4, 2.7], [11.8, -1.8, 2.5], [12.2, 5.4, 2.9]] as const) {
          const { x, z } = ashore(outside(yaw + 0.25, ahead, right, 0));
          const clump = heliconia(random, { at: [x, floorAt(x, z), z], size: size * (y / 7), leaves: more(13, 9), flowers: more(5, 3), facing: inward(x, z), hue: random.between(-0.1, 0.3) });
          plant(HELICONIA, clump.leaves);
          plant(HELICONIA_FLOWER, clump.flowers);
        }
        const at = ashore(outside(yaw + 0.25, 10.4, -3.6, 0));
        fernTree(random, at.x, at.z, y - 2.2, 2.4);
      }
      jobs.push(() => {
        palms.push(holding(homeOf('jaguar'), TRUNK, { radius: 0.56, height: 31, turn: 1, buttress: 0.3, lean: 0 }));
        // Between the corners: climbers on the nearest trunks, and palms under the trees.
        for (const t of [...trunks, ...slim].filter((t) => t.far < 24)) {
          if (random() < (rich ? 0.3 : 0.6)) continue;
          const from = random.between(1, 15);
          climb(random, t, { from, high: random.between(4, 9), count: t.far < 15 ? more(28, 15) : more(18, 10), size: random.between(0.7, 1.05), around: 0.7, turn: inward(t.x, t.z) + random.between(-0.5, 0.5) });
          if (rich) for (let i = 0; i < (t.radius > 0.25 ? 4 : 2); i++) perch(random, t, random.between(3, 25), inward(t.x, t.z) + random.between(-0.9, 0.9), (['bromeliad', 'fern', 'orchid', 'bracket'] as const)[Math.floor(random() * 4)], 0.95);
          if (random() < (rich ? 0.4 : 0.15)) {
            const yaw = inward(t.x, t.z) + random.between(-0.8, 0.8);
            plant(FERN, rosette(random, { at: list(bark(t, random.between(5, 26), yaw)), count: 8, size: random.between(0.7, 1.2), rise: 0.1 }));
          }
        }
        // The young trees end in a tuft of new leaves.
        if (rich)
          for (const t of slim.filter((t) => t.far < 26)) {
            const { at } = trunkAt(t, t.height * 0.985);
            for (let i = 0; i < 9; i++) {
              const way = i * 2.4;
              plant(FIG, fig(random, { at: list(trunkAt(t, t.height * (0.985 - 0.035 * (i >> 1))).at), along: new Vector3(Math.cos(way), i < 2 ? 1.4 : 0.55 - 0.1 * (i >> 1), Math.sin(way)), size: random.between(1.2, 1.7) * (0.7 + at.y * 0.01), twigs: 2, hue: random.between(-0.1, 0.4), value: random.between(0.92, 1.1) }));
            }
          }
        for (let i = 0; i < more(20, 14); i++) {
          const far = random.between(12, 25);
          const way = random() * 6.28;
          palms.push(palm(random, { x: Math.cos(way) * far, z: Math.sin(way) * far }, random.between(3, 17), random() < 0.6 ? PALM : FAN, random.between(2, 3.4), 9));
        }
      });
      jobs.push(() => void add(createTrunks(air, palms, 1), new Sphere(new Vector3(0, 14, 0), 1e3)));
      jobs.push(() => {
        const lianas: LianaItem[] = [];
        // Each one grew up with its tree: it stands in the ground a few steps off, or holds on to a neighbour, and goes up into the crown.
        const hosts = trunks.filter((t) => t.far < 26 && t.height > 30);
        for (let i = 0; i < some(22) * 6 && lianas.length < some(22); i++) {
          const host = hosts[i % hosts.length];
          const from = trunkAt(host, random.between(27, Math.min(36, host.height - 2))).at;
          const other = near(from.x, from.z, 7)[1 + Math.floor(random() * 6)];
          const way = random() * 6.28;
          const off = random.between(1.5, 5);
          const ground = { x: from.x + Math.cos(way) * off, z: from.z + Math.sin(way) * off };
          const to = i % 3 && other.height > 21 ? trunkAt(other, random.between(3, 20)).at : new Vector3(ground.x, floorAt(ground.x, ground.z) - 0.1, ground.z);
          const sag = random.between(0.2, 2.2);
          const middle = (k: number) => from.clone().lerp(to, k).add(new Vector3(0, -sag * 4 * k * (1 - k), 0));
          if (waterAt(ground.x, ground.z) > -0.05 || !clear([0, 0.2, 0.4, 0.6, 0.8, 1].map(middle)) || [0.2, 0.4, 0.6, 0.8].some((k) => Math.hypot(middle(k).x, middle(k).z) < CLEAR + 0.4)) continue;
          lianas.push({ from, to, sag, radius: random.between(0.02, 0.06) });
        }
        add(createLianas(air, lianas), new Sphere(new Vector3(0, 20, 0), 1e3));
      });
      jobs.push(() => {
        const light = createRandom(5);
        const shafts = createShafts(
          air,
          Array.from({ length: some(9) }, () => {
            const way = light() * 6.28;
            const far = light.between(9.5, 16);
            return { at: new Vector3(Math.cos(way) * far, light.between(15, 26), Math.sin(way) * far), wide: light.between(0.7, 1.7), long: light.between(11, 19), lean: light.between(0.12, 0.3) };
          }),
        );
        add(shafts.group, new Sphere(new Vector3(0, 18, 0), 40), { step: (f) => shafts.step?.(f) });
      });
      return jobs;
    },

    floor: () => {
      const random = createRandom(3);
      const jobs: Job[] = [];
      jobs.push(() => {
        const things: Thing[] = [...trunks.filter((t) => t.far < 30), ...slim].map((t) => ({ x: t.x, z: t.z, radius: t.radius * 1.3 }));
        const [foot, head] = [outside(GIANT.yaw, 9.2, 0, 0), outside(GIANT.yaw, 8.6 + GIANT.long, 0, 0)];
        things.push({ x: foot.x, z: foot.z, radius: 0.95, to: { x: head.x, z: head.z } });
        const ground = createGround(air, things);
        add(ground.group, new Sphere(new Vector3(0, 0, 0), 1e3), { step: ground.step && ((f) => ground.step!(f)) });
        const stream = createStream(air, [...trunks, ...slim], floorAt);
        add(stream.group);
        const now = yearOf(new Date());
        const span = (job: (typeof JOBS)[number]) => ({ from: yearOf(new Date(job.from)), to: job.to ? yearOf(new Date(job.to)) : now });
        const jobsIn = JOBS.map(span);
        const giant = createGiant(air, { radius: GIANT.radius, long: GIANT.long, years: { from: jobsIn[0].from, to: now }, jobs: jobsIn });
        own.giant = giant;
        const place = new Group();
        place.position.set(GIANT.x, GIANT.y, GIANT.z);
        place.rotation.y = GIANT.yaw;
        place.add(giant.group);
        add(place, new Sphere(v3(outside(GIANT.yaw, 8.6 + GIANT.long / 2, 0, 2)), GIANT.long / 2 + 3), { step: (f) => giant.step?.(f) });
        // The rest of it grows in short steps, right after this one.
        jobs.splice(1, 0, ...giant.later);
      });
      jobs.push(() => {
        const { yaw } = GIANT;
        // Round the log, and out of its way: ferns, heliconias and mushrooms.
        for (const [ahead, right, size] of [[8.9, 3.5, 1.15], [9.8, 4.4, 1.4], [9.2, -3.4, 1.1], [11, -4.3, 1.5], [12.6, 4.1, 1.5], [8.1, 4.9, 0.85]] as const) {
          const { x, z } = ashore(outside(yaw, ahead, right, 0));
          plant(FERN, rosette(random, { at: [x, floorAt(x, z), z], count: some(12), size, rise: 0.35 }));
          plant(CROZIER, rosette(random, { at: [x, floorAt(x, z), z], count: 3, size: size * 0.6, rise: 0.95 }));
        }
        if (rich) finds(random, yaw, EXPERIENCE);
        for (const [ahead, right, size] of [[13.5, 6.4, 1.9], [12.5, -7, 1.9], [17, -6.5, 2.2], [18, 7.5, 2.2]] as const) {
          const { x, z } = ashore(outside(yaw, ahead, right, 0));
          const clump = heliconia(random, { at: [x, floorAt(x, z), z], size, leaves: some(8), flowers: 2, facing: inward(x, z) });
          plant(HELICONIA, clump.leaves);
          plant(HELICONIA_FLOWER, clump.flowers);
        }
      });
      jobs.push(async () => {
        const made = await sculptures?.jaguar;
        const at = homeOf('jaguar');
        const jaguar = createJaguar(air, { seed: SEEDS.jaguar, made: made ?? undefined });
        sculptures?.dress('jaguar', jaguar);
        settle(at, jaguar, 5);
        if (air.quality === 'rich') settle(homeOf('ants'), createAnts(air, { count: 90, seed: 8, road: antRoad(SEEDS.jaguar), seen: 0.3 }), 4);
        dress(random, at, jaguar.twigs, 0.85);
        for (const [ahead, right, size] of [[9.2, 5.6, 1.4], [8.6, -0.6, 1], [9.8, 1.6, 1.3], [10.8, -3.2, 1.5]] as const) {
          const { x, z } = ashore(outside(at.yaw + 0.25, ahead, right, 0));
          plant(FERN, rosette(random, { at: [x, floorAt(x, z), z], count: some(11), size, rise: 0.4 }));
        }
        const { x, z } = ashore(outside(at.yaw + 0.25, 12.4, 4.2, 0));
        const clump = heliconia(random, { at: [x, floorAt(x, z), z], size: 2, leaves: some(8), flowers: 3, facing: inward(x, z) });
        plant(HELICONIA, clump.leaves);
        plant(HELICONIA_FLOWER, clump.flowers);
      });
      jobs.push(() => {
        if (!rich) return;
        const yaw = LEAVES[LEAVES.length - 1].yaw - 0.95;
        finds(random, yaw, WORK);
        cacaoTree(random, yaw, 6.1, 5.2);
        for (const [ahead, right, high, size] of [[13.6, 1.2, 3.1, 2.3], [11.2, 7.4, 2.2, 2]] as const) {
          const { x, z } = ashore(outside(yaw, ahead, right, 0));
          fernTree(random, x, z, high, size);
        }
      });
      jobs.push(() => {
        // The ground itself, thicker near the eye.
        const scatter = (n: number, from: number, to: number, use: (x: number, z: number) => void) => {
          for (let i = 0; i < n; i++) {
            const far = mix(from, to, Math.pow(random(), 1.4));
            const way = random() * 6.28;
            use(Math.cos(way) * far, Math.sin(way) * far);
          }
        };
        const dry = (x: number, z: number) => waterAt(x, z) < -0.02;
        // Litter lies flat under everybody's feet, so it may lie in the shaft as well. A little of it floats.
        const litter: Planting[] = [];
        scatter(more(480, 420), 1, 19, (x, z) => {
          const it = lay(random, { x, z, size: random.between(0.7, 1.3) });
          if (dry(x, z)) litter.push(it);
          else if (random() < 0.16) litter.push({ ...it, at: [x, WATER + 0.002, z], turn: new Quaternion().setFromAxisAngle(UP, random() * 6.28), size: 0.7 });
        });
        if (rich) {
          // It piles up against whatever stands in its way.
          for (const t of [...trunks, ...slim].filter((t) => t.far < 17))
            for (let i = 0; i < 9; i++) {
              const way = random() * 6.28;
              const off = t.radius * 1.3 + random.between(0.15, 0.6);
              const [x, z] = [t.x + Math.cos(way) * off, t.z + Math.sin(way) * off];
              const it = lay(random, { x, z, size: random.between(0.8, 1.2) });
              if (dry(x, z)) litter.push({ ...it, at: [x, it.at[1] + 0.13 * Math.exp(-(off - t.radius * 1.3) / 0.42), z] });
            }
          for (let i = 0; i < 46; i++) {
            const { x, z } = outside(GIANT.yaw, random.between(8.5, 15), (i % 2 ? 1 : -1) * random.between(0.9, 1.9), 0);
            const it = lay(random, { x, z, size: random.between(0.8, 1.25) });
            if (dry(x, z)) litter.push({ ...it, at: [x, it.at[1] + 0.05, z] });
          }
        }
        const parts = rich ? 7 : 4;
        for (let s = 0; s < parts; s++)
          for (const close of rich ? [true, false] : [false]) {
            const part = litter.filter((p) => Math.floor(((Math.atan2(p.at[0], p.at[2]) / Math.PI + 1) / 2) * (parts - 0.001)) === s && (!rich || Math.hypot(p.at[0], p.at[2]) < 8.5 === close));
            if (part.length) add(createFoliage(air, LITTER, small ? 2 : rich && close ? 0 : 1, part));
          }
        /** Only on dry land, and low enough to lie anywhere. */
        const strew = (kind: Kind, n: number, from: number, to: number, size: [number, number]) => scatter(n, from, to, (x, z) => dry(x, z) && plant(kind, [lay(random, { x, z, size: random.between(...size) })], true));
        strew(SEEDLING, more(150, 120), rich ? 4 : 8, 22, [0.5, 1.1]);
        strew(MUSHROOM, more(60, 46), rich ? 4 : 8, 15, [0.6, 1.2]);
        if (rich) {
          strew(TWIGS, 90, 2, 20, [0.6, 1.25]);
          strew(HAND, 34, 3, 18, [0.8, 1.15]);
          strew(WINDFALL, 30, 3, 15, [0.8, 1.2]);
          strew(MOSS, 110, 4, 18, [0.7, 2]);
          strew(SELAGINELLA, 46, 5, 18, [0.7, 1.3]);
        }
        scatter(more(34, 26), 9.5, 24, (x, z) => dry(x, z) && plant(FERN, rosette(random, { at: [x, floorAt(x, z), z], count: some(9), size: random.between(0.7, 1.4), rise: 0.35 })));
        scatter(more(13, 9), 13, 24, (x, z) => {
          if (!dry(x, z)) return;
          const clump = heliconia(random, { at: [x, floorAt(x, z), z], size: random.between(1.2, 2.2), leaves: some(7), flowers: 1, facing: inward(x, z) });
          plant(HELICONIA, clump.leaves);
          plant(HELICONIA_FLOWER, clump.flowers);
        });
        for (const t of trunks.filter((t) => t.far < 26))
          for (let i = 0; i < more(7, 4); i++) {
            const yaw = random() * 6.28;
            const long = random.between(0.7, 1.3);
            // None of them runs into the creek.
            if (rich && !dry(t.x + Math.sin(yaw) * 2.6 * long, t.z + Math.cos(yaw) * 2.6 * long)) continue;
            plant(ROOT, [layRoot(random, { x: t.x, z: t.z, yaw, size: long })]);
          }
      });
      // What my commits and the visitors have planted. It gets its own draws of luck, so the rest of the forest stays as it is.
      jobs.push(() => {
        const stands = [...trunks, ...slim];
        for (const [kind, all] of ownPlants(GROWTH, stands)) plant(kind, all, true);
        // Straight into the ground, because a bed that's nearly empty may be left out.
        for (const [kind, all] of visitorsPlants(GROWTH.flowers, stands)) if (all.length) add(createFoliage(air, kind, small ? 1 : 0, all));
      });
      return jobs;
    },
  };

  const grown = new Map<Zone, Promise<void>>();
  /** Zones grow one after another, because they share the beds. Getting them ready to draw is the driver's work, so the next one doesn't wait for that. */
  let last: Promise<void> = Promise.resolve();
  /** Gives the browser a turn. */
  const breathe = () => new Promise<void>((done) => setTimeout(done, 0));

  return {
    group,
    painted: ready,
    items,
    leaves,
    own,
    trunks,
    slim,
    /** Grows a zone once, however often it's asked for. `ready` is given what's new, so it can be got ready to draw. */
    grow(which: Zone, { hurry, ready }: { hurry(): boolean; ready(fresh: Item[]): Promise<void> }) {
      let going = grown.get(which);
      if (!going) {
        const fresh: Item[] = [];
        const built = last.then(async () => {
          zone = which;
          let breath = performance.now();
          const run = async (jobs: Job[]) => {
            for (const job of jobs) {
              const before = items.length;
              const began = performance.now();
              await job();
              onTimed?.(`${which} ${job.toString().slice(0, 300).match(/create[A-Z]\w+|corner|plant|flush/)?.[0] ?? 'job'}`, performance.now() - began);
              // Nothing shows before it can be drawn without a hitch.
              for (const item of items.slice(before)) {
                item.object.visible = false;
                fresh.push(item);
              }
              // In a hurry too, so that the driver, the opening picture and the visitor all get a word in.
              if (hurry() && performance.now() - breath < 40) continue;
              await breathe();
              breath = performance.now();
            }
          };
          await run(zones[which]());
          await run(flush());
        });
        last = built;
        going = built.then(() => ready(fresh));
        grown.set(which, going);
      }
      return going;
    },
    dispose() {
      sculptures?.dispose();
      group.traverse((object) => {
        const mesh = object as Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose();
      });
    },
  };
}
export type Garden = ReturnType<typeof createGarden>;

type Find = 'stone' | 'moss' | 'lace' | 'cups' | 'windfall' | 'hand' | 'mushroom' | 'creeper' | 'hotlips';
/** What lies on the floor in front of the fallen giant, seen along /experience. */
const EXPERIENCE: readonly (readonly [Find, number, number, number])[] = [
  ['stone', 7.6, 1.9, 1.1], ['stone', 7.9, 2.5, 0.75], ['stone', 6.6, 2.9, 0.9], ['stone', 7.9, -2.6, 1.2], ['stone', 7.5, -3.2, 0.7], ['stone', 5.2, -1.9, 0.6],
  ['moss', 8.1, -2.2, 1.3], ['moss', 8.0, 2.2, 1.2], ['moss', 4.7, 0.4, 1], ['lace', 8.4, -2.9, 1.1], ['lace', 8.3, 3, 1], ['lace', 4.4, 1.9, 0.9],
  ['creeper', 9.1, -4.3, 1.05], ['creeper', 8.9, 4.3, 0.95], ['creeper', 4.5, -2.4, 0.8], ['hotlips', 9.3, -2.9, 1.15], ['hotlips', 11.5, -5.6, 1.1],
  ['cups', 4.6, 1.1, 1.3], ['mushroom', 4.5, -0.9, 1.1], ['windfall', 4.4, -0.3, 1], ['hand', 4.9, 1.6, 1],
];
/** And at the last stop of /work, along the creek. */
const WORK: typeof EXPERIENCE = [
  ['stone', 7.1, 2.1, 1.3], ['stone', 6.4, 2.9, 0.8], ['stone', 9.9, 2.7, 1.1], ['stone', 9.6, 6.2, 1.2], ['stone', 11.8, 4.2, 1.3], ['stone', 5.1, 1.9, 0.7],
  ['moss', 6.6, 1.9, 1.3], ['moss', 9.8, 2.2, 1.4], ['moss', 5.6, 3, 1.2], ['moss', 7.2, 6.4, 1.3], ['lace', 6.1, 3.3, 1.1], ['lace', 9.9, 1.6, 1.2], ['lace', 4.7, 2.6, 1],
  ['creeper', 10.4, 1.4, 1.15], ['creeper', 5.3, 3.6, 1], ['creeper', 7.6, 6.9, 1.1], ['hotlips', 7.4, 5.9, 1.2], ['hotlips', 10.6, 2.2, 1.15],
  ['cups', 4.6, 2.2, 1.3], ['mushroom', 5, 1.3, 1.2], ['windfall', 4.9, 3.1, 1], ['hand', 4.3, 1.5, 1],
];
const SEEDS = { sloth: 9, jaguar: 2 };
/** The great tree stands this far ahead and to the right, seen along /about. */
const GREAT_AHEAD = 14;
const GREAT_RIGHT = 6.2;
