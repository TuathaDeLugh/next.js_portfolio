import { type Mesh, type ShaderMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createFlight, createHummingbird, type Flying } from './hummingbird';
import { createAir, type Frame } from './kit';

const DT = 1 / 60;
const state = (over: Partial<Flying> = {}): Flying => ({ at: new Vector3(), velocity: new Vector3(), face: new Vector3(0, 0, 4), rest: 0, ...over });
const frame = (dt: number): Frame => ({ time: 0, dt, eye: new Vector3(), scare: { x: 0, y: 0, z: -1, w: 0 } as Frame['scare'], balls: [], night: 0 });

type Flight = ReturnType<typeof createFlight>;
const SPRINGS = ['yaw', 'pitch', 'roll', 'fast', 'rest', 'headYaw', 'headPitch', 'headRoll', 'fan', 'tailPitch', 'tailYaw', 'lagX', 'lagY', 'flash', 'startle'] as const;
const read = ({ pose }: Flight) => [...SPRINGS.map((k) => pose[k].at), ...pose.offset.toArray(), pose.breath, pose.asleep];
const short = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Runs for a while and gives back the biggest change between two frames in a row. */
function run(flight: Flight, seconds: number, at: (t: number) => Flying) {
  let worst = 0;
  let before = read(flight);
  for (let t = 0; t < seconds; t += DT) {
    flight.step(DT, at(t));
    const now = read(flight);
    expect(now.every(Number.isFinite)).toBe(true);
    now.forEach((v, i) => (worst = Math.max(worst, Math.abs(i ? v - before[i] : short(v - before[i])))));
    before = now;
  }
  return worst;
}

describe('the guide in flight', () => {
  it('has no trouble standing still, or looking at the spot he is in', () => {
    const flight = createFlight();
    flight.step(0, state({ face: new Vector3() }));
    expect(read(flight).every(Number.isFinite)).toBe(true);
    expect(run(flight, 3, () => state({ face: new Vector3() }))).toBeLessThan(0.1);
  });

  it('never jumps, however suddenly he is sent off, turned round or put to rest', () => {
    const flight = createFlight();
    const ways = [new Vector3(7, 0, 0), new Vector3(-7, 0, 0), new Vector3(0, -9, 0), new Vector3(), new Vector3(0, 3, -6), new Vector3()];
    flight.step(DT, state());
    const worst = run(flight, 24, (t) => {
      const i = Math.floor(t / 1.3);
      return state({ velocity: ways[i % ways.length], face: new Vector3(Math.sin(i * 2.4) * 3, i % 3, Math.cos(i * 2.4) * 3), rest: i % 7 > 4 ? 1 : 0 });
    });
    expect(worst).toBeLessThan(0.2);
  });

  it('turns the short way', () => {
    const flight = createFlight();
    const facing = (a: number) => state({ face: new Vector3(Math.sin(a) * 3, 0, Math.cos(a) * 3) });
    flight.step(0, facing(3));
    let turned = 0;
    let last = flight.pose.yaw.at;
    for (let i = 0; i < 180; i++) {
      flight.step(DT, facing(-3));
      turned += flight.pose.yaw.at - last;
      last = flight.pose.yaw.at;
    }
    expect(turned).toBeCloseTo(Math.PI * 2 - 6, 1);
  });

  it('levels out to travel, leans into a turn and rears up again to hover', () => {
    const flight = createFlight();
    flight.step(0, state());
    expect(flight.pose.pitch.at).toBeGreaterThan(0.7);
    run(flight, 2, () => state({ velocity: new Vector3(0, 0, 6) }));
    expect(flight.pose.pitch.at).toBeLessThan(0.2);
    // Turning to his left, his left wing goes down.
    run(flight, 0.6, (t) => state({ velocity: new Vector3(Math.sin(t * 2) * 6, 0, Math.cos(t * 2) * 6) }));
    expect(flight.pose.yaw.rate).toBeGreaterThan(0.5);
    expect(flight.pose.roll.at).toBeLessThan(-0.1);
    run(flight, 3, () => state());
    expect(flight.pose.pitch.at).toBeGreaterThan(0.7);
  });

  it('hops when clicked, no further than a hand, and comes back', () => {
    const flight = createFlight();
    run(flight, 1, () => state());
    for (let i = 0; i < 4; i++) flight.chirp();
    let far = 0;
    for (let i = 0; i < 180; i++) {
      flight.step(DT, state());
      far = Math.max(far, flight.pose.offset.length());
    }
    expect(far).toBeGreaterThan(0.12);
    expect(far).toBeLessThanOrEqual(0.25);
    expect(flight.pose.offset.length()).toBeLessThan(0.02);
  });

  it('stands quite still when Motion is off, but looks the right way', () => {
    const flight = createFlight();
    run(flight, 1, () => state({ velocity: new Vector3(5, 0, 0) }));
    const there = state({ velocity: new Vector3(5, 0, 0), face: new Vector3(3, 0, 0) });
    flight.step(0, there);
    const first = [...read(flight), flight.pose.beat];
    flight.chirp();
    flight.step(0, there);
    expect([...read(flight), flight.pose.beat]).toEqual(first);
    expect(flight.pose.yaw.at).toBeCloseTo(Math.PI / 2, 5);
    expect(flight.pose.pitch.at).toBeGreaterThan(0.7);
  });
});

describe('the bird', () => {
  it('is small enough, goes where he is told and gives the shaders nothing but numbers', () => {
    const bird = createHummingbird(createAir());
    const at = new Vector3(1, 50, -2);
    for (const rest of [0, 0.4, 1]) {
      bird.set(state({ at, face: at, rest }));
      for (let i = 0; i < 60; i++) bird.step!(frame(DT));
    }
    expect(bird.group.position.toArray()).toEqual(at.toArray());
    const meshes: Mesh[] = [];
    bird.group.traverse((o) => 'geometry' in o && meshes.push(o as Mesh));
    expect(meshes.length).toBeLessThanOrEqual(4);
    expect(meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0)).toBeLessThan(6000);
    for (const { geometry, material } of meshes) {
      for (const a of Object.values(geometry.attributes)) expect(Array.from(a.array).every(Number.isFinite)).toBe(true);
      for (const name of ['uHead', 'uTail', 'uTrail', 'uPerch', 'uWing']) {
        const u = (material as ShaderMaterial).uniforms[name];
        if (u) expect((u.value as Vector3).toArray().every(Number.isFinite)).toBe(true);
      }
    }
    bird.dispose!();
  });
});
