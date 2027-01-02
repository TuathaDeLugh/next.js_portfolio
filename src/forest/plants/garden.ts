import { bunched, type FlowerKind, type Growth } from '../../content/garden';
import type { Kind, Planting } from '../foliage';
import { createRandom } from '../kit';
import { outside, YAW } from '../places';
import { FERN, rosette } from './fern';
import { floorAt, lay, waterAt } from './floor';
import { HELICONIA, HELICONIA_FLOWER, heliconia } from './heliconia';
import { HOTLIPS } from './hotlips';
import { ORCHID } from './orchid';

/** Something that already stands on the floor. */
interface Stands {
  x: number;
  z: number;
  radius: number;
}
type Random = ReturnType<typeof createRandom>;

/** More plants than this would only cost frames. */
const MOST = 3000;
/** All of what the two pages can see. */
const ROUND = [-0.95, 0.95] as const;
const dry = (x: number, z: number) => waterAt(x, z) < -0.03;

/** A spot in front of the garden's two pages, away from the creek and the trunks. `near` and `far` are metres from the middle of the shaft, `from` and `to` how far round to the left. */
function spot(random: Random, stands: readonly Stands[], near: number, far: number, [from, to]: readonly [number, number], taken: readonly { x: number; z: number }[] = [], room = 0) {
  let found = { x: 0, z: 0 };
  for (let tries = 0; tries < 24; tries++) {
    // Evenly spread over the ground, which has more room further off.
    found = outside(YAW.garden + random.between(from, to), Math.sqrt(random.between(near * near, far * far)), 0, 0);
    const { x, z } = found;
    if (dry(x, z) && stands.every((t) => Math.hypot(t.x - x, t.z - z) > t.radius * 1.4 + 0.15) && taken.every((t) => Math.hypot(t.x - x, t.z - z) > room)) return found;
  }
  return found;
}

/**
 * A fern for each commit in my own account. In SailorLabs small hot lips, and every hundred of those make way for one of medium size.
 * Each has a number, and that decides where it stands. So a new one comes up, and the others stay where they were.
 */
export function ownPlants({ own, labs }: Growth, stands: readonly Stands[]): [Kind, Planting[]][] {
  const ferns = Array.from({ length: Math.min(own, MOST) }, (_, i) => {
    const random = createRandom(51_000 + i * 7);
    const { x, z } = spot(random, stands, 7.2, 25, ROUND);
    return rosette(random, { at: [x, floorAt(x, z), z], count: 5, size: random.between(0.34, 0.72), rise: 0.45 });
  }).flat();
  const { medium, small } = bunched(labs);
  const lips = Array.from({ length: small }, (_, i) => {
    const random = createRandom(900_000 + i * 7);
    const { x, z } = spot(random, stands, 7.4, 17, ROUND);
    return lay(random, { x, z, size: random.between(0.6, 1), follow: 0.4 });
  });
  const taken: { x: number; z: number }[] = [];
  for (let i = 0; i < Math.min(medium, MOST); i++) {
    const random = createRandom(700_000 + i * 7);
    // Behind the visitors' flowers, and with room to be seen one by one.
    const at = spot(random, stands, 9.6, 17, ROUND, taken, 1.9);
    taken.push(at);
    lips.push(lay(random, { ...at, size: random.between(1.8, 2.3), follow: 0.15 }));
  }
  return [[FERN, ferns], [HOTLIPS, lips]];
}

/** A number from a name, the same one every time. */
const seedOf = (id: string) => [...id].reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) >>> 0, 7) % 1e9;

/** The flowers of visitors, right in front of the page where they're planted, beside its words. The name of a flower decides where it stands. */
export function visitorsPlants(flowers: readonly { id: string; kind: FlowerKind }[], stands: readonly Stands[]): [Kind, Planting[]][] {
  const beds: Record<'leaves' | 'heads' | 'lips' | 'orchids', Planting[]> = { leaves: [], heads: [], lips: [], orchids: [] };
  const taken: { x: number; z: number }[] = [];
  // The oldest picks its spot first, so a new one never pushes it aside.
  for (const { id, kind } of [...flowers].reverse()) {
    const random = createRandom(seedOf(id));
    const at = spot(random, stands, 8, 12, [-0.5, 0.1], taken, 0.7);
    taken.push(at);
    const { x, z } = at;
    const facing = Math.atan2(-x, -z);
    if (kind === 'heliconia') {
      const clump = heliconia(random, { at: [x, floorAt(x, z), z], size: 1, leaves: 5, flowers: 2, facing });
      beds.leaves.push(...clump.leaves);
      beds.heads.push(...clump.flowers);
    } else if (kind === 'hotlips') beds.lips.push(lay(random, { x, z, size: 1.3, yaw: facing + random.between(-0.5, 0.5), follow: 0.3 }));
    else beds.orchids.push(lay(random, { x, z, size: 1.5, yaw: facing + random.between(-0.4, 0.4), follow: 0.2, hue: 0, value: 1.05 }));
  }
  return [[HELICONIA, beds.leaves], [HELICONIA_FLOWER, beds.heads], [HOTLIPS, beds.lips], [ORCHID, beds.orchids]];
}
