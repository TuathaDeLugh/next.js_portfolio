import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { easeParts, type Level, LEVELS_OF_FINISH, metresOf } from './finish';
import { flashes } from './motes';
import { southernCross } from './sky';

describe('the finishing pass', () => {
  it('comes and goes in small steps, and ends exactly where it should', () => {
    const parts = { shade: 1, air: 1, glow: 1, paint: 1 };
    for (const level of [2, 1, 0, 3] as Level[]) {
      for (let i = 0; i < 60; i++) {
        const before = { ...parts };
        easeParts(parts, level, 1 / 60);
        for (const part of ['shade', 'air', 'glow', 'paint'] as const) expect(Math.abs(parts[part] - before[part])).toBeLessThan(0.03);
      }
      const { shade, air, glow, paint } = LEVELS_OF_FINISH[level];
      expect(parts).toEqual({ shade, air, glow, paint });
    }
  });
  it('reads metres from the depth picture', () => {
    expect(metresOf(0, 0.12, 320)).toBeCloseTo(0.12);
    expect(metresOf(1, 0.12, 320)).toBeCloseTo(320);
    // What a camera writes for something 10 metres off.
    const [near, far, z] = [0.12, 320, 10];
    const depth = ((far + near) / (far - near) - (2 * far * near) / ((far - near) * z)) * 0.5 + 0.5;
    expect(metresOf(depth, near, far)).toBeCloseTo(10, 4);
  });
});

describe('the night', () => {
  it('has the Southern Cross in its true shape, above its two pointers', () => {
    const stars = southernCross().map(({ x, y, z }) => new Vector3(x, y, z));
    const apart = (a: number, b: number) => (stars[a].angleTo(stars[b]) * 180) / Math.PI;
    expect(apart(0, 2)).toBeCloseTo(6.0, 1);
    expect(apart(1, 3)).toBeCloseTo(4.27, 1);
    expect(apart(5, 6)).toBeCloseTo(4.4, 1);
    for (const star of stars) expect(star.y).toBeGreaterThan(0.02);
    expect(Math.max(stars[5].y, stars[6].y)).toBeLessThan(Math.min(stars[0].y, stars[1].y, stars[2].y, stars[3].y));
    // Not a mirror image: seen from inside the sky, the third arm goes clockwise round from the foot by way of the east.
    const [foot, east, top] = [stars[0], stars[1], stars[2]];
    expect(new Vector3().crossVectors(top.clone().sub(foot), east.clone().sub(foot)).dot(foot)).toBeLessThan(0);
  });
  it('has fireflies that flash twice and then wait', () => {
    let lit = 0;
    let calls = 0;
    for (let t = 0; t < 4.4; t += 0.01) {
      if (flashes(t) > 0.5 && flashes(t - 0.01) <= 0.5) calls++;
      if (flashes(t) > 0.5) lit++;
      expect(flashes(t)).toBeLessThanOrEqual(1);
      expect(flashes(t + 4.4)).toBeCloseTo(flashes(t), 6);
    }
    expect(calls).toBe(2);
    expect(lit / 440).toBeLessThan(0.35);
  });
});
