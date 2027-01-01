import { Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { createAir, type Frame } from '../kit';
import { createMorphos } from './morphos';

const frame = (): Frame => ({ time: 0, dt: 1 / 60, eye: new Vector3(0, 0, 6), scare: new Vector4(0, 0, -1, 0), balls: [], night: 0 });

describe('morphos', () => {
  const spread: [number, number, number] = [1.9, 1, 1.5];

  it('never touch, never jump and never get lost in a minute', () => {
    for (const seed of [1, 5, 9]) {
      const morphos = createMorphos(createAir(), { count: 7, seed, spread, perches: [new Vector3(0, 0, 0), new Vector3(0.8, -0.3, 0.2)] });
      const now = frame();
      let [closest, longest, furthest, rested] = [9, 0, 0, 0];
      const before = morphos.bodies.map((b) => ({ ...b }));
      for (let i = 0; i < 3600; i++) {
        now.time = i / 60;
        // Now and then the pointer sweeps through.
        now.scare.set(Math.sin(i / 90) * 0.3, 0, -1, i % 1200 > 900 ? 1 : 0);
        morphos.step!(now);
        morphos.bodies.forEach((a, n) => {
          for (const b of morphos.bodies.slice(0, n)) closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - a.r - b.r);
          const moved = Math.hypot(a.x - before[n].x, a.y - before[n].y, a.z - before[n].z);
          longest = Math.max(longest, moved);
          if (moved < 0.0005) rested++;
          furthest = Math.max(furthest, Math.hypot(a.x / spread[0], a.y / spread[1], a.z / spread[2]));
          Object.assign(before[n], a);
        });
      }
      console.log({ seed, closest, longest, furthest, rested });
      expect(closest).toBeGreaterThan(0);
      expect(longest).toBeLessThan(0.12);
      expect(furthest).toBeLessThan(2.6);
      expect(rested).toBeGreaterThan(60);
    }
  });

  it('stand still when Motion is off', () => {
    const morphos = createMorphos(createAir(), { count: 5, seed: 2, spread });
    const before = morphos.bodies.map((b) => ({ ...b }));
    morphos.step!({ ...frame(), dt: 0 });
    expect(morphos.bodies).toEqual(before);
  });
});
