import { type BufferGeometry, type Mesh, type Object3D, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { FILES, read } from '../content/live';
import { createGarden, type Zone } from './grow';
import { createAir } from './kit';
import { sweeps } from './leaf';
import { LEAVES, SHAFT } from './places';

const ZONES: Zone[] = ['trees', 'crown', 'under', 'floor'];

/** The site with this many projects, as if the owner had added or removed some. */
const withProjects = (count: number) => {
  const projects = Array.from({ length: count }, (_, i) => ({ ...FILES.projects[i % FILES.projects.length], id: `project-${i}`, shot: { src: '', width: 1600, height: 900 } }));
  read({ ...FILES, projects }, `with ${count}`);
};
afterEach(() => read(FILES, ''));

describe('the forest', () => {
  it.each([['plain', 5], ['rich', 5], ['plain', 1], ['rich', 2], ['rich', 8]] as const)('leaves the shaft clear when it is %s with %i projects, so the camera can never fly through anything', { timeout: 60_000 }, async (quality, count) => {
    if (count !== FILES.projects.length) withProjects(count);
    expect(LEAVES.length).toBe(count);
    const garden = createGarden(createAir(quality), new PerspectiveCamera(), false, (what, ms) => ms > 40 && console.log(`${what} took ${ms.toFixed(0)} ms`));
    const reached: string[] = [];
    for (const zone of ZONES) await garden.grow(zone, { hurry: () => true, ready: async () => {} });
    const p = new Vector3();
    for (const { object, zone } of garden.items) {
      object.updateMatrixWorld(true);
      object.traverse((o) => {
        const mesh = o as Mesh<BufferGeometry>;
        const corners = mesh.geometry?.getAttribute('position');
        // Plants are checked one by one as they're planted. Animals and pods are placed later, in front of the camera's own pose.
        if (!corners || 'isInstancedBufferGeometry' in mesh.geometry || 'isInstancedMesh' in mesh) return;
        for (let i = 0; i < corners.count; i += 3) {
          p.fromBufferAttribute(corners, i).applyMatrix4(mesh.matrixWorld);
          // The ground lies under everything, and nobody flies that low.
          if (p.y > 0.6 && Math.hypot(p.x, p.z) < SHAFT) {
            reached.push(`${zone} ${o.type} at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`);
            break;
          }
        }
      });
    }
    for (const t of [...garden.trunks, ...garden.slim]) if (Math.hypot(t.x, t.z) - t.radius * (1 + t.buttress * 2.4) < SHAFT) reached.push(`trunk at ${t.x}, ${t.z}`);
    for (const { crown } of [...garden.trunks, ...garden.slim]) if (crown && Math.hypot(crown.at[0], crown.at[2]) - crown.radius < SHAFT - 0.4) reached.push(`crown at ${crown.at}`);
    expect(reached).toEqual([]);
  });

  it.each([['plain', 5], ['rich', 5], ['rich', 1], ['plain', 2], ['rich', 6], ['rich', 8]] as const)('leaves room for every leaf to open when it is %s with %i projects', { timeout: 60_000 }, async (quality, count) => {
    if (count !== FILES.projects.length) withProjects(count);
    const garden = createGarden(createAir(quality), new PerspectiveCamera(), false);
    for (const zone of ZONES) await garden.grow(zone, { hurry: () => true, ready: async () => {} });
    const own = new Set<Object3D>();
    garden.leaves.forEach((leaf) => leaf.group.traverse((o) => void own.add(o)));
    const touched = new Set<string>();
    const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
    const [a, b, c] = corners;
    const p = new Vector3();
    for (const { object, zone, creature } of garden.items)
      object.traverse((o) => {
        const { geometry, matrixWorld } = o as Mesh<BufferGeometry>;
        const position = geometry?.getAttribute('position');
        // Plants are checked one by one as they're planted.
        if (!position || own.has(o) || 'isInstancedBufferGeometry' in geometry || 'isInstancedMesh' in o) return;
        const { index } = geometry;
        for (let i = 0; i + 2 < (index?.count ?? position.count); i += 3) {
          corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrixWorld));
          LEAVES.forEach((leaf, n) => {
            if (Math.max(a.y, b.y, c.y) < leaf.y - 6 || Math.min(a.y, b.y, c.y) > leaf.y + 6 || Math.min(...corners.map((v) => Math.hypot(v.x - leaf.x, v.z - leaf.z))) > 8) return;
            // A trunk is made of triangles several metres long, so they're gone over in small steps.
            const steps = Math.max(1, Math.min(60, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.2)));
            const [cos, sin] = [Math.cos(leaf.yaw), Math.sin(leaf.yaw)];
            for (let j = 0; j <= steps; j++)
              for (let k = 0; j + k <= steps; k++) {
                p.copy(a).multiplyScalar(j / steps).addScaledVector(b, k / steps).addScaledVector(c, 1 - (j + k) / steps);
                const [x, z] = [p.x - leaf.x, p.z - leaf.z];
                if (sweeps(leaf.words === 'left' ? 1 : -1, x * cos - z * sin, p.y - leaf.y, x * sin + z * cos, 0)) touched.add(`leaf ${n}: ${creature ? 'an animal' : 'something'} in ${zone}, ${object.position.toArray().map((v) => v.toFixed(1))}, near ${p.toArray().map((v) => v.toFixed(0))}`);
              }
          });
        }
      });
    expect([...touched]).toEqual([]);
  });
});
