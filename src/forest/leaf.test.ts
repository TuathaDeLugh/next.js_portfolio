import { type BufferGeometry, type Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createAir } from './kit';
import { beyond, createLeaf, flat, outlineOf, poseOf, settle, stance, veinAt, widthAt } from './leaf';
import { PRINT } from './places';

const ASPECTS = [1.41, 1.6, 1.633, 2.042];
const WAYS = [1, -1] as const;
const each = (from: number, to: number, steps: number) => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
const every = <T,>(list: readonly T[], go: (one: T) => void) => list.forEach(go);

/** The vein and the place on it that lie under a point of the picture. */
function under(aspect: number, way: 1 | -1, a: number, b: number) {
  const o = outlineOf(aspect, way);
  const x = a * o.along[0] + b * o.along[1];
  const v = a * o.across[0] + b * o.across[1];
  let [low, high] = [0.001, 0.999];
  for (let i = 0; i < 50; i++) {
    const q = (low + high) / 2;
    const t = Math.min(1, Math.abs(v) / widthAt(o.half, q));
    if (veinAt(o.half, q, t) < x) low = q;
    else high = q;
  }
  return { o, q: low, t: v / widthAt(o.half, low) };
}

describe('the leaf', () => {
  it('lays the picture flat in z = 0, upright, 3 metres across', () => {
    every(ASPECTS, (aspect) =>
      every(WAYS, (way) => {
        for (const a of each(-1.5, 1.5, 10))
          for (const b of each(-1.5 / aspect, 1.5 / aspect, 10)) {
            const { o, q, t } = under(aspect, way, a, b);
            expect(o.wide * 2).toBe(PRINT.wide);
            expect(Math.abs(t)).toBeLessThan(0.96);
            const [x, y, z] = poseOf(o, q, t, 1);
            expect(x).toBeCloseTo(a, 4);
            expect(y).toBeCloseTo(b, 4);
            expect(z).toBeCloseTo(0, 9);
          }
      }),
    );
  });

  it('shows leaf on every side of the picture', () => {
    every(ASPECTS, (aspect) =>
      every(WAYS, (way) => {
        const o = outlineOf(aspect, way);
        for (const q of each(0, 1, 60)) for (const t of [1, -1]) expect(beyond(o, veinAt(o.half, q, t), widthAt(o.half, q) * t)).toBeGreaterThan(0.05);
        for (const q of [0, 1]) expect(Math.abs(flat(o, veinAt(o.half, q, 0), 0)[0])).toBeGreaterThan(2.4);
      }),
    );
  });

  it('never comes nearer than 0.75 metres while it opens', () => {
    every(WAYS, (way) => {
      const o = outlineOf(1.41, way);
      for (const open of each(0, 1, 50)) for (const q of each(0, 1, 12)) for (const t of each(-1, 1, 30)) expect(poseOf(o, q, t, open)[2]).toBeLessThan(0.7);
    });
  });

  it('moves without a jump from rolled to open', () => {
    const o = outlineOf(1.6, 1);
    const steps = 400;
    for (const q of [0.02, 0.3, 0.6, 0.97])
      for (const t of [-1, -0.5, 0, 0.5, 1]) {
        let last = poseOf(o, q, t, 0);
        for (const open of each(0, 1, steps).slice(1)) {
          const now = poseOf(o, q, t, open);
          expect(Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2])).toBeLessThan(0.06);
          last = now;
        }
      }
  });

  it('is a slender roll at first, with the picture inside', () => {
    const o = outlineOf(1.6, 1);
    const { along, across, middle } = stance(o, 0);
    for (const q of each(0, 1, 20))
      for (const t of each(-1, 1, 20)) {
        const [x, y] = poseOf(o, q, t, 0);
        const off = (x - middle[0]) * across[0] + (y - middle[1]) * across[1];
        expect(Math.abs(off)).toBeLessThan(0.3);
        // It leans up towards the side of the tip.
        expect(along[1]).toBeGreaterThan(0.6);
      }
    expect(settle(0)).toBe(0);
    expect(settle(1)).toBeCloseTo(1, 9);
  });

  it('turns every face the way its corners look, within its budget', () => {
    every(WAYS, (way) => {
      const o = outlineOf(1.41, way);
      const leaf = createLeaf(createAir(), { aspect: 1.41, way, seed: 5 });
      const [blade, kin] = (leaf.group.children as Mesh[]).map((m) => m.geometry as BufferGeometry);
      expect((blade.index!.count + kin.index!.count) / 3).toBeLessThan(9000);
      const check = (g: BufferGeometry, place: (i: number) => Vector3, look: (i: number) => Vector3) => {
        let wrong = 0;
        for (let i = 0; i < g.index!.count; i += 3) {
          const ids = [0, 1, 2].map((k) => g.index!.getX(i + k));
          const [a, b, c] = ids.map(place);
          const n = b.sub(a).cross(c.sub(a));
          if (n.lengthSq() > 1e-12 && n.dot(look(ids[0]).add(look(ids[1])).add(look(ids[2]))) < 0) wrong++;
        }
        return wrong;
      };
      const [p, n, l] = ['position', 'normal', 'leaf'].map((name) => blade.getAttribute(name));
      const turned = (x: number, v: number, z: number) => new Vector3(...flat(o, x, v), z);
      const wrong = check(
        blade,
        (i) => (l.getW(i) < 0 ? turned(p.getX(i), p.getY(i), p.getZ(i)) : turned(p.getX(i), l.getX(i) * l.getY(i), 0)),
        (i) => turned(n.getX(i), n.getY(i), n.getZ(i)),
      );
      expect(wrong).toBe(0);
      const [kp, kn] = ['position', 'normal'].map((name) => kin.getAttribute(name));
      expect(check(kin, (i) => new Vector3().fromBufferAttribute(kp, i), (i) => new Vector3().fromBufferAttribute(kn, i)) / (kin.index!.count / 3)).toBeLessThan(0.02);
      for (let i = 0; i < kp.count; i++) expect(Number.isFinite(kn.getX(i)) && kp.getZ(i) < -0.8).toBe(true);
      leaf.dispose!();
    });
  });
});
