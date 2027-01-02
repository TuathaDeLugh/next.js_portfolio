// Small sums that everything uses. They stand apart from the kit so that a worker can have them without all of three.js.

/** The same numbers every time, so the forest is the same forest on every visit. */
export function createRandom(seed: number) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, {
    between: (from: number, to: number) => from + next() * (to - from),
    pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)],
  });
}
export type Random = ReturnType<typeof createRandom>;

export const clamp = (v: number, from = 0, to = 1) => Math.min(to, Math.max(from, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (from: number, to: number, v: number) => {
  const k = clamp((v - from) / (to - from));
  return k * k * (3 - 2 * k);
};
