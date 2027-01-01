import { Vector3 } from 'three';
import { clamp, mix, type Random } from '../kit';
import type { Stem } from './wood';

/**
 * A strangler fig that has nearly closed round its host. A bird left the seed high up. Roots came down the trunk, met, and grew into each other,
 * so now there's a lattice of them with dark windows between.
 */
export function strangler(random: Random, { trunk, from, to, roots = 9, facing }: { trunk(y: number): { at: Vector3; radius: number }; from: number; to: number; roots?: number; facing: number }): Stem[] {
  const stems: Stem[] = [];
  const on = (y: number, yaw: number, off: number) => {
    const { at, radius } = trunk(Math.max(0, y));
    return new Vector3(at.x + Math.sin(yaw) * (radius + off), y, at.z + Math.cos(yaw) * (radius + off));
  };
  // Each root wanders on its own, but two neighbours lean together and apart by turns, so they meet every few metres.
  const ways = Array.from({ length: roots }, (_, i) => {
    const middle = facing + ((i + 0.5) / roots) * Math.PI * 2;
    const [a, b] = [random.between(0, 6.28), random.between(0.5, 0.8)];
    return (y: number) => middle + (Math.PI / roots) * (0.95 * (i % 2 ? 1 : -1) * Math.sin(y * 0.62) + 0.35 * Math.sin(y * b + a) + 0.18 * Math.sin(y * 2.1 + a * 2));
  });
  const thick = ways.map((_, i) => 0.062 + 0.045 * Math.abs(Math.sin(i * 2.4 + 1)));
  const steps = Math.max(4, Math.round((to - from) / 0.5));
  ways.forEach((way, i) => {
    const top = to - random.between(0, 2.2);
    stems.push({
      path: Array.from({ length: steps + 1 }, (_, k) => mix(top, from, k / steps)).map((y) => on(y, way(y), thick[i] * 0.35 + (y < 0.9 ? 0.3 * (1 - y / 0.9) ** 2 : 0))),
      from: thick[i] * 0.5, to: thick[i] * 1.25, sort: 'root', pieces: 2, sides: 9, flat: 0.85, open: 0.72,
    });
  });
  // Cross pieces, where one has grown over to the next.
  for (let y = from + 0.8; y < to - 2.5; y += random.between(0.45, 0.95)) {
    const i = Math.floor(random() * roots);
    const [one, two] = [ways[i], ways[(i + 1) % roots]];
    const drop = random.between(0.35, 1);
    const [a, b] = [one(y), two(y - drop) + (i === roots - 1 ? Math.PI * 2 : 0)];
    if (Math.abs(b - a) * trunk(y).radius < 0.1) continue;
    const r = Math.min(thick[i], thick[(i + 1) % roots]) * random.between(0.45, 0.8);
    stems.push({ path: [0, 0.3, 0.7, 1].map((k) => on(y - drop * clamp(k * k * (3 - 2 * k)), mix(a, b, k), r * 0.3)), from: r, to: r, sort: 'root', pieces: 3, sides: 7, open: 0.68 });
  }
  // Thin young ones still feel their way down.
  for (let i = 0; i < roots; i++) {
    const yaw = facing + random.between(-1.6, 1.6);
    const top = random.between(from + 3, to);
    const long = random.between(1.5, 5);
    stems.push({ path: Array.from({ length: 8 }, (_, k) => on(Math.max(from, top - (long * k) / 7), yaw + 0.1 * Math.sin(k * 1.7 + i), 0.012 + 0.05 * Math.sin((k / 7) * 3))), from: 0.016, to: 0.006, sort: 'root', pieces: 2, sides: 5, open: 0.8 });
  }
  return stems;
}
