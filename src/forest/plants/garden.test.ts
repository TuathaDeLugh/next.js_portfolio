import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { FlowerKind } from '../../content/garden';
import { shapeOf } from '../foliage';
import { SHAFT } from '../places';
import { ownPlants, visitorsPlants } from './garden';

const KINDS: FlowerKind[] = ['heliconia', 'hotlips', 'orchid'];
const flowers = Array.from({ length: 90 }, (_, i) => ({ id: `flower-${i * 977}`, kind: KINDS[i % 3] }));

describe('the garden', () => {
  it('has a fern for each commit of my own, and a new one moves none of the others', () => {
    const [[, ferns]] = ownPlants({ own: 20, labs: 0, flowers: [] }, []);
    const [[, more]] = ownPlants({ own: 21, labs: 0, flowers: [] }, []);
    expect([ferns.length, more.length]).toEqual([100, 105]);
    expect(more.slice(0, 100)).toEqual(ferns);
  });
  it('turns every hundred small hot lips into one of medium size', () => {
    const sizes = (labs: number) => ownPlants({ own: 0, labs, flowers: [] }, [])[1][1];
    const count = (labs: number) => [sizes(labs).filter((l) => l.size > 1.5).length, sizes(labs).filter((l) => l.size < 1.5).length];
    expect([0, 1, 99, 100, 101, 1621].map(count)).toEqual([[0, 0], [0, 1], [0, 99], [1, 0], [1, 1], [16, 21]]);
    // The ones that were there stay where they are.
    expect(sizes(1622).filter((l) => l.size > 1.5)).toEqual(sizes(1621).filter((l) => l.size > 1.5));
  });
  it('keeps visitors’ flowers where they are when a new one comes', () => {
    // The newest comes first.
    const before = visitorsPlants(flowers.slice(1), []);
    visitorsPlants(flowers, []).forEach(([, all], i) => expect(all.slice(0, before[i][1].length)).toEqual(before[i][1]));
  });
  it('leaves the shaft clear', () => {
    const p = new Vector3();
    let near = Infinity;
    for (const [kind, all] of visitorsPlants(flowers, [])) {
      const at = shapeOf(kind, 0, 'rich').getAttribute('position');
      for (const one of all)
        for (let i = 0; i < at.count; i += 5) {
          p.fromBufferAttribute(at, i).multiplyScalar(one.size).applyQuaternion(one.turn);
          near = Math.min(near, Math.hypot(p.x + one.at[0], p.z + one.at[2]));
        }
    }
    expect(near).toBeGreaterThan(SHAFT + 0.2);
  });
});
