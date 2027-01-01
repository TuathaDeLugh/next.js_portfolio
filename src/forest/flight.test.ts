import { describe, expect, it } from 'vitest';
import { flightAt, pace, secondsFor } from './flight';
import { approach, between, type Box, fitPose, focal, lensFor, pointAt, project, routeAt } from './journey';
import { GIANT, inside, LEAVES, placeAt, PLACES, type Pose, PRINT, SHAFT } from './places';

const STILL: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
const SCREENS = [
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
  [1024, 768],
  [390, 844],
  [320, 640],
] as const;

/** Every pose the camera can hold, on every shape of screen, with the boxes about where the pages put them. */
function everyPose() {
  return SCREENS.flatMap(([w, h]) => {
    const lens = lensFor(w, h);
    return PLACES.flatMap((place) =>
      place.stops.map((stop) => {
        if (!stop.fit) return { place: place.id, stop: stop.id, pose: stop.pose, size: `${w}x${h}` };
        const big = place.id.startsWith('work/');
        const tall = h > w;
        const wide = stop.fit.what === 'rings' ? (tall ? w * 0.86 : h * 0.8) : tall ? w * 0.8 : Math.min(w * (big ? 0.54 : 0.45), 1000);
        const box: Box = { x: tall ? w / 2 : stop.words === 'left' ? w * 0.72 : w * 0.3, y: tall ? 240 : h / 2, width: wide, height: wide * 0.6 };
        const pose = stop.fit.what === 'rings' ? fitPose(GIANT, GIANT.radius * 2, box, lens) : fitPose(LEAVES[stop.fit.which], PRINT.wide, box, lens);
        return { place: place.id, stop: stop.id, pose, size: `${w}x${h}` };
      }),
    );
  });
}

describe('where the camera stands', () => {
  it('stays inside the shaft at every stop', () => {
    for (const { pose, place, stop, size } of everyPose()) expect(Math.hypot(pose.x, pose.z), `${place} ${stop} ${size}`).toBeLessThan(SHAFT);
  });
  it('fits a picture exactly into its box', () => {
    const lens = lensFor(1440, 900);
    const box = { x: 1010, y: 430, width: 640, height: 400 };
    const leaf = LEAVES[1];
    const pose = fitPose(leaf, PRINT.wide, box, lens);
    const middle = project(pose, leaf, lens);
    expect(middle.x).toBeCloseTo(1010, 3);
    expect(middle.y).toBeCloseTo(430, 3);
    expect((PRINT.wide * focal(lens)) / middle.away).toBeCloseTo(640, 3);
  });
  it('finds the point behind a place on screen', () => {
    const lens = lensFor(390, 844);
    const pose = inside(1.3, 4, 30, 0.2);
    const seen = project(pose, pointAt(pose, 120, 300, 8, lens), lens);
    expect(seen.x).toBeCloseTo(120, 4);
    expect(seen.y).toBeCloseTo(300, 4);
    expect(seen.away).toBeCloseTo(8, 4);
  });
});

describe('the way through a page', () => {
  const holds = [
    { from: 0, to: 0 },
    { from: 1000, to: 1400 },
    { from: 2400, to: 2400 },
  ];
  it('turns scrolling into stops', () => {
    expect(routeAt(0, holds)).toBe(0);
    expect(routeAt(500, holds)).toBe(0.5);
    expect(routeAt(1200, holds)).toBe(1);
    expect(routeAt(1900, holds)).toBe(1.5);
    expect(routeAt(9000, holds)).toBe(2);
    expect(approach(1200, holds[1], 900)).toBe(0);
    expect(approach(550, holds[1], 900)).toBe(0.5);
  });
  it('starts and ends exactly at the two poses', () => {
    const [a, b] = [inside(0, 4, 50), inside(2, 3, 40, 0.1)];
    expect(between(a, b, 0)).toEqual(a);
    expect(between(a, b, 1).y).toBeCloseTo(b.y);
  });
});

describe('a flight', () => {
  const poses = everyPose();
  const some = poses.filter((_, i) => i % 3 === 0);

  it('lasts between 1.2 and 2.5 seconds', () => {
    const all = some.flatMap((a) => some.map((b) => secondsFor(a.pose, b.pose)));
    expect(Math.min(...all)).toBeGreaterThanOrEqual(1.2);
    expect(Math.max(...all)).toBeLessThanOrEqual(2.5);
  });

  it('never leaves the shaft, between any two places, even when it starts at full speed', () => {
    const hit: string[] = [];
    for (const a of poses)
      for (const b of poses) {
        if (a.size !== b.size || a.place === b.place) continue;
        for (const speed of [STILL, { x: 5, y: -30, z: -4, yaw: 1, pitch: 0.4 }]) {
          const flight = { from: a.pose, speed, seconds: secondsFor(a.pose, b.pose) };
          let widest = 0;
          for (let t = 0; t <= 1; t += 0.05) {
            const p = flightAt(flight, b.pose, t * flight.seconds);
            widest = Math.max(widest, Math.hypot(p.x, p.z));
          }
          if (widest >= SHAFT) hit.push(`${a.place} ${a.stop} to ${b.place} ${b.stop} on ${a.size}: ${widest.toFixed(2)} m`);
        }
      }
    expect(hit).toEqual([]);
  });

  it('starts from the pose and the speed it had, and ends still and in place', () => {
    const from = inside(0.4, 3, 30);
    const to = inside(2.2, 2, 3, 0.1);
    const speed = { x: 1.5, y: -14, z: 0.5, yaw: 0.7, pitch: -0.2 };
    const flight = { from, speed, seconds: 2 };
    const h = 1e-4;
    const [a, b] = [flightAt(flight, to, 0), flightAt(flight, to, h)];
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch'] as const) {
      expect(a[key]).toBeCloseTo(from[key], 6);
      expect((b[key] - a[key]) / h).toBeCloseTo(speed[key], 1);
    }
    const [c, d] = [flightAt(flight, to, 2 - h), flightAt(flight, to, 2)];
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch'] as const) {
      expect(d[key]).toBeCloseTo(to[key], 6);
      expect(Math.abs(d[key] - c[key]) / h).toBeLessThan(0.05);
    }
  });

  it('turns without a jump when the visitor changes their mind half way', () => {
    const [a, b, c] = [inside(0, 5, 53), inside(-2.5, -2, 1.5), inside(2.3, 5, 38)];
    const first = { from: a, speed: STILL, seconds: secondsFor(a, b) };
    const dt = 1 / 120;
    const at = (t: number) => flightAt(first, b, t);
    const turn = 1.1;
    const [p0, p1] = [at(turn - dt), at(turn)];
    const speed = Object.fromEntries((['x', 'y', 'z', 'yaw', 'pitch'] as const).map((k) => [k, (p1[k] - p0[k]) / dt])) as unknown as Pose;
    const second = { from: p1, speed, seconds: secondsFor(p1, c) };
    let last = p1;
    let v = speed.y;
    for (let t = dt; t < second.seconds; t += dt) {
      const p = flightAt(second, c, t);
      const now = (p.y - last.y) / dt;
      expect(Math.abs(now - v)).toBeLessThan(2.2);
      v = now;
      last = p;
    }
    expect(last.y).toBeCloseTo(38, 1);
  });

  it('keeps an even pace', () => {
    expect(pace(0)).toBe(0);
    expect(pace(1)).toBe(1);
    for (let k = 0.01; k < 1; k += 0.01) expect(pace(k)).toBeGreaterThan(pace(k - 0.01));
  });
});

describe('the map of places', () => {
  it('has a place for every address, and a lost one for the rest', () => {
    expect(placeAt('/').id).toBe('home');
    expect(placeAt('/work/').id).toBe('work');
    expect(placeAt(`/work/${LEAVES[0].id}`).id).toBe(`work/${LEAVES[0].id}`);
    expect(placeAt('/nowhere').id).toBe('lost');
  });
  it('gives every page between one and six stops', () => {
    for (const p of PLACES) expect(p.stops.length, p.id).toSatisfy((n: number) => n >= 1 && n <= 6);
  });
  it('hangs each leaf lower than the last', () => {
    for (let i = 1; i < LEAVES.length; i++) expect(LEAVES[i].y).toBeLessThan(LEAVES[i - 1].y - 2);
  });
});
