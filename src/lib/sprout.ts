// The opening picture: a kapok grows from its seed in ink on paper while the forest loads, and the paper then opens through its crown.
// It knows nothing of the page, so it can draw in a worker, where the busy work of building the forest can't make it stumble.

const PAPER = '#f3ead3';
const INK = '#22302a';
const GREENS = ['#35503a', '#47663c', '#5f7f40', '#7b944a', '#a3ae5b'];
const TAU = Math.PI * 2;

export interface Limb {
  /** Start, bend and end of a curve. 1 is the height of the tree, y grows upwards from the ground. */
  path: [number, number, number, number, number, number];
  wide: [number, number];
  /** When it starts to grow and when it's done, 0 to 1. */
  from: number;
  to: number;
}
export interface Blade {
  x: number;
  y: number;
  turn: number;
  size: number;
  tone: number;
  from: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
function dice(seed: number) {
  let a = seed;
  const roll = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (from = 0, to = 1) => from + (to - from) * roll();
}

/** The whole tree, and when each piece of it appears. A piece never starts before the one that carries it has reached that far. */
export function planTree(seed = 52) {
  const roll = dice(seed);
  const limbs: Limb[] = [];
  const blades: Blade[] = [];
  function limb(x: number, y: number, way: number, long: number, wide: number, from: number, deep: number) {
    const time = [0.34, 0.2, 0.14, 0.1, 0.07][deep];
    // Boughs leave sideways and turn up to the light.
    const end = way + (Math.PI / 2 - way) * (deep ? roll(0.12, 0.42) : 0);
    const [mx, my] = [x + Math.cos(way) * long * 0.5, y + Math.sin(way) * long * 0.5];
    const [ex, ey] = [mx + Math.cos(end) * long * 0.5, my + Math.sin(end) * long * 0.5];
    const to = Math.min(0.92, from + time);
    limbs.push({ path: [x, y, mx, my, ex, ey], wide: [wide, wide * (deep ? 0.45 : 0.62)], from, to });
    const along = (t: number) => [(1 - t) ** 2 * x + 2 * t * (1 - t) * mx + t * t * ex, (1 - t) ** 2 * y + 2 * t * (1 - t) * my + t * t * ey] as const;
    if (deep === 4 || (deep === 3 && roll() < 0.35)) {
      for (let i = 0; i < 9; i++) {
        const far = Math.sqrt(roll()) * 0.036;
        const round = roll(0, TAU);
        blades.push({ x: ex + Math.cos(round) * far * 1.5, y: ey + Math.sin(round) * far * 0.8 + 0.006, turn: round + roll(-0.6, 0.6), size: roll(0.011, 0.021), tone: Math.round(Math.min(4, Math.max(0, 1.7 + Math.sin(round) * (far / 0.036) * 1.7 + roll(-1, 1)))), from: Math.min(0.96, to + roll(0, 0.1)) });
      }
      return;
    }
    const many = deep === 0 ? 9 : 4;
    for (let i = 0; i < many; i++) {
      const t = deep === 0 ? 0.72 + 0.28 * (i / (many - 1)) : 0.4 + 0.6 * (i / (many - 1));
      const [bx, by] = along(t);
      const side = i % 2 ? 1 : -1;
      // The last one carries the trunk on, so that it doesn't just stop.
      const out = deep === 0 && i === many - 1 ? Math.PI / 2 + 0.12 : deep === 0 ? Math.PI / 2 + side * roll(0.75, 1.3) * (1.1 - 0.55 * (i / many)) : end + side * roll(0.3, 0.85);
      limb(bx, by, out, (deep === 0 ? roll(0.25, 0.36) : long * roll(0.42, 0.6)) * (deep === 0 ? 1.1 - 0.35 * (i / many) : 1), wide * (deep === 0 ? (i === many - 1 ? 0.6 : 0.4) : 0.5), from + time * t, deep + 1);
    }
  }
  limb(0, 0, Math.PI / 2 - 0.02, 0.66, 0.05, 0.06, 0);
  // Buttresses above the ground, and roots under it.
  for (const side of [-1, 1]) {
    limbs.push({ path: [side * 0.012, 0.17, side * 0.02, 0.026, side * 0.085, -0.002], wide: [0.016, 0.02], from: 0.2, to: 0.42 });
    for (let i = 0; i < 6; i++) {
      const far = roll(0.06, 0.34);
      limbs.push({ path: [side * 0.01, 0, side * far * 0.5, -roll(0.01, 0.05), side * far, -roll(0.03, 0.13)], wide: [0.011, 0.0015], from: 0.02 + i * 0.02, to: 0.22 + i * 0.05 });
    }
  }
  return { limbs, blades };
}

type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface Sheet {
  width: number;
  height: number;
  density: number;
}

export function createSprout(pen: Pen, still: boolean) {
  const { limbs, blades } = planTree();
  const roll = dice(7);
  const hills = [0, 1, 2].map((row) => Array.from({ length: 15 }, (_, i) => ({ x: (i + roll(-0.3, 0.3)) / 14, r: roll(0.04, 0.085) * (1 + row * 0.35), up: roll(-0.02, 0.02) })));
  const ragged = Array.from({ length: 96 }, () => roll(-1, 1));
  let sheet: Sheet = { width: 1, height: 1, density: 1 };
  let goal = 0;
  let grown = 0;
  let leaving = false;
  /** How far the paper has opened, 0 to 1. */
  let open = 0;
  let clock = 0;

  /** A curve that gets thinner, drawn only as far as it has grown. */
  function stroke({ path: [x0, y0, x1, y1, x2, y2], wide, from, to }: Limb) {
    const k = ease(from, to, grown);
    if (k <= 0) return;
    const left: number[] = [], right: number[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = (i / 8) * k;
      const [x, y] = [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * x1 + t * t * x2, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * y1 + t * t * y2];
      const [dx, dy] = [(1 - t) * (x1 - x0) + t * (x2 - x1), (1 - t) * (y1 - y0) + t * (y2 - y1)];
      const w = ((wide[0] + (wide[1] - wide[0]) * t) / 2) * (0.35 + 0.65 * k) * (i === 8 && k < 1 ? 0.2 : 1) / (Math.hypot(dx, dy) || 1);
      left.push(x - dy * w, y + dx * w);
      right.unshift(x + dy * w, y - dx * w);
    }
    const all = [...left, ...right];
    pen.moveTo(all[0], all[1]);
    for (let i = 2; i < left.length; i += 2) pen.lineTo(all[i], all[i + 1]);
    for (let i = left.length; i < all.length; i += 2) pen.lineTo(all[i], all[i + 1]);
    pen.closePath();
  }

  function draw() {
    const { width, height, density } = sheet;
    const narrow = width < 760;
    const size = Math.min(height * 0.72, width * (narrow ? 0.84 : 0.62));
    const [cx, ground] = [width * (narrow ? 0.5 : 0.66), height * (narrow ? 0.5 : 0.86)];
    pen.setTransform(density, 0, 0, density, 0, 0);
    pen.globalCompositeOperation = 'source-over';
    pen.globalAlpha = 1;
    pen.fillStyle = PAPER;
    pen.fillRect(0, 0, width, height);
    // The sun comes up behind it, and the rest of the canopy out of the mist, in flat washes.
    pen.fillStyle = '#e9b98f';
    pen.globalAlpha = 0.34 * ease(0.1, 0.8, grown);
    pen.beginPath();
    pen.arc(cx - size * 0.3, ground - size * (0.1 + 0.62 * ease(0, 1, grown)), size * 0.13, 0, TAU);
    pen.fill();
    hills.forEach((row, n) => {
      const rise = ease(0.08 + n * 0.14, 0.6 + n * 0.14, grown);
      pen.fillStyle = ['#c9cfae', '#b3c09a', '#9cae87'][n];
      pen.globalAlpha = 0.5 * rise;
      pen.beginPath();
      const base = ground - size * (0.2 - n * 0.075) + size * 0.1 * (1 - rise);
      pen.rect(0, base, width, height);
      for (const { x, r, up } of row) pen.ellipse(x * width, base - up * size, r * size * 1.5, r * size, 0, 0, TAU);
      pen.fill();
    });
    // Ground.
    pen.globalAlpha = 1;
    pen.fillStyle = '#e4d6b4';
    pen.fillRect(0, ground, width, height - ground);
    pen.fillStyle = INK;
    pen.globalAlpha = 0.5;
    const wide = ease(0, 0.3, grown) * size * 0.75;
    pen.fillRect(cx - wide, ground - 0.5, wide * 2, 1);

    pen.globalAlpha = 1;
    pen.translate(cx, ground);
    pen.scale(size, -size);
    // The seed it all came from.
    pen.beginPath();
    pen.ellipse(0, -0.004, 0.011, 0.008, 0.3, 0, TAU);
    for (const it of limbs) stroke(it);
    pen.fillStyle = INK;
    pen.fill();
    const fly = ease(0, 0.8, open);
    GREENS.forEach((green, tone) => {
      pen.fillStyle = green;
      pen.beginPath();
      for (const it of blades) {
        if (it.tone !== tone) continue;
        const k = ease(it.from, it.from + 0.05, grown);
        if (!k) continue;
        const sway = still ? 0 : Math.sin(clock * 1.3 + it.x * 9) * 0.0022;
        // As the paper opens, every leaf is blown away from the middle of the crown.
        const x = it.x * (1 + fly * 2.4) + sway;
        const y = it.y + (it.y - 0.72) * fly * 2.4;
        const turn = it.turn + sway * 30 + fly * 3 * (tone - 2);
        const [c, s] = [Math.cos(turn) * it.size * k, Math.sin(turn) * it.size * k];
        pen.moveTo(x - c, y - s);
        pen.quadraticCurveTo(x - s * 0.55, y + c * 0.55, x + c, y + s);
        pen.quadraticCurveTo(x + s * 0.55, y - c * 0.55, x - c, y - s);
      }
      pen.fill();
    });
    if (!open) return;

    // The paper opens from the crown outwards. Its edge is wet, so it goes in three steps.
    pen.setTransform(density, 0, 0, density, 0, 0);
    pen.globalCompositeOperation = 'destination-out';
    pen.fillStyle = '#000';
    const reach = Math.hypot(Math.max(cx, width - cx), height) * 1.15;
    for (const [lead, strength] of [[1.1, 0.35], [1.04, 0.55], [0.97, 1]]) {
      pen.globalAlpha = still ? open : strength;
      pen.beginPath();
      if (still) pen.rect(0, 0, width, height);
      else
        ragged.forEach((_, i) => {
          const rough = (ragged[i] + ragged[(i + 1) % 96] + Math.sin(i * 0.79 + clock * 2)) * 0.035;
          const r = reach * open ** 1.7 * (lead + rough);
          pen.lineTo(cx + Math.cos((i / 96) * TAU) * r, ground - size * 0.72 + Math.sin((i / 96) * TAU) * r);
        });
      pen.fill();
    }
  }

  return {
    /** Whether the paper has begun to open. */
    get opens() {
      return open > 0;
    },
    size(next: Sheet) {
      sheet = next;
    },
    /** How much is really loaded, 0 to 1. */
    share(next: number) {
      goal = Math.max(goal, next);
    },
    /** All is loaded: it finishes growing, and then the paper opens. */
    leave() {
      leaving = true;
      goal = 1;
    },
    /** Draws the next picture, `dt` seconds later. True once there's nothing left to see. */
    step(dt: number) {
      clock += dt;
      // It runs after the real number, and never stands quite still while that waits.
      if (still) grown = goal;
      else grown = Math.min(1, grown + Math.max((goal - grown) * (1 - Math.exp(-dt * (leaving ? 7 : 2.6))), leaving ? dt * 0.5 : grown < goal + 0.03 ? dt * 0.012 : 0));
      if (leaving && grown > 0.985) {
        grown = 1;
        open = Math.min(1, open + dt / (still ? 0.25 : 1.15));
      }
      draw();
      return open >= 1;
    },
  };
}
export type Sprout = ReturnType<typeof createSprout>;

export type Word = { canvas: OffscreenCanvas; sheet: Sheet; still: boolean } | { sheet: Sheet } | { share: number } | { leave: true };
