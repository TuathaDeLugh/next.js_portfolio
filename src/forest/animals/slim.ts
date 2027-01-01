import { BufferAttribute, type BufferGeometry, Float16BufferAttribute } from 'three';

/** How an attribute may be kept: in whole steps from -1 to 1, from 0 to 1, as small whole numbers, as shares of one, or with fewer digits. */
type Way = 'signed' | 'unit' | 'whole' | 'shares' | 'half';

/** Makes the corners of a furry skin take up less than half the room, so that sending them to the graphics card isn't felt. What isn't named stays as it is. */
export function slim(geometry: BufferGeometry, ways: Readonly<Record<string, Way>>) {
  for (const [name, way] of Object.entries(ways)) {
    const old = geometry.getAttribute(name);
    const { itemSize: size, count } = old;
    const from = old.array;
    if (way === 'half') {
      // An older browser doesn't know such numbers, and keeps the long ones.
      if ('Float16Array' in globalThis) geometry.setAttribute(name, new Float16BufferAttribute(from, size));
      continue;
    }
    // Four bytes each, which is what graphics cards like.
    const to = way === 'signed' ? new Int8Array(count * 4) : new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) {
      let left = 255;
      let most = 0;
      for (let c = 0; c < size; c++) {
        const v = from[i * size + c];
        const kept = way === 'signed' ? Math.round(v * 127) : way === 'whole' ? v : Math.round(Math.min(1, Math.max(0, v)) * 255);
        to[i * 4 + c] = kept;
        left -= kept;
        if (kept > to[i * 4 + most]) most = c;
      }
      // Shares have to add up, or the skin would be pulled towards the middle of the world.
      if (way === 'shares') to[i * 4 + most] += left;
    }
    geometry.setAttribute(name, new BufferAttribute(to, 4, way !== 'whole'));
  }
  return geometry;
}

/** Keeps places in a grid, to find out quickly whether there's anybody near. */
export function createNear(cell: number) {
  const cells = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
  return {
    add(x: number, y: number, z: number, which: number) {
      const k = key(x, y, z);
      const list = cells.get(k);
      if (list) list.push(which);
      else cells.set(k, [which]);
    },
    /** Hears about everybody within one cell. Stops when `hear` says true. */
    each(x: number, y: number, z: number, hear: (which: number) => boolean | void) {
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const which of cells.get(key(x + i * cell, y + j * cell, z + k * cell)) ?? []) if (hear(which)) return true;
      return false;
    },
  };
}
