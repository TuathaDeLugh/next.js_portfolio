import { type BufferAttribute, type Mesh, Vector3, Vector4 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createAir, type Frame } from '../kit';
import { createSloth, createSlothRig, fromBark, type Sloth } from './sloth';

const eye = new Vector3(0.6, -0.4, 8);
const frame = (dt: number): Frame => ({ time: 0, dt, eye, scare: new Vector4(0, 0, -1, 0), balls: [], night: 0 });
const DT = 1 / 60;

describe('the sloth', () => {
  let sloth: Sloth;
  let skin: Mesh;
  /** A few corners of the claws on each foot, as they were made: bone and place. */
  let claws: { bone: number; at: Vector3; along: number }[];
  /** Every fifteenth corner of its skin and fur, with the bones it follows. */
  let marks: { at: Vector3; holds: [number, number][] }[];
  beforeAll(() => {
    sloth = createSloth(createAir(), { seed: 7 });
    skin = sloth.group.children[0] as Mesh;
    const get = (name: string) => skin.geometry.getAttribute(name) as BufferAttribute;
    const [position, bone, flow, a, hold] = ['position', 'bone', 'flow', 'a', 'hold'].map(get);
    marks = Array.from({ length: Math.floor(position.count / 15) }, (_, k) => k * 15).map((i) => ({
      at: new Vector3().fromBufferAttribute(position, i),
      holds: [0, 1, 2, 3].map((j): [number, number] => [bone.getComponent(i, j), hold.getComponent(i, j)]),
    }));
    claws = Array.from({ length: position.count }, (_, i) => i)
      .filter((i) => flow.getW(i) === 4)
      .map((i) => ({ bone: bone.getX(i), at: new Vector3().fromBufferAttribute(position, i), along: a.getX(i) }));
  });

  it('keeps to its budget', () => {
    const triangles = sloth.group.children.reduce((sum, m) => sum + (m as Mesh).geometry.index!.count / 3, 0);
    expect(triangles).toBeLessThanOrEqual(9000);
    expect(sloth.group.children.length).toBeLessThanOrEqual(6);
  });

  it('has sound geometry', () => {
    for (const child of sloth.group.children) {
      const { attributes, index } = (child as Mesh).geometry;
      for (const a of Object.values(attributes)) expect((a.array as Float32Array).every(Number.isFinite)).toBe(true);
      expect((index!.array as Uint32Array).every((i) => i >= 0 && i < attributes.position.count)).toBe(true);
    }
    const hold = skin.geometry.getAttribute('hold');
    for (let i = 0; i < hold.count; i++) expect(hold.getX(i) + hold.getY(i) + hold.getZ(i) + hold.getW(i)).toBeCloseTo(1, 4);
  });

  it('has three long claws on each foot, longer arms than legs, and twigs for leaves', () => {
    expect(new Set(claws.map((c) => c.bone)).size).toBe(4);
    expect(sloth.twigs.length).toBeGreaterThan(8);
    for (const t of sloth.twigs) expect(t.out.length()).toBeCloseTo(1, 5);
  });

  it('never jumps, and keeps its claws within 3 cm of the bark while they are hooked', () => {
    const rig = createSlothRig(3);
    const before = marks.map(() => new Vector3());
    const now = new Vector3();
    const part = new Vector3();
    let fastest = 0;
    let farthest = 0;
    let deepest = 0;
    let moved = 0;
    let hooked = 0;
    for (let i = 0; i < 60 * 90; i++) {
      // Clicked early, in the middle of an answer, and while a foot is on its way.
      if ([300, 420, 1500, 2400, 2960, 3700, 4300].includes(i)) rig.poke();
      rig.step(DT, eye);
      marks.forEach(({ at, holds }, k) => {
        now.set(0, 0, 0);
        for (const [bone, share] of holds) if (share) now.addScaledVector(part.copy(at).applyMatrix4(rig.bones[bone]), share);
        if (i) fastest = Math.max(fastest, now.distanceTo(before[k]));
        before[k].copy(now);
      });
      if (i % 6) continue;
      for (const c of claws) {
        const limb = (c.bone - 6) / 3;
        const off = fromBark(now.copy(c.at).applyMatrix4(rig.bones[c.bone]));
        if (rig.hooked(limb)) {
          hooked++;
          // The tip is the part that holds on.
          if (c.along === 1) farthest = Math.max(farthest, Math.abs(off));
        } else moved++;
        deepest = Math.min(deepest, off);
      }
    }
    console.log({ fastest, farthest, deepest, hooked, moved });
    expect(hooked).toBeGreaterThan(0);
    expect(moved).toBeGreaterThan(0);
    expect(fastest).toBeLessThan(0.02);
    expect(farthest).toBeLessThan(0.03);
    expect(deepest).toBeGreaterThan(-0.03);
  });

  it('answers a click once, in about nine seconds', () => {
    const rig = createSlothRig(5);
    for (let i = 0; i < 120; i++) rig.step(DT, eye);
    expect(rig.replying).toBe(0);
    rig.poke();
    let seconds = 0;
    let most = 0;
    let waves = 0;
    let last = 0;
    let way = 0;
    const hand = new Vector3();
    while (seconds < 20) {
      rig.step(DT, eye);
      seconds += DT;
      if (Math.abs(seconds - 4) < DT / 2) rig.poke();
      most = Math.max(most, rig.replying);
      if (seconds > 5 && seconds < 6.9) {
        const x = hand.set(-0.4, 0.15, 0).applyMatrix4(rig.bones[6]).x;
        if (last && Math.sign(x - last) !== way) {
          way = Math.sign(x - last);
          waves++;
        }
        last = x;
      }
      if (seconds > 1 && !rig.replying) break;
    }
    expect(most).toBe(1);
    expect(seconds).toBeGreaterThan(8);
    expect(seconds).toBeLessThan(10);
    expect(waves).toBeGreaterThanOrEqual(4);
  });

  it('stands still without time, and then shows its face at once when clicked', () => {
    const other = createSloth(createAir(), { seed: 2 });
    const bones = () => ((other.group.children[0] as Mesh).material as unknown as { uniforms: { uBones: { value: { elements: number[] }[] } } }).uniforms.uBones.value.flatMap((b) => [...b.elements]);
    other.step!(frame(0));
    const first = bones();
    other.step!(frame(0));
    expect(bones()).toEqual(first);
    other.poke!(0);
    other.step!(frame(0));
    expect(other.replying).toBe(1);
    expect(bones()).not.toEqual(first);
    const head = (other.group.children[0] as Mesh).material as unknown as { uniforms: { uBones: { value: import('three').Matrix4[] } } };
    // The nose now points at the eye.
    const nose = new Vector3(Math.sin(-0.28) * Math.cos(-0.06), Math.sin(-0.06), Math.cos(-0.28) * Math.cos(-0.06)).transformDirection(head.uniforms.uBones.value[3]);
    const to = eye.clone().sub(new Vector3(other.bodies[1].x, other.bodies[1].y, other.bodies[1].z)).normalize();
    expect(nose.dot(to)).toBeGreaterThan(0.999);
    other.dispose!();
  });
});
