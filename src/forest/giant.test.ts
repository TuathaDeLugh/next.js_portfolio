import { describe, expect, it } from 'vitest';
import { bulge, createGiant, createRings } from './giant';
import { createAir } from './kit';

const PITH = 0.05;
const WOOD = 2.1;
const SPAN = { from: 2023.7, to: 2027 };

describe('the rings of the giant', () => {
  it('has exactly one ring for each calendar year', () => {
    expect(createRings(SPAN, PITH, WOOD).rings.map((r) => r.year)).toEqual([2023, 2024, 2025, 2026]);
    expect(createRings({ from: 2024, to: 2025 }, PITH, WOOD).rings.map((r) => r.year)).toEqual([2024]);
    expect(createRings({ from: 2026.2, to: 2026.4 }, PITH, WOOD).rings.map((r) => r.year)).toEqual([2026]);
  });

  it('starts a thin ring as soon as a new year begins, without the line of its winter', () => {
    const { rings } = createRings({ ...SPAN, to: 2027.003 }, PITH, WOOD);
    const last = rings[rings.length - 1];
    expect(last.year).toBe(2027);
    expect(last.done).toBeCloseTo(0.003);
    expect(last.outer - last.inner).toBeGreaterThan(0.03);
    expect(last.outer - last.inner).toBeLessThan(0.08);
    expect(rings.slice(0, -1).every((r) => r.done === 1)).toBe(true);
  });

  it('fills the wood from the pith to the bark, with no gaps', () => {
    for (const to of [2024.1, 2027, 2027.003, 2031.5]) {
      const { rings } = createRings({ ...SPAN, to }, PITH, WOOD);
      expect(rings[0].inner).toBe(PITH);
      expect(rings[rings.length - 1].outer).toBe(WOOD);
      rings.forEach((r, i) => {
        expect(r.outer).toBeGreaterThan(r.inner);
        if (i) expect(r.inner).toBe(rings[i - 1].outer);
      });
    }
  });

  it('makes a ring as thick as the part of the year that was worked, give or take a summer', () => {
    const { rings } = createRings(SPAN, PITH, WOOD);
    const thick = rings.map((r) => r.outer - r.inner);
    const part = [0.3, 1, 1, 1];
    thick.forEach((t, i) => {
      const fair = (part[i] / 3.3) * (WOOD - PITH);
      expect(t / fair).toBeGreaterThan(0.7);
      expect(t / fair).toBeLessThan(1.42);
    });
    expect(new Set(thick.map((t) => t.toFixed(3))).size).toBe(4);
  });

  it('only ever grows outwards with time, and stops at both ends', () => {
    const { radiusAt, rings } = createRings(SPAN, PITH, WOOD);
    expect(radiusAt(2020)).toBe(PITH);
    expect(radiusAt(2023.7)).toBe(PITH);
    expect(radiusAt(2027)).toBeCloseTo(WOOD);
    expect(radiusAt(2030)).toBe(WOOD);
    for (let y = 2023.71; y < 2027; y += 0.01) expect(radiusAt(y)).toBeGreaterThan(radiusAt(y - 0.01) - 1e-12);
    rings.slice(0, -1).forEach((r) => expect(radiusAt(r.year + 1)).toBeCloseTo(r.outer));
    expect(radiusAt(2024.5)).toBeCloseTo((rings[1].inner + rings[1].outer) / 2);
  });

  it('never lets two rings cross, however much they wobble', () => {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.05) for (let f = 0.02; f <= 1; f += 0.02) expect(f * bulge(angle, f)).toBeGreaterThan((f - 0.02) * bulge(angle, f - 0.02));
  });
});

describe('the giant', () => {
  const giant = createGiant(createAir(), { radius: 2.3, long: 26, years: SPAN, jobs: [{ from: 2023.7, to: 2024.92 }, { from: 2024.94, to: 2027 }] });

  it('marks every year up and to the left, each further out than the last', () => {
    expect(giant.marks.map((m) => m.year)).toEqual([2023, 2024, 2025, 2026]);
    giant.marks.forEach(({ at }, i) => {
      expect(Math.hypot(at.x, at.y)).toBeLessThan(2.3);
      if (i) expect(at.x < giant.marks[i - 1].at.x && at.y > giant.marks[i - 1].at.y).toBe(true);
    });
  });

  it('keeps to its budget, with no broken corners', () => {
    let triangles = 0;
    giant.group.traverse((o) => {
      const g = (o as import('three').Mesh).geometry;
      if (!g) return;
      triangles += g.index!.count / 3;
      for (const name of ['position', 'normal']) expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true);
    });
    expect(triangles).toBeLessThanOrEqual(12000);
  });

  it('grows the rest of itself in steps, on the same years', () => {
    const rich = createGiant(createAir('rich'), { radius: 2.3, long: 26, years: SPAN, jobs: [{ from: 2023.7, to: 2027 }] });
    expect(giant.later).toHaveLength(0);
    for (const step of rich.later) step();
    let triangles = 0;
    rich.group.traverse((o) => {
      const g = (o as import('three').Mesh).geometry;
      if (!g) return;
      triangles += g.index!.count / 3;
      for (const name of ['position', 'normal']) expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true);
    });
    expect(triangles).toBeLessThan(260000);
    expect(rich.marks).toEqual(giant.marks);
  });
});
