import { describe, expect, it } from 'vitest';
import { createPushes, edgeOf, spotAfter, spotsFor } from './ticks';

const spots = [
  { from: 0, to: 0 },
  { from: 1000, to: 1000 },
  { from: 1600, to: 1700 },
  { from: 3000, to: 3000 },
];

describe('one push, one stop', () => {
  it('goes to the next stop and back, and says when there is none', () => {
    expect(spotAfter(spots, 0, 1)).toBe(1000);
    expect(spotAfter(spots, 1001, 1)).toBe(1600);
    expect(spotAfter(spots, 1650, -1)).toBe(1000);
    expect(spotAfter(spots, 3000, 1)).toBeNull();
    expect(spotAfter(spots, 0, -1)).toBeNull();
    expect(edgeOf(spots, 1620, 1)).toBe(1700);
  });
  it('steps through a stop that is taller than the screen, to its last line', () => {
    const all = spotsFor(
      [
        { from: 0, to: 0, wordsEnd: 700 },
        { from: 1200, to: 3400, wordsEnd: 4100 },
        { from: 4600, to: 4900, wordsEnd: 5700 },
      ],
      900,
    );
    expect(all[0]).toEqual({ from: 0, to: 0 });
    expect(all.some((s) => Math.abs(s.from - (4100 + 63 - 900)) < 1)).toBe(true);
    expect(all.at(-1)!.from).toBe(4900);
    for (let i = 1; i < all.length; i++) expect(all[i].from - all[i - 1].from).toBeGreaterThan(24);
  });
});

describe('telling one push from the next', () => {
  it('counts a swipe once, and never lets its tail leave the page', () => {
    const push = createPushes();
    const swipe = [4, 18, 44, 70, 82, 80, 71, 60, 49, 40, 32, 25, 20, 16, 12, 9, 7, 5, 4, 3, 2, 2, 1, 1, 1];
    const all = swipe.map((d, i) => push(d, 1000 + i * 16));
    expect(all[0].fresh).toBe(true);
    expect(all.slice(6).some((t) => t.fresh || t.alone)).toBe(false);
    expect(push(5, 3000).alone).toBe(true);
  });
  it('sees a wheel that keeps turning as one thing when it comes to leaving', () => {
    const push = createPushes();
    push(100, 0);
    for (let t = 60; t < 1500; t += 60) expect(push(100, t)).toMatchObject({ click: true, alone: false });
    expect(push(100, 2000).alone).toBe(true);
  });
});
