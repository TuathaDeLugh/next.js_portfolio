import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { FlowerKind } from '../../content/garden';
import { shapeOf } from '../foliage';
import { SHAFT } from '../places';
import { ownPlants, visitorsPlants } from './garden';

const KINDS: FlowerKind[] = ['heliconia', 'hotlips', 'orchid'];
const flowers = Array.from({ length: 90 }, (_, i) => ({ id: `flower-${i * 977}`, kind: KINDS[i % 3] }));

describe('the garden', () => {
  it('has one plant for each commit, and a new one moves none of the others', () => {
    const [[, ferns], [, lips]] = ownPlants({ own: 20, labs: 30, flowers: [] }, []);
    const [[, more], [, moreLips]] = ownPlants({ own: 21, labs: 31, flowers: [] }, []);
    expect([ferns.length, lips.length, moreLips.length]).toEqual([100, 30, 31]);
    expect(more.slice(0, 100)).toEqual(ferns);
    expect(moreLips.slice(0, 30)).toEqual(lips);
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
