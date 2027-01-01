import { describe, expect, it } from 'vitest';
import { planTree } from './sprout';

describe('the opening tree', () => {
  const { limbs, blades } = planTree();
  it('is the same tree every time, and fits the sheet', () => {
    expect(planTree()).toEqual({ limbs, blades });
    for (const { path } of limbs) for (let i = 0; i < 6; i += 2) expect(Math.abs(path[i])).toBeLessThan(0.75);
    expect(Math.max(...blades.map((b) => b.y))).toBeLessThan(1.2);
    expect(blades.length).toBeGreaterThan(900);
  });
  it('is whole when everything has loaded', () => {
    for (const { from, to } of limbs) expect(from < to && to <= 1).toBe(true);
    for (const { from } of blades) expect(from + 0.05).toBeLessThanOrEqual(1.011);
  });
});
