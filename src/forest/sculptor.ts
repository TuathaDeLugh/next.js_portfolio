import type { BufferGeometry } from 'three';
import { sculptFrog } from './animals/frog';
import { sculptJaguar } from './animals/jaguar';
import { sculptSloth } from './animals/sloth';
import { sculptToucan } from './animals/toucan';

// Runs beside the page, in a worker. The sloth and the jaguar are shaped out of soft lumps, which takes long enough to make a flight stumble.

function pack(geometry: BufferGeometry) {
  const { attributes, index, boundingSphere } = geometry;
  return {
    index: index?.array ?? null,
    attributes: Object.entries(attributes).map(([name, a]) => ({ name, array: a.array, size: a.itemSize, normalized: a.normalized })),
    ball: boundingSphere && { ...boundingSphere.center, r: boundingSphere.radius },
  };
}
export type Packed = ReturnType<typeof pack>;
export interface Order {
  sloth: number;
  jaguar: number;
  /** Whether their fine coats are wanted too. */
  fine: boolean;
}
/** In the order you'd meet them on the way down, the quick ones first. */
const FINE = {
  toucan: () => sculptToucan('rich'),
  frog: () => sculptFrog('rich'),
  sloth: ({ sloth }: Order) => sculptSloth(sloth, 'rich'),
  jaguar: ({ jaguar }: Order) => sculptJaguar(jaguar, 'rich').geometry,
};
export type Fine = keyof typeof FINE;
export type Delivery = { who: 'sloth'; skin: Packed } | { who: 'fine'; name: Fine; skin: Packed; left: number } | { who: 'jaguar'; skin: Packed; list: Float32Array<ArrayBuffer>; cells: Uint16Array<ArrayBuffer> };

self.onmessage = ({ data }: MessageEvent<Order>) => {
  // The numbers are handed over, not copied.
  const send = (made: Delivery) => self.postMessage(made, { transfer: [...made.skin.attributes, { array: made.skin.index }].flatMap(({ array }) => (array ? [array.buffer] : [])) });
  // The sloth is higher up, so it's likely to be seen first.
  send({ who: 'sloth', skin: pack(sculptSloth(data.sloth)) });
  const { geometry, list, cells } = sculptJaguar(data.jaguar);
  send({ who: 'jaguar', skin: pack(geometry), list, cells });
  if (!data.fine) return;
  // Coats made hair by hair and feather by feather. Nobody waits for these: the animals are there already, and put them on when they're done.
  const names = Object.keys(FINE) as Fine[];
  names.forEach((name, i) => send({ who: 'fine', name, skin: pack(FINE[name](data)), left: names.length - 1 - i }));
};
