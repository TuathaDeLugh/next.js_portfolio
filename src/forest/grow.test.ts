import { type BufferGeometry, type Mesh, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { FILES, read } from '../content/live';
import { createGarden, type Zone } from './grow';
import { createAir } from './kit';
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
});
