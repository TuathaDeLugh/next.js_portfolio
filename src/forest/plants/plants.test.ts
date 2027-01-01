import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { type Kind, type Level, mend } from '../foliage';
import { BROMELIAD } from './bromeliad';
import { CACAO, CACAO_LEAF } from './cacao';
import { HAND, STONE, TWIGS, WINDFALL } from './debris';
import { CROZIER, FERN } from './fern';
import { FIG } from './fig';
import { floorAt, LITTER, MUSHROOM, ROOT, SEEDLING, waterAt } from './floor';
import { BRACKET, CUPS } from './fungi';
import { HELICONIA, HELICONIA_FLOWER } from './heliconia';
import { HOTLIPS } from './hotlips';
import { MONSTERA } from './monstera';
import { BEARD, MOSS, SELAGINELLA } from './moss';
import { ORCHID } from './orchid';
import { FAN, HEART, PALM } from './palm';
import { PASSION_FLOWER, PASSION_LEAF } from './passion';
import { PHILODENDRON } from './philodendron';
import { bedAt } from './stream';

const KINDS: Record<string, Kind> = { BEARD, BRACKET, BROMELIAD, CACAO, CACAO_LEAF, CROZIER, CUPS, FAN, FERN, FIG, HAND, HEART, HELICONIA, HELICONIA_FLOWER, HOTLIPS, LITTER, MONSTERA, MOSS, MUSHROOM, ORCHID, PALM, PASSION_FLOWER, PASSION_LEAF, PHILODENDRON, ROOT, SEEDLING, SELAGINELLA, STONE, TWIGS, WINDFALL };
/** Triangles that the kinds of the first version had, from near to far. Anybody without a real graphics card may not get more. */
const FIRST: Record<string, [number, number, number]> = { FERN: [516, 0, 0] };

describe('the plants', () => {
  it.each(Object.keys(KINDS))('%s is whole at every level: no broken numbers, no corner without a direction, and its faces look outwards', (name) => {
    const many: number[] = [];
    for (const level of [0, 1, 2, 3] as Level[]) {
      const g = mend(KINDS[name].geometry(level));
      const [at, n, a] = ['position', 'normal', 'a'].map((key) => g.getAttribute(key));
      for (const list of [at, n, a]) expect(list.array.every(Number.isFinite), `${name} ${level}`).toBe(true);
      const index = g.index!;
      many.push(index.count / 3);
      const [p, q, r, o] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
      let [right, all] = [0, 0];
      for (let i = 0; i < index.count; i += 3) {
        const [x, y, z] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        p.fromBufferAttribute(at, x);
        q.fromBufferAttribute(at, y).sub(p);
        r.fromBufferAttribute(at, z).sub(p);
        q.cross(r);
        const size = q.length();
        for (const v of [x, y, z]) {
          o.fromBufferAttribute(n, v);
          if (size > 1e-9) expect(o.length(), `${name} ${level} has a corner without a direction`).toBeGreaterThan(0.5);
        }
        o.fromBufferAttribute(n, x).add(r.fromBufferAttribute(n, y)).add(r.fromBufferAttribute(n, z));
        all += size;
        if (q.dot(o) > 0) right += size;
      }
      // The shader lights the two sides differently, so a shape that's inside out would be dark where the sun falls.
      expect(right / all, `${name} ${level} faces the right way`).toBeGreaterThan(0.97);
    }
    // Each step away is lighter than the last.
    expect([...many].sort((a, b) => b - a), name).toEqual(many);
    if (FIRST[name]) expect(many[1]).toBeLessThanOrEqual(FIRST[name][0]);
  });
});

describe('the creek', () => {
  it('has water in the middle of its bed and dry land on both sides, all the way', () => {
    for (let x = -28; x <= 28; x += 0.25)
      for (let z = -12; z <= 12; z += 0.25) {
        const off = bedAt(x, z);
        if (off < 0.6) expect(waterAt(x, z), `${x}, ${z}`).toBeGreaterThan(0.05);
        if (off > 1.5 && off < 1.9) expect(waterAt(x, z), `${x}, ${z}`).toBeLessThan(0);
      }
  });
  it('leaves the ground low enough for the camera', () => {
    for (let a = 0; a < 6.3; a += 0.1) for (let r = 0; r < 8; r += 0.5) expect(floorAt(Math.cos(a) * r, Math.sin(a) * r)).toBeLessThan(0.45);
  });
});
