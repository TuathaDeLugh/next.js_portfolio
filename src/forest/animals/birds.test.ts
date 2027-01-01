import { type InstancedMesh, type Mesh, type ShaderMaterial, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { createAir, type Creature, type Frame } from '../kit';
import { createCloseBy, createMacaws } from './macaws';
import { createToucan } from './toucan';

const DT = 1 / 60;
const frameAt = (i: number, more: Partial<Frame> = {}): Frame => ({ time: i * DT, dt: DT, eye: new Vector3(0, 1, 38), scare: new Vector4(0, 0, -1, 0), balls: [], night: 0, ...more });

/** Runs for a while and hands over where everybody is before and after each frame. Somebody with no size is out of sight. */
function run(creature: Creature, seconds: number, look: (i: number) => Partial<Frame>, see: (now: Creature['bodies'], before: Creature['bodies'], i: number) => void) {
  let before = creature.bodies.map((b) => ({ ...b }));
  for (let i = 1; i <= seconds * 60; i++) {
    creature.step!(frameAt(i, look(i)));
    see(creature.bodies, before, i);
    before = creature.bodies.map((b) => ({ ...b }));
  }
}
/** A pointer that wanders over the flock. */
const pointer = (i: number) => {
  const d = new Vector3(Math.sin(i * 0.011) * 0.6, Math.sin(i * 0.017) * 0.12, -1).normalize();
  return { scare: new Vector4(d.x, d.y, d.z, 1) };
};
const SPAN = 80;
const flock = (seed: number) => createMacaws(createAir(), { count: 8, seed, span: SPAN });

describe('macaws', () => {
  for (const [what, look] of [['left alone', () => ({})], ['with a pointer about', pointer]] as const)
    it(`never touch or jump, and only come and go out of sight, ${what}`, () => {
      for (const seed of [1, 2, 3]) {
        const macaws = flock(seed);
        let [closest, fastest, nearest, seen] = [Infinity, 0, Infinity, 0];
        run(macaws, 120, look, (now, before, i) => {
          if (i % 700 === 0) macaws.poke!(i % 8);
          now.forEach((a, k) => {
            const was = before[k];
            if (!a.r !== !was.r) nearest = Math.min(nearest, Math.abs(a.r ? a.x : was.x));
            if (!a.r || !was.r) return;
            seen++;
            fastest = Math.max(fastest, Math.hypot(a.x - was.x, a.y - was.y, a.z - was.z));
            for (let j = 0; j < k; j++) if (now[j].r) closest = Math.min(closest, Math.hypot(a.x - now[j].x, a.y - now[j].y, a.z - now[j].z));
          });
        });
        expect(seen).toBeGreaterThan(8 * 60 * 40);
        // Half the wings of both of them, and a little air.
        expect(closest).toBeGreaterThan(1.4);
        expect(fastest).toBeLessThan(0.5);
        expect(nearest).toBeGreaterThan(SPAN / 2);
      }
    });

  it('cross one way at a time, and come back', () => {
    const macaws = flock(5);
    const ways = new Set<number>();
    run(macaws, 120, () => ({}), (now, before) => {
      const way = new Set(now.flatMap((b, k) => (b.r && before[k].r ? [Math.sign(b.x - before[k].x)] : [])));
      expect(way.size).toBeLessThan(2);
      way.forEach((w) => ways.add(w));
    });
    expect(ways.size).toBe(2);
  });

  it('are in the air from the start, and hang still when nothing may move', () => {
    const macaws = flock(4);
    const mesh = macaws.group as InstancedMesh;
    expect(macaws.bodies.filter((b) => b.r).length).toBeGreaterThan(3);
    const was = [...mesh.instanceMatrix.array];
    for (let i = 0; i < 20; i++) macaws.step!(frameAt(i, { dt: 0, ...pointer(i) }));
    expect([...mesh.instanceMatrix.array]).toEqual(was);
  });

  it.each([false, true])('fly close by without touching a crown or each other, and stay in by night (phone: %s)', (small) => {
    // Nothing grows higher than 52 m there, and the shaft ends 6.6 m out.
    const all = createCloseBy(createAir(), small).map((it, n) => ({ ...it, room: n ? 0.75 : 1.4 }));
    const where = ({ at, birds }: (typeof all)[number]) => birds.bodies.map((b) => ({ x: at.x + b.x, y: at.y + b.y, z: at.z + b.z, r: b.r }));
    const apart = (a: { x: number; y: number; z: number }, b: typeof a) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    let [between, lowest, nearest, same] = [Infinity, Infinity, Infinity, Infinity];
    const go = (seconds: number, night: number, look: (now: ReturnType<typeof where>[], i: number) => void) => {
      for (let i = 1; i <= seconds * 60; i++) {
        for (const it of all) it.birds.step!(frameAt(i, { night }));
        look(all.map(where), i);
      }
    };
    let [fastest, before] = [0, all.map(where)];
    const see = (now: typeof before) => {
      now.forEach((flock, n) => flock.forEach((a, k) => {
        const was = before[n][k];
        if (a.r && was.r) fastest = Math.max(fastest, Math.abs(a.y - was.y) * 60);
      }));
      before = now;
      now.forEach((flock, n) => flock.forEach((a, k) => {
        if (!a.r) return;
        if (Math.abs(a.x) < 24) [lowest, nearest] = [Math.min(lowest, a.y), Math.min(nearest, -a.z)];
        for (let j = 0; j < k; j++) if (flock[j].r) same = Math.min(same, apart(a, flock[j]) / all[n].room);
      }));
      for (const a of now[0]) for (const b of now[1]) if (a.r && b.r) between = Math.min(between, apart(a, b));
    };
    // Left alone, and then with somebody clicking on them.
    go(600, 0, see);
    go(120, 0, (now, i) => {
      if (i % 700 === 0) all[(i / 700) % 2].birds.poke!(i % all[(i / 700) % 2].birds.bodies.length);
      see(now);
    });
    expect(same).toBeGreaterThan(1);
    expect(between).toBeGreaterThan(1.25);
    expect(lowest).toBeGreaterThan(52.6);
    expect(nearest).toBeGreaterThan(7.4);
    let out = 0;
    go(60, 1, (now, i) => void (i > 1800 && (out += now.flat().filter((b) => b.r).length)));
    expect(out).toBe(0);
  });

  it('stay within 900 triangles each', () => {
    expect((flock(1).group as InstancedMesh).geometry.index!.count / 3).toBeLessThanOrEqual(900);
  });
});

describe('the toucan', () => {
  const parts = (t: Creature) => t.group.children as Mesh[];
  const pose = (t: Creature) => (parts(t)[1].material as ShaderMaterial).uniforms;
  const near = { eye: new Vector3(0, 0.4, 8) };

  it('sits on its branch without ever jumping', () => {
    for (const seed of [1, 7]) {
      const toucan = createToucan(createAir(), { seed });
      let [turned, hopped] = [pose(toucan).uTurn.value as number, 0];
      run(toucan, 120, (i) => (i > 3600 ? { ...near, ...pointer(i) } : near), ([now], [was], i) => {
        if (i % 1000 === 0) toucan.poke!(0);
        expect(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z)).toBeLessThan(0.05);
        expect(Math.hypot(now.x, now.z)).toBeLessThan(0.3);
        const turn = pose(toucan).uTurn.value as number;
        expect(Math.abs(turn - turned)).toBeLessThan(0.15);
        if (turn !== turned) hopped++;
        turned = turn;
        // Its face always stays on the side where it's seen from.
        expect(turn).toBeGreaterThan(0.5);
        expect(turn).toBeLessThan(2.6);
      });
      expect(hopped).toBeGreaterThan(0);
    }
  });

  it('claps its bill twice when it is clicked', () => {
    const toucan = createToucan(createAir(), { seed: 3 });
    run(toucan, 1, () => near, () => {});
    toucan.poke!(0);
    const jaw: number[] = [];
    run(toucan, 2.2, () => near, () => jaw.push(pose(toucan).uJaw.value));
    const shut = jaw.filter((j, i) => i > 15 && i < jaw.length - 1 && j < 0.1 && jaw[i - 1] >= 0.1).length;
    expect(Math.max(...jaw)).toBeGreaterThan(0.4);
    // Twice for the claps, and once when it has finished calling.
    expect(shut).toBe(3);
  });

  it('holds its pose when nothing may move', () => {
    const toucan = createToucan(createAir(), { seed: 3 });
    const was = JSON.stringify(Object.entries(pose(toucan)).filter(([k]) => /^u(Head|Lean|Tail|Hop|Turn|Jaw|Blink|Breath)$/.test(k)));
    toucan.poke!(0);
    for (let i = 0; i < 20; i++) toucan.step!(frameAt(i, { dt: 0 }));
    expect(JSON.stringify(Object.entries(pose(toucan)).filter(([k]) => /^u(Head|Lean|Tail|Hop|Turn|Jaw|Blink|Breath)$/.test(k)))).toBe(was);
  });

  it('stays within 5000 triangles', () => {
    for (const seed of [1, 2, 3, 7]) expect(parts(createToucan(createAir(), { seed })).reduce((n, m) => n + m.geometry.index!.count / 3, 0)).toBeLessThanOrEqual(5000);
  });
});
