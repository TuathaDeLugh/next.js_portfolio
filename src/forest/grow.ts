import { CatmullRomCurve3, Group, type Mesh, type Object3D, type PerspectiveCamera, Quaternion, Sphere, Vector3 } from 'three';
import { JOBS } from '../content/jobs';
import { PROJECTS } from '../content/projects';
import { createFrog } from './animals/frog';
import { createJaguar } from './animals/jaguar';
import { createMacaws } from './animals/macaws';
import { createMorphos } from './animals/morphos';
import { createSloth } from './animals/sloth';
import { createToucan } from './animals/toucan';
import { createFlowers, type Flowers } from './flowers';
import { createFoliage, type Kind, type Planting, shapeOf } from './foliage';
import { createGiant, type Giant } from './giant';
import { type Air, createRandom, type Creature, type Frame, mix, smooth } from './kit';
import { createLeaf, type Leaf } from './leaf';
import { createShafts } from './motes';
import { BOUGH, cornerYaw, GIANT, GREAT, HOMES, type Home, LEAVES, outside, PERCH, type PlaceId, SHAFT, YAW } from './places';
import { BROMELIAD, bromeliad } from './plants/bromeliad';
import { FERN, CROZIER, rosette } from './plants/fern';
import { FIG, fig } from './plants/fig';
import { createGround, floorAt, lay, layRoot, LITTER, MUSHROOM, ROOT, SEEDLING } from './plants/floor';
import { HELICONIA, HELICONIA_FLOWER, heliconia } from './plants/heliconia';
import { climber, MONSTERA } from './plants/monstera';
import { FAN, PALM } from './plants/palm';
import { createPods, type Pods } from './pods';
import { orderSculptures } from './sculptures';
import { createBough, createCrowns, createLianas, createTrunks, type CrownItem, type Detail, type LianaItem, trunkAt, type TrunkItem, twigs } from './trees';

/** Parts of the forest that are grown when somebody is about to see them. `trees` is always there. */
export type Zone = 'trees' | 'crown' | 'under' | 'floor';
export function zonesFor(id: PlaceId): Zone[] {
  if (id === 'home' || id === 'contact') return ['trees'];
  if (id === 'about') return ['trees', 'crown'];
  if (id === 'experience') return ['trees', 'floor'];
  if (id === 'work') return ['trees', 'under', 'floor'];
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
  for (const [ahead, right, high, wide] of giants) {
    const { x, z } = outside(YAW.home + 0.1, ahead, right, 0);
    const turn = random() * 6.28;
    const trunk = { x, z, radius: random.between(0.95, 1.3), height: high, turn, buttress: random.between(0.7, 1), lean: 0.012 };
    taken.push([x, z, 5]);
    trunks.push({ ...trunk, far: Math.hypot(x, z), crown: { at: list(atTop(trunk)), radius: wide, turn, hue: random.between(-0.2, 0.3), value: random.between(0.95, 1.1), shape: 0 } });
  }
  {
    const trunk = { x: great.x, z: great.z, radius: GREAT.radius, height: 41, turn: 1.2, buttress: 1, lean: 0 };
    taken.push([great.x, great.z, 6]);
    trunks.push({ ...trunk, far: Math.hypot(great.x, great.z), crown: { at: list(atTop(trunk)), radius: 8.5, turn: 2, hue: 0.1, value: 1, shape: 1 } });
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
  const slim: (TrunkItem & { far: number })[] = [];
  for (let i = 0; i < 900 && slim.length < (small ? 26 : 52); i++) {
    const far = random.between(SHAFT + 3.6, 34);
    const way = random() * Math.PI * 2;
    const [x, z] = [Math.cos(way) * far, Math.sin(way) * far];
    if (!taken.every(([a, b]) => Math.hypot(a - x, b - z) > 2.2)) continue;
    const along = (x * log.x + z * log.z) / Math.hypot(log.x, log.z);
    if (along > 4 && along < 40 && Math.abs(x * log.z - z * log.x) / Math.hypot(log.x, log.z) < 3.6) continue;
    taken.push([x, z, 0.5]);
    slim.push({ x, z, far, radius: random.between(0.09, 0.2), height: random.between(18, 33), turn: random() * 6.28, buttress: 0, lean: random.between(0, 0.02) });
  }
  // Nearest first, so what stands behind something else is never painted.
  return { trunks: trunks.sort((a, b) => a.far - b.far), slim: slim.sort((a, b) => a.far - b.far) };
}

/** Grows the forest, a little at a time so the page never stops answering. */
export function createGarden(air: Air, camera: PerspectiveCamera, small: boolean, onTimed?: (what: string, ms: number) => void) {
  const group = new Group();
  const items: Item[] = [];
  const { trunks, slim } = treeMap(small);
  /** Fewer plants on a phone. */
  const some = (n: number) => Math.max(1, Math.round(n * (small ? 0.55 : 1)));

  const sculptures = typeof Worker === 'undefined' ? null : orderSculptures(SEEDS);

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
    const corners = shapeOf(kind, detail).getAttribute('position');
    const skip = Math.max(1, Math.floor(corners.count / 60));
    let near = Infinity;
    for (let i = 0; i < corners.count; i += skip) {
      point.fromBufferAttribute(corners, i).multiplyScalar(size).applyQuaternion(turn);
      near = Math.min(near, Math.hypot(point.x + at[0], point.z + at[2]));
    }
    return near;
  }
  /** Wind and a little more, so a gust doesn't blow a leaf into somebody's way. */
  const CLEAR = SHAFT + 0.35;
  function plant(kind: Kind, plantings: readonly Planting[]) {
    for (const given of plantings) {
      let it = given;
      const far = Math.hypot(it.at[0], it.at[2]);
      const detail: Detail = far < 12.5 ? (small ? 1 : 0) : far < 20 ? 1 : 2;
      if (far < CLEAR + 4) {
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
    const jobs = [...beds.values()].map(({ kind, detail, list: all }) => () => void add(createFoliage(air, kind, detail, all.sort((a, b) => far(a) - far(b)))));
    beds.clear();
    return jobs;
  }

  // ---- small helpers for arranging ----

  /** The trunks nearest to a spot, for something to climb or sit on. */
  const near = (x: number, z: number, n = 1) => [...trunks, ...slim].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, n);
  /** Which way somebody at the middle of the shaft is, seen from here. */
  const inward = (x: number, z: number) => Math.atan2(-x, -z);
  const bark = (t: TrunkItem, y: number, yaw: number) => {
    const { at, radius } = trunkAt(t, y);
    return new Vector3(at.x + Math.sin(yaw) * radius * 0.94, y, at.z + Math.cos(yaw) * radius * 0.94);
  };
  /** A limb with leaves along it. */
  function limb(random: ReturnType<typeof createRandom>, points: Vector3[], radius: number, leafy: number, size = 1, end = 0.3) {
    const bough = createBough(air, points, radius, { seed: Math.floor(random() * 1000), end });
    add(bough);
    for (const t of twigs(random, points, some(leafy), radius, end)) plant(FIG, [{ ...t, size: t.size * size }]);
    return new CatmullRomCurve3([...points], false, 'centripetal');
  }
  /** A branch of leaves that comes in from the side, with no wood worth drawing. */
  function spray(random: ReturnType<typeof createRandom>, yaw: number, ahead: number, right: number, y: number, size = 1, twigsOn = 3) {
    const at = outside(yaw, ahead, right, y);
    const along = v3(outside(yaw, 0, -Math.sign(right) || 1, 0)).add(new Vector3(0, random.between(-0.15, 0.35), 0)).normalize();
    plant(FIG, fig(random, { at: list(at), along, size, twigs: twigsOn, hue: random.between(-0.2, 0.3), value: random.between(0.9, 1.1) }));
  }
  function palm(random: ReturnType<typeof createRandom>, at: { x: number; z: number }, y: number, kind: Kind, size: number, count = 11) {
    plant(kind, rosette(random, { at: [at.x, y, at.z], count: some(count), size, rise: kind === FAN ? 0.45 : 0.6 }));
    return { x: at.x, z: at.z, radius: size * 0.035 + 0.04, height: y, turn: random() * 6.28, buttress: 0, lean: 0 } satisfies TrunkItem;
  }

  // ---- animals ----

  function settle(home: Home, creature: Creature, reach: number) {
    const place = new Group();
    place.position.set(home.x, home.y, home.z);
    place.rotation.y = home.yaw;
    place.add(creature.group);
    return add(place, new Sphere(new Vector3(home.x, home.y, home.z), reach), { creature, step: (f) => creature.step?.(f) });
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
  const homeOf = (who: Home['who'], n = 0) => HOMES.filter((h) => h.who === who)[n];

  // ---- the zones ----

  type Job = () => void | Promise<void>;
  const zones: Record<Zone, () => Job[]> = {
    trees: () => {
      const sector = (x: number, z: number, n: number) => Math.floor(((Math.atan2(x, z) / Math.PI + 1) / 2) * (n - 0.001));
      const jobs: Job[] = [];
      const groups = <T,>(all: readonly T[], key: (t: T) => string) => {
        const found = new Map<string, T[]>();
        for (const t of all) found.set(key(t), [...(found.get(key(t)) ?? []), t]);
        return found;
      };
      for (const [key, some] of groups([...trunks.filter((t) => t.far < 58 || t.height > 42), ...slim], (t) => `${t.far < 19 ? 0 : t.far < 34 ? 1 : 2} ${t.height > 42 ? 'giant' : sector(t.x, t.z, 6)}`)) {
        const ball = new Sphere().setFromPoints(some.flatMap((t) => [new Vector3(t.x, 0, t.z), new Vector3(t.x, t.height, t.z)]));
        ball.radius += 3;
        jobs.push(() => void add(createTrunks(air, some, +key[0] as Detail), ball, { top: Math.max(...some.map((t) => t.height)) }));
      }
      for (const [key, some] of groups(trunks.filter((t) => t.crown), (t) => {
        const detail = t.far < (small ? 18 : 27) ? 0 : t.far < 56 ? 1 : 2;
        return `${detail} ${sector(t.x, t.z, detail === 2 ? 10 : 7)} ${t.far > 92 ? 1 : 0}`;
      })) {
        const crowns = some.map((t) => t.crown!);
        const ball = new Sphere().setFromPoints(crowns.map((c) => new Vector3(...c.at)));
        ball.radius += 12;
        jobs.push(() => void add(createCrowns(air, crowns, +key[0] as Detail), ball));
      }
      jobs.push(() => {
        // The twig the guide sleeps on, at the end of a limb of the nearest crown.
        const random = createRandom(77);
        limb(random, [v3(outside(YAW.home, 11.6, 8.4, 46.6)), v3(outside(YAW.home, 9.4, 6.2, 48.3)), v3(outside(YAW.home, 7.6, 4.4, 49.16)), v3({ ...PERCH, y: PERCH.y - 0.13 }), v3(outside(YAW.home, 7.2, 2.5, 49.22))], 0.075, 9, 0.55, 0.2);
        const flowers = createFlowers(air, PROJECTS.length);
        own.flowers = flowers;
        add(flowers.group, new Sphere(v3(outside(YAW.home, 9, 2, 49)), 9), { step: (f) => flowers.step?.(f) });
        const macaws = homeOf('macaws');
        settle(macaws, createMacaws(air, { count: small ? 4 : 7, seed: 5, span: 110 }), 62);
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
        for (let i = 0; i < some(13); i++) {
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
        const great = { ...v3(GREAT), radius: GREAT.radius };
        const face = inward(great.x, great.z);
        plant(MONSTERA, climber(random, { at: [great.x, 24, great.z], turn: face, high: 13, count: some(34), radius: great.radius, size: 1.05, around: 0.55 }));
        for (let i = 0; i < some(9); i++) {
          const yaw = face + random.between(-1, 1);
          const at = bark(trunks.find((t) => t.radius === GREAT.radius)!, random.between(29, 39.5), yaw);
          plant(BROMELIAD, bromeliad(random, { at: list(at), out: new Vector3(Math.sin(yaw), 0.3, Math.cos(yaw)), size: random.between(0.8, 1.3), young: i % 3 ? 0 : 1, hue: random.between(-0.2, 0.5) }));
        }
      });
      jobs.push(() => {
        // Leafy limbs of the neighbours, above and below and to both sides, so the page stands inside a crown.
        for (const [yaw, ahead, right, y, size] of [
          [YAW.about + 0.1, 9.6, 6.6, 40.4, 1.2], [YAW.about + 0.1, 9.2, 5.6, 36.6, 1.1], [YAW.about + 0.1, 10.5, -5.5, 41, 1.2], [YAW.about + 0.1, 12, 1.5, 41.6, 1.3], [YAW.about + 0.1, 10.5, 1.2, 35.6, 1],
          [YAW.about - 0.3, 9.4, 5.8, 38.2, 1.1], [YAW.about - 0.3, 10.2, 3.6, 33, 1.2], [YAW.about - 0.3, 11.5, -4, 39, 1.3], [YAW.about - 0.3, 9.5, 7.2, 34.6, 1.1],
          [YAW.about + 0.42, 9.2, 5.6, 32.9, 1.1], [YAW.about + 0.42, 10, 4.2, 28.4, 1.2], [YAW.about + 0.42, 9.8, 0.6, 33.6, 1], [YAW.about + 0.42, 10.8, -4.4, 32, 1.2], [YAW.about + 0.42, 9.4, 6.4, 29.6, 1],
          [YAW.about, 9.6, -7.4, 32.4, 1.1], [YAW.about, 9.8, 7.6, 31.4, 1.1], [YAW.about, 11.5, -2.4, 30.2, 1.2], [YAW.about, 11, 3.4, 30.4, 1.2],
        ] as const)
          spray(random, yaw, ahead, right, y, size * random.between(0.9, 1.15), some(4));
      });
      jobs.push(() => {
        const toucan = homeOf('toucan');
        settle(toucan, createToucan(air, { seed: 4 }), 2.4);
        turned.setFromAxisAngle(UP, toucan.yaw);
        const way = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(turned).add(v3(toucan));
        limb(random, [way(4.2, -0.6, -1.4), way(2.6, -0.28, -0.5), way(1.15, 0, 0)], 0.1, 12, 0.8, 0.6);
      });
      jobs.push(async () => {
        const made = await sculptures?.sloth;
        const at = homeOf('sloth');
        const sloth = createSloth(air, { seed: SEEDS.sloth, made: made ?? undefined });
        settle(at, sloth, 3.4);
        dress(random, at, sloth.twigs, 0.8);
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
        makers[i % makers.length](yaw, y);
        // Behind every leaf there's some depth: whatever climbs the trunk nearest to it.
        const behind = outside(LEAVES[i].yaw, 13.5, LEAVES[i].words === 'left' ? 4.6 : -4.6, 0);
        for (const t of near(behind.x, behind.z, 2)) plant(MONSTERA, climber(random, { at: [t.x, Math.max(0, y - 6), t.z], turn: inward(t.x, t.z), high: 10, count: some(18), radius: t.radius, size: 0.95, around: 0.6 }));
      }
      function cornerOfFigs(yaw: number, y: number) {
        const toucan = homeOf('toucan', 1);
        settle(toucan, createToucan(air, { seed: 12 }), 2.4);
        turned.setFromAxisAngle(UP, toucan.yaw);
        const way = (x: number, h: number, z: number) => new Vector3(x, h, z).applyQuaternion(turned).add(v3(toucan));
        const curve = limb(random, [way(5, -0.9, -2), way(2.8, -0.3, -0.6), way(1.15, 0, 0)], 0.13, 16, 0.9, 0.5);
        for (const t of [0.15, 0.4, 0.62]) plant(BROMELIAD, bromeliad(random, { at: list(curve.getPointAt(t).add(new Vector3(0, 0.08, 0))), out: UP, size: 0.8, young: 1, hue: 0.3 }));
        for (const [ahead, right, up, size] of [[9.4, 5.2, 1.9, 1.2], [9, 4.4, -2.2, 1.1], [10.6, 0.6, 2.6, 1.1], [11, -1.4, -2.4, 1.2]] as const) spray(random, yaw + 0.3, ahead, right, y + up, size, some(4));
      }
      function cornerOfPalms(yaw: number, y: number) {
        settle(homeOf('morphos', 0), createMorphos(air, { count: some(7), seed: 3, spread: [1.5, 1.3, 0.9] }), 4);
        for (const [ahead, right, up, size, kind] of [[11.4, 4.4, -1.6, 3.4, PALM], [12.6, -1.2, 0.6, 3.6, PALM], [10.6, 1.8, -3.2, 1.9, FAN], [14, 5.6, 1.6, 3.6, PALM], [11, -3.6, -3.4, 2, FAN]] as const)
          palms.push(palm(random, outside(yaw + 0.2, ahead, right, 0), y + up, kind, size));
      }
      function cornerOfMonsteras(yaw: number, y: number) {
        settle(homeOf('frog'), createFrog(air, { seed: 6 }), 2);
        for (const [ahead, right, radius] of [[11.2, 3.6, 0.34], [12.4, -0.6, 0.28], [10.4, 6, 0.22]] as const) {
          const at = outside(yaw + 0.25, ahead, right, 0);
          palms.push({ x: at.x, z: at.z, radius, height: 31, turn: random() * 6.28, buttress: 0.1, lean: 0 });
          plant(MONSTERA, climber(random, { at: [at.x, y - 5, at.z], turn: inward(at.x, at.z), high: 8.5, count: some(24), radius, size: 1.15, around: 0.62 }));
        }
        plant(FERN, rosette(random, { at: list(outside(yaw + 0.3, 9.6, 2.9, y - 1.9)), count: some(10), size: 1, rise: 0.25 }));
      }
      function cornerOfBromeliads(yaw: number, y: number) {
        const at = homeOf('frog', 1);
        turned.setFromAxisAngle(UP, at.yaw);
        const way = (x: number, h: number, z: number) => new Vector3(x, h, z).applyQuaternion(turned).add(v3(at));
        const path = [way(4.6, -1.5, -1.6), way(2.4, -0.55, -0.35), way(0.4, -0.12, 0.1), way(-1.8, 0.1, -0.3), way(-4, 0.7, -1.6)];
        const curve = limb(random, path, 0.19, 12, 0.8, 0.75);
        settle({ ...at, y: at.y + 0.5 }, createFrog(air, { seed: 15 }), 2);
        for (const t of [0.1, 0.24, 0.55, 0.7, 0.9]) plant(BROMELIAD, bromeliad(random, { at: list(curve.getPointAt(t).add(new Vector3(0, -0.02, 0))), out: new Vector3(random.between(-0.4, 0.4), -0.2, 0.9).applyQuaternion(turned), size: random.between(0.85, 1.2), young: 1, hue: random.between(-0.1, 0.5) }));
        for (const t of [0.35, 0.82]) plant(FERN, rosette(random, { at: list(curve.getPointAt(t).add(new Vector3(0, -0.16, 0))), count: 8, size: 0.9, rise: 0 }));
        palms.push(palm(random, outside(yaw + 0.2, 13, 1, 0), y - 1, PALM, 3.6));
        palms.push(palm(random, outside(yaw + 0.2, 11.6, 5.2, 0), y - 3.4, FAN, 2));
      }
      function cornerOfHeliconias(yaw: number, y: number) {
        settle(homeOf('morphos', 1), createMorphos(air, { count: some(5), seed: 21, spread: [1.4, 1.1, 0.8] }), 4);
        for (const [ahead, right, size] of [[10.8, 2.4, 2.7], [11.8, -1.8, 2.5], [12.2, 5.4, 2.9]] as const) {
          const { x, z } = outside(yaw + 0.25, ahead, right, 0);
          const clump = heliconia(random, { at: [x, floorAt(x, z), z], size: size * (y / 7), leaves: some(9), flowers: 3, facing: inward(x, z), hue: random.between(-0.1, 0.3) });
          plant(HELICONIA, clump.leaves);
          plant(HELICONIA_FLOWER, clump.flowers);
        }
        const at = outside(yaw + 0.25, 10.4, -3.6, 0);
        palms.push(palm(random, at, y - 2.2, FERN, 2.4, 13));
      }
      jobs.push(() => {
        // Between the corners: climbers on the nearest trunks, and palms under the trees.
        for (const t of [...trunks, ...slim].filter((t) => t.far < 24)) {
          if (random() < 0.3) continue;
          const from = random.between(1, 15);
          plant(MONSTERA, climber(random, { at: [t.x, from, t.z], turn: inward(t.x, t.z) + random.between(-0.5, 0.5), high: random.between(4, 9), count: some(t.far < 15 ? 15 : 10), radius: t.radius, size: random.between(0.7, 1.05), around: 0.7 }));
          if (random() < 0.4) {
            const yaw = inward(t.x, t.z) + random.between(-0.8, 0.8);
            plant(FERN, rosette(random, { at: list(bark(t, random.between(5, 26), yaw)), count: 8, size: random.between(0.7, 1.2), rise: 0.1 }));
          }
        }
        for (let i = 0; i < some(20); i++) {
          const far = random.between(12, 25);
          const way = random() * 6.28;
          palms.push(palm(random, { x: Math.cos(way) * far, z: Math.sin(way) * far }, random.between(3, 17), random() < 0.6 ? PALM : FAN, random.between(2, 3.4), 9));
        }
      });
      jobs.push(() => void add(createTrunks(air, palms, 1), new Sphere(new Vector3(0, 14, 0), 1e3)));
      jobs.push(() => {
        const lianas: LianaItem[] = [];
        for (let i = 0; i < some(22); i++) {
          const way = random() * 6.28;
          const far = random.between(SHAFT + 2.6, 17);
          const other = way + random.between(-0.35, 0.35);
          const out = far + random.between(-0.5, 4);
          lianas.push({ from: new Vector3(Math.cos(way) * far, random.between(26, 37), Math.sin(way) * far), to: new Vector3(Math.cos(other) * out, random.between(2, 20), Math.sin(other) * out), sag: random.between(0.2, 2.5), radius: random.between(0.02, 0.06) });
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
        const ground = createGround(air);
        add(ground.group, new Sphere(new Vector3(0, 0, 0), 1e3), { step: ground.step && ((f) => ground.step!(f)) });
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
      });
      jobs.push(() => {
        const { yaw } = GIANT;
        // Round the log, and out of its way: ferns, heliconias and mushrooms.
        for (const [ahead, right, size] of [[8.9, 3.5, 1.15], [9.8, 4.4, 1.4], [9.2, -3.4, 1.1], [11, -4.3, 1.5], [12.6, 4.1, 1.5], [8.1, 4.9, 0.85]] as const) {
          const { x, z } = outside(yaw, ahead, right, 0);
          plant(FERN, rosette(random, { at: [x, floorAt(x, z), z], count: some(12), size, rise: 0.35 }));
          plant(CROZIER, rosette(random, { at: [x, floorAt(x, z), z], count: 3, size: size * 0.6, rise: 0.95 }));
        }
        for (const [ahead, right, size] of [[13.5, 6.4, 1.9], [12.5, -7, 1.9], [17, -6.5, 2.2], [18, 7.5, 2.2]] as const) {
          const { x, z } = outside(yaw, ahead, right, 0);
          const clump = heliconia(random, { at: [x, floorAt(x, z), z], size, leaves: some(8), flowers: 2, facing: inward(x, z) });
          plant(HELICONIA, clump.leaves);
          plant(HELICONIA_FLOWER, clump.flowers);
        }
      });
      jobs.push(async () => {
        const made = await sculptures?.jaguar;
        const at = homeOf('jaguar');
        const jaguar = createJaguar(air, { seed: SEEDS.jaguar, made: made ?? undefined });
        settle(at, jaguar, 5);
        dress(random, at, jaguar.twigs, 0.85);
        for (const [ahead, right, size] of [[9.2, 5.6, 1.4], [8.6, -0.6, 1], [9.8, 1.6, 1.3], [10.8, -3.2, 1.5]] as const) {
          const { x, z } = outside(at.yaw + 0.25, ahead, right, 0);
          plant(FERN, rosette(random, { at: [x, floorAt(x, z), z], count: some(11), size, rise: 0.4 }));
        }
        const { x, z } = outside(at.yaw + 0.25, 12.4, 4.2, 0);
        const clump = heliconia(random, { at: [x, floorAt(x, z), z], size: 2, leaves: some(8), flowers: 3, facing: inward(x, z) });
        plant(HELICONIA, clump.leaves);
        plant(HELICONIA_FLOWER, clump.flowers);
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
        // Litter lies flat under everybody's feet, so it may lie in the shaft as well.
        const litter: Planting[] = [];
        scatter(some(420), 1, 19, (x, z) => litter.push(lay(random, { x, z, size: random.between(0.7, 1.3) })));
        for (let s = 0; s < 4; s++) {
          const quarter = litter.filter((p) => Math.floor(((Math.atan2(p.at[0], p.at[2]) / Math.PI + 1) / 2) * 3.999) === s);
          if (quarter.length) add(createFoliage(air, LITTER, small ? 2 : 1, quarter));
        }
        scatter(some(120), 8, 22, (x, z) => plant(SEEDLING, [lay(random, { x, z, size: random.between(0.5, 1.1) })]));
        scatter(some(46), 8, 15, (x, z) => plant(MUSHROOM, [lay(random, { x, z, size: random.between(0.6, 1.2) })]));
        scatter(some(26), 9.5, 24, (x, z) => plant(FERN, rosette(random, { at: [x, floorAt(x, z), z], count: some(9), size: random.between(0.7, 1.4), rise: 0.35 })));
        scatter(some(9), 13, 24, (x, z) => {
          const clump = heliconia(random, { at: [x, floorAt(x, z), z], size: random.between(1.2, 2.2), leaves: some(7), flowers: 1, facing: inward(x, z) });
          plant(HELICONIA, clump.leaves);
          plant(HELICONIA_FLOWER, clump.flowers);
        });
        for (const t of trunks.filter((t) => t.far < 26))
          for (let i = 0; i < 4; i++) plant(ROOT, [layRoot(random, { x: t.x, z: t.z, yaw: random() * 6.28, size: random.between(0.7, 1.3) })]);
      });
      return jobs;
    },
  };

  const grown = new Map<Zone, Promise<void>>();
  /** Zones grow one after another, because they share the beds. */
  let last: Promise<void> = Promise.resolve();
  /** Gives the browser a turn. */
  const breathe = () => new Promise<void>((done) => setTimeout(done, 0));

  return {
    group,
    items,
    leaves,
    own,
    trunks,
    slim,
    /** Grows a zone once, however often it's asked for. `ready` is given what's new, so it can be got ready to draw. */
    grow(which: Zone, { hurry, ready }: { hurry(): boolean; ready(fresh: Item[]): Promise<void> }) {
      let going = grown.get(which);
      if (!going) {
        going = last = last.then(async () => {
          zone = which;
          const run = async (jobs: Job[], fresh: Item[]) => {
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
              if (!hurry()) await breathe();
            }
          };
          const fresh: Item[] = [];
          await run(zones[which](), fresh);
          await run(flush(), fresh);
          await ready(fresh);
        });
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

const SEEDS = { sloth: 9, jaguar: 2 };
/** The great tree stands this far ahead and to the right, seen along /about. */
const GREAT_AHEAD = 14;
const GREAT_RIGHT = 6.2;
