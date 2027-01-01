import { type InstancedMesh, type Mesh, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { createFlowers } from './flowers';
import { createAir, type Frame } from './kit';
import { createPods, hull, settle } from './pods';

const frame = (time: number, dt: number): Frame => ({ time, dt, eye: new Vector3(0, 0, 8), scare: new Vector4(0, 0, -1, 0), balls: [], night: 0 });
const triangles = (mesh: Mesh) => mesh.geometry.index!.count / 3;
/** Frames of every length, as on a busy computer. */
const uneven = (i: number) => [0.016, 0.017, 0.034, 0.008, 0.12][i % 5];

const pods = () => {
  const part = createPods(createAir(), 4);
  for (let i = 0; i < 4; i++) part.place(i, new Vector3(i * 2 - 3, 34, -8), 1, 36);
  return { part, mesh: part.group as InstancedMesh, amount: (i: number) => (part.group as InstancedMesh).geometry.getAttribute('pod').getX(i) };
};
const flowers = () => {
  const part = createFlowers(createAir(), 5);
  for (let i = 0; i < 5; i++) part.place(i, new Vector3(i, 50, -9), 1);
  const [plants, limb] = part.group.children as Mesh[];
  return { part, plants, limb, amount: (i: number) => plants.geometry.getAttribute('own').getX(i) };
};

describe('easing', () => {
  it('gets there without going too far, however long the frames take', () => {
    const e = { amount: 0, target: 1, speed: 0 };
    let last = 0;
    for (let i = 0; i < 200; i++) {
      settle(e, uneven(i), 3.4);
      expect(e.amount).toBeGreaterThanOrEqual(last - 1e-9);
      expect(e.amount).toBeLessThanOrEqual(1 + 1e-9);
      last = e.amount;
    }
    expect(last).toBeCloseTo(1, 4);
  });
  it('turns round smoothly halfway', () => {
    const e = { amount: 0, target: 1, speed: 0 };
    for (let i = 0; i < 20; i++) settle(e, 1 / 60, 3.4);
    e.target = 0;
    const [before, speed] = [e.amount, e.speed];
    settle(e, 1 / 60, 3.4);
    expect(Math.abs(e.amount - before)).toBeLessThan(0.03);
    expect(Math.abs(e.speed - speed)).toBeLessThan(0.3);
  });
});

describe('pods', () => {
  it('stay within their budget', () => {
    const { mesh } = pods();
    expect(triangles(mesh)).toBeLessThanOrEqual(2200);
    expect(mesh.count).toBe(4);
  });
  it('are shut tight at the tip and have no kinks', () => {
    expect(hull(0).y).toBeCloseTo(0.39, 5);
    expect(hull(1).y).toBeCloseTo(-0.39, 5);
    expect(hull(1).r).toBeLessThan(1e-4);
    for (let i = 1; i <= 100; i++) expect(Math.abs(hull(i / 100).r - hull((i - 1) / 100).r)).toBeLessThan(0.0102);
  });
  it('open and swing without a jump', () => {
    const { part, amount } = pods();
    part.step!(frame(0, 0));
    part.open(1, 1);
    part.shake(1);
    const last = part.at(1).clone();
    let [was, widest] = [0, 0];
    for (let i = 1; i < 1200; i++) {
      part.step!(frame(i / 60, 1 / 60));
      expect(part.at(1).distanceTo(last)).toBeLessThan(0.02);
      expect(Math.abs(amount(1) - was)).toBeLessThan(0.03);
      widest = Math.max(widest, Math.abs(part.at(1).x + 1));
      last.copy(part.at(1));
      was = amount(1);
    }
    expect(was).toBeCloseTo(1, 4);
    expect(amount(0)).toBe(0);
    expect(widest).toBeGreaterThan(0.1);
    expect(widest).toBeLessThan(0.5);
    // The push dies away, and the wind is all that's left.
    expect(Math.abs(last.x + 1)).toBeLessThan(0.16);
  });
  it('are posed and still when Motion is off', () => {
    const { part, amount } = pods();
    part.open(2, 0.6);
    part.shake(2);
    part.step!(frame(3, 0));
    const at = part.at(2).clone();
    expect(amount(2)).toBeCloseTo(0.6, 5);
    expect(at.toArray()).toEqual([1, 34, -8]);
    for (let i = 0; i < 10; i++) part.step!(frame(3, 0));
    expect(part.at(2).equals(at)).toBe(true);
  });
});

describe('flowers', () => {
  it('stay within their budget', () => {
    const { part, plants, limb } = flowers();
    part.step!(frame(0, 0));
    // Five flowers and their limb together, which is what the simpler ones cost.
    expect(5 * triangles(plants) + triangles(limb)).toBeLessThanOrEqual(7570);
    expect(part.group.children).toHaveLength(2);
  });
  it('open without a jump, and at once when Motion is off', () => {
    const { part, amount } = flowers();
    part.step!(frame(0, 0));
    part.open(3, 1);
    let was = 0;
    for (let i = 1; i < 600; i++) {
      part.step!(frame(i / 60, 1 / 60));
      expect(Math.abs(amount(3) - was)).toBeLessThan(0.02);
      was = amount(3);
    }
    expect(was).toBeCloseTo(1, 4);
    part.open(3, 0.25);
    part.step!(frame(10, 0));
    expect(amount(3)).toBeCloseTo(0.25, 5);
    expect(part.at(3).toArray()).toEqual([3, 50, -9]);
  });
});
