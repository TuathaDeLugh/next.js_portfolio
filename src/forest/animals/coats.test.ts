import { type BufferGeometry, type InstancedMesh, Matrix4, type Mesh, type Object3D, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { createAir, type Frame } from '../kit';
import { createAnts } from './ants';
import { createFrog, sculptFrog } from './frog';
import { antRoad, createJaguar, sculptJaguar } from './jaguar';
import { createMorphos } from './morphos';
import { createSloth, sculptSloth } from './sloth';
import { createToucan, sculptToucan } from './toucan';

const frame = (dt: number): Frame => ({ time: 0, dt, eye: new Vector3(0, 0, 8), scare: new Vector4(0, 0, -1, 0), balls: [], night: 0 });
function sizeOf(group: Object3D) {
  let n = 0;
  group.traverse((o) => 'geometry' in o && (n += ((o as Mesh).geometry.index!.count / 3) * ((o as InstancedMesh).isInstancedMesh ? (o as InstancedMesh).count : 1)));
  return n;
}

describe('coats', () => {
  it('are sound where they are fine, and leave the spots of the jaguar where they were', { timeout: 60_000 }, () => {
    const [plain, rich] = [sculptJaguar(2), sculptJaguar(2, 'rich')];
    expect(rich.cells).toEqual(plain.cells);
    const coats: [string, BufferGeometry, number][] = [['sloth', sculptSloth(9, 'rich'), 175_000], ['jaguar', rich.geometry, 120_000], ['toucan', sculptToucan('rich'), 45_000], ['frog', sculptFrog('rich'), 27_000]];
    for (const [name, { attributes, index }, most] of coats) {
      const corners = attributes.position.count;
      let sound = true;
      for (const a of Object.values(attributes)) for (let i = 0; i < corners; i += 3) sound &&= Number.isFinite(a.getX(i)) && a.count === corners;
      for (let i = 0; i < index!.count; i++) sound &&= index!.getX(i) < corners;
      expect(sound, name).toBe(true);
      expect(index!.count / 3, name).toBeLessThan(most);
    }
  });

  it('cost no more than before where they are plain', { timeout: 30_000 }, () => {
    const air = createAir('plain');
    const sizes = [createJaguar(air, { seed: 2 }), createSloth(air, { seed: 9 }), createToucan(air, { seed: 4 }), createFrog(air, { seed: 6 }), createMorphos(air, { count: 7, seed: 3, spread: [1.5, 1.3, 0.9] })].map((c) => sizeOf(c.group));
    console.log({ sizes });
    // The trees that the two branches grow out of are paid for by the jaguar's.
    [12_039 - 256, 8_916, 4_868, 4_596, 1_806].forEach((most, i) => expect(sizes[i]).toBeLessThanOrEqual(most));
  });
});

describe('leafcutter ants', () => {
  it('keep off each other, never jump, and stop when Motion is off', () => {
    const line = createAnts(createAir('rich'), { count: 90, seed: 8, road: antRoad(2), seen: 0.3 });
    const mesh = line.group as InstancedMesh;
    const m = new Matrix4();
    const places = () => Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, m), new Vector3().setFromMatrixPosition(m)));
    let before = places();
    line.step!(frame(0));
    expect(places()).toEqual(before);
    let [closest, fastest] = [Infinity, 0];
    for (let i = 0; i < 1800; i++) {
      if (i === 900) line.poke!(0);
      line.step!(frame(1 / 60));
      const now = places();
      now.forEach((a, n) => {
        const moved = a.distanceTo(before[n]);
        // Whoever reaches the end starts again at the other.
        if (moved < 1) fastest = Math.max(fastest, moved);
        for (let k = n + 2; k < now.length; k += 2) closest = Math.min(closest, a.distanceTo(now[k]));
      });
      before = now;
    }
    console.log({ closest, fastest });
    expect(closest).toBeGreaterThan(0.027);
    expect(fastest).toBeLessThan(0.006);
  });
});
