import type { BufferGeometry } from 'three';
import { sculptJaguar } from './animals/jaguar';
import { sculptSloth } from './animals/sloth';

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
}
export type Delivery = { who: 'sloth'; skin: Packed } | { who: 'jaguar'; skin: Packed; list: Float32Array<ArrayBuffer>; cells: Uint16Array<ArrayBuffer> };

self.onmessage = ({ data }: MessageEvent<Order>) => {
  const send = (made: Delivery) => self.postMessage(made);
  // The sloth is higher up, so it's likely to be seen first.
  send({ who: 'sloth', skin: pack(sculptSloth(data.sloth)) });
  const { geometry, list, cells } = sculptJaguar(data.jaguar);
  send({ who: 'jaguar', skin: pack(geometry), list, cells });
};
