import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type { Delivery, Fine, Order, Packed } from './sculptor';

const unpack = ({ index, attributes, ball }: Packed) => {
  const geometry = new BufferGeometry();
  for (const { name, array, size, normalized } of attributes) geometry.setAttribute(name, new BufferAttribute(array, size, normalized));
  if (index) geometry.setIndex(new BufferAttribute(index, 1));
  if (ball) geometry.boundingSphere = new Sphere(new Vector3(ball.x, ball.y, ball.z), ball.r);
  return geometry;
};

/** A promise, and the way to keep it from outside. */
function later<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

/** Has the two heaviest animals shaped in the background. Gives null where that can't be done, and then they're shaped on the spot. */
export function orderSculptures(order: Order) {
  let worker: Worker;
  const waiting = { sloth: later<BufferGeometry | null>(), jaguar: later<{ geometry: BufferGeometry; list: Float32Array<ArrayBuffer>; cells: Uint16Array<ArrayBuffer> } | null>() };
  /** Finer coats, which come later. */
  const fine: Record<Fine, ReturnType<typeof later<BufferGeometry>>> = { toucan: later(), frog: later(), sloth: later(), jaguar: later() };
  const giveUp = () => {
    waiting.sloth.resolve(null);
    waiting.jaguar.resolve(null);
  };
  try {
    worker = new Worker(new URL('./sculptor.ts', import.meta.url), { type: 'module' });
    worker.onerror = giveUp;
    worker.onmessage = ({ data }: MessageEvent<Delivery>) => {
      if (data.who === 'sloth') waiting.sloth.resolve(unpack(data.skin));
      else if (data.who === 'jaguar') waiting.jaguar.resolve({ geometry: unpack(data.skin), list: data.list, cells: data.cells });
      else fine[data.name].resolve(unpack(data.skin));
      if (data.who === 'fine' ? !data.left : data.who === 'jaguar' && !order.fine) worker.terminate();
    };
    worker.postMessage(order);
  } catch {
    giveUp();
  }
  return { sloth: waiting.sloth.promise, jaguar: waiting.jaguar.promise, dress: (name: Fine, animal: { wear(coat: BufferGeometry): void }) => void fine[name].promise.then((coat) => animal.wear(coat)), dispose: () => worker?.terminate() };
}
