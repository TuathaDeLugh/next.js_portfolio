/**
 * The maths of the liana. Pixels, with y growing downwards from the top of its strip, and `s` for the way along the vine:
 * down the first strand, round the loop, and back up the second.
 */

/** Metres at the top of the strip. The bottom is the forest floor. */
export const TOP = 54;
/** Where the loop turns, in metres: just clear of the ground. */
const TURN = 1.5;
/** Where one page's stretch ends and the next one's begins, in metres. A joint of the rope falls on each. */
const BORDERS = [42, 27] as const;
/** Pieces of rope: down to each border and to the loop, round it, and up to the first border and the top. */
const PIECES = { first: [2, 3, 5], loop: 6, second: [7, 2] } as const;

/** Where the two strands hang, in pixels from the left of the strip. */
const [DOWN, UP] = [25, 54];
const MIDDLE = (DOWN + UP) / 2;
/** The turn of the loop: half as wide as it gets, and how deep. Wood won't bend sharply, so the loop is wider than the strands are apart. */
const [BROAD, DEEP] = [19, 21];
/** How sharply it turns at its lowest point: the radius there. */
export const BEND = BROAD ** 2 / DEEP;

export type Strand = 0 | 1;
/** `climb` is the way up again, which belongs to no page. */
export type Part = 'home' | 'about' | 'work' | 'experience' | 'garden' | 'climb' | 'contact';
export interface Spot {
  x: number;
  y: number;
  turn: number;
}

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
export const smooth = (k: number) => {
  const c = clamp(k, 0, 1);
  return c * c * (3 - 2 * c);
};

export const yOf = (metres: number, tall: number) => clamp(1 - metres / TOP, 0, 1) * tall;

export interface Lay {
  tall: number;
  /** All of it, in pixels along the vine, and how far along its lowest point is. */
  long: number;
  low: number;
  /** Where the rope's points are along it. */
  joints: number[];
  /** Which pieces of rope belong to which stretch: the first of each, and one past the last. */
  parts: Record<Part, [number, number]>;
  /** A place on the vine at rest, and which way it runs there, in radians. Writes into `into`. */
  at(s: number, into?: Spot): Spot;
  /** How far along a strand this height is. */
  along(strand: Strand, metres: number): number;
}

/** The vine at rest. Wood never hangs quite straight, so it wanders a little on its way. */
export function layVine(tall: number): Lay {
  const low = yOf(TURN, tall);
  const bend = low - DEEP;
  const held = (y: number) => smooth(y / 46) * smooth((bend - y) / 70);
  const open = (y: number) => (BROAD - (MIDDLE - DOWN)) * smooth(1 - (bend - y) / 75);
  const xs: number[] = [];
  const ys: number[] = [];
  const put = (x: number, y: number) => {
    xs.push(x);
    ys.push(y);
  };
  for (let y = 0; y < bend; y += 0.5) put(DOWN - open(y) + held(y) * (2.5 * Math.sin(y * 0.0163 + 0.5) + 1.3 * Math.sin(y * 0.043 + 2)), y);
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * Math.PI;
    put(MIDDLE - Math.cos(a) * BROAD, bend + Math.sin(a) * DEEP);
  }
  for (let y = bend - 0.5; y > -0.5; y -= 0.5) put(UP + open(y) + held(y) * (2.2 * Math.sin(y * 0.0142 + 3.4) + 1.2 * Math.sin(y * 0.037 + 0.4)), Math.max(0, y));

  // The same curve again in steps of one pixel along its length, so that a place on it can be looked up directly.
  const px: number[] = [];
  const py: number[] = [];
  let gone = 0;
  for (let i = 1; i < xs.length; i++) {
    const step = Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
    while (px.length <= gone + step) {
      const k = step ? (px.length - gone) / step : 0;
      px.push(xs[i - 1] + (xs[i] - xs[i - 1]) * k);
      py.push(ys[i - 1] + (ys[i] - ys[i - 1]) * k);
    }
    gone += step;
  }
  const long = px.length - 1;
  const lowest = py.reduce((best, y, i) => (y > py[best] ? i : best), 0);

  // Long pieces down the strands and short ones round the loop, where it bends.
  const round = Math.round((Math.PI / 4) * (BROAD + DEEP));
  const [a, b] = [lowest - round, lowest + round];
  const joints: number[] = [0];
  const cut = (to: number, pieces: number) => {
    const from = joints[joints.length - 1];
    for (let i = 1; i <= pieces; i++) joints.push(from + ((to - from) * i) / pieces);
  };

  const lay: Lay = {
    tall,
    long,
    low: lowest,
    joints,
    parts: { home: [0, 2], about: [2, 5], work: [5, 10], experience: [10, 16], garden: [16, 18], climb: [18, 23], contact: [23, 25] },
    at(s, into = { x: 0, y: 0, turn: 0 }) {
      const c = clamp(s, 0, long);
      const i = Math.min(long - 1, Math.floor(c));
      const k = c - i;
      const [p, n] = [Math.max(0, i - 2), Math.min(long, i + 3)];
      into.x = px[i] + (px[i + 1] - px[i]) * k;
      into.y = py[i] + (py[i + 1] - py[i]) * k;
      into.turn = Math.atan2(py[n] - py[p], px[n] - px[p]);
      return into;
    },
    along(strand, metres) {
      const y = yOf(metres, tall);
      // Heights only ever fall along the first strand and rise along the second, so halving finds the place.
      let [from, to] = strand ? [long, lowest] : [0, lowest];
      if (y >= py[lowest]) return lowest;
      for (let i = 0; i < 24; i++) {
        const half = (from + to) / 2;
        const j = Math.min(long - 1, Math.floor(half));
        if (py[j] + (py[j + 1] - py[j]) * (half - j) < y) from = half;
        else to = half;
      }
      return (from + to) / 2;
    },
  };
  [...BORDERS.map((m) => lay.along(0, m)), a].forEach((s, i) => cut(s, PIECES.first[i]));
  cut(b, PIECES.loop);
  [lay.along(1, BORDERS[0]), long].forEach((s, i) => cut(s, PIECES.second[i]));
  return lay;
}

/** Keeps the order and the gaps, and moves everything as little as it can. `marks` go from low to high. */
function settle(marks: number[], gap: number, from: number, to: number) {
  // With the gaps taken out, all that's left is that no mark may come before the last one. Marks that do share their middle.
  const heaps: { sum: number; count: number }[] = [];
  marks.forEach((s, i) => {
    let heap = { sum: s - i * gap, count: 1 };
    while (heaps.length && heaps[heaps.length - 1].sum / heaps[heaps.length - 1].count > heap.sum / heap.count) {
      const last = heaps.pop()!;
      heap = { sum: last.sum + heap.sum, count: last.count + heap.count };
    }
    heaps.push(heap);
  });
  const last = to - (marks.length - 1) * gap;
  return heaps.flatMap(({ sum, count }) => Array<number>(count).fill(clamp(sum / count, from, Math.max(from, last)))).map((s, i) => s + i * gap);
}

/**
 * Makes room between a page's knot, which stays where it is, and its stops. Some go before the knot and some after it, whichever
 * way moves them least. They're `gap` apart, or closer when there's no room between `from` and `to`, but never less than `least`.
 */
export function spread(knot: number, marks: readonly number[], from: number, to: number, gap = 24, least = 15): number[] {
  let best: number[] | undefined;
  for (let room = gap; !best && room >= least; room -= 1) {
    let cost = Infinity;
    for (let before = 0; before <= marks.length; before++) {
      const after = marks.length - before;
      if (knot - before * room < from && before) continue;
      if (knot + after * room > to && after) continue;
      const placed = [...settle(marks.slice(0, before), room, from, knot - room), ...settle(marks.slice(before), room, knot + room, to)];
      const moved = placed.reduce((sum, s, i) => sum + (s - marks[i]) ** 2, 0);
      if (moved < cost - 0.01) [cost, best] = [moved, placed];
    }
  }
  return best ?? settle([...marks], least, knot + least, Infinity);
}

/** How hard things fall here. Less than on paper, because big things should look slow. */
const GRAVITY = 1300;

export interface Rope {
  /** Where the points are now. */
  x: Float64Array;
  y: Float64Array;
  /** For each piece: how it's turned (cosine, sine) and moved (x, y) from where it is at rest. */
  moves: Float64Array;
  step(dt: number): void;
  /** Something slides along it for a moment: at `s`, this many pixels a second. */
  tug(s: number, speed: number, dt: number): void;
  /** The pointer went from one place to another in `dt` seconds. True when it touched the vine. */
  brush(x0: number, y0: number, x1: number, y1: number, dt: number): boolean;
  /** A breath of wind: pixels a second squared, and its sign is the direction. */
  blow(force: number): void;
  /** 1 to let it swing, more to calm it down. */
  hold(grip: number): void;
  calm(): boolean;
  rest(): void;
  /** Where a spot on the vine is now. Writes into `into`. */
  find(s: number, into: { x: number; y: number }): void;
}

/**
 * A hanging rope, held at both ends. What's under a piece pulls it straight, so it's stiff at the top and lazy at the loop, and that's
 * all gravity does here: the shape it has at rest is the one the wood grew into.
 */
export function createRope(lay: Lay): Rope {
  const n = lay.joints.length;
  const rest = lay.joints.map((s) => lay.at(s));
  const x = Float64Array.from(rest, (p) => p.x);
  const y = Float64Array.from(rest, (p) => p.y);
  const [vx, vy, ax, ay] = [0, 1, 2, 3].map(() => new Float64Array(n));
  const long = Float64Array.from({ length: n - 1 }, (_, i) => Math.hypot(rest[i + 1].x - rest[i].x, rest[i + 1].y - rest[i].y));
  const bottom = Math.max(...rest.map((p) => p.y));
  /** The pull along each piece, over its length. */
  const pull = Float64Array.from({ length: n - 1 }, (_, i) => (GRAVITY * (bottom - (rest[i].y + rest[i + 1].y) / 2 + 16)) / long[i]);
  /** How much wood hangs on each point. */
  const heavy = Float64Array.from({ length: n }, (_, i) => ((long[i - 1] ?? 0) + (long[i] ?? 0)) / 2);
  const moves = new Float64Array((n - 1) * 4);
  let [wind, blown, grip] = [0, 9, 1];

  const pieceAt = (s: number) => {
    let i = 0;
    while (i < n - 2 && lay.joints[i + 1] < s) i++;
    return i;
  };
  const spot: Spot = { x: 0, y: 0, turn: 0 };
  const pose = () => {
    for (let i = 0; i < n - 1; i++) {
      const [a, b] = [rest[i], rest[i + 1]];
      const [dx, dy, ex, ey] = [b.x - a.x, b.y - a.y, x[i + 1] - x[i], y[i + 1] - y[i]];
      const size = dx * dx + dy * dy;
      const c = (dx * ex + dy * ey) / size;
      const t = (dx * ey - dy * ex) / size;
      moves[i * 4] = c;
      moves[i * 4 + 1] = t;
      moves[i * 4 + 2] = x[i] - (c * a.x - t * a.y);
      moves[i * 4 + 3] = y[i] - (t * a.x + c * a.y);
    }
  };
  pose();

  function move(dt: number) {
    blown += dt;
    for (let i = 1; i < n - 1; i++) {
      const [ux, uy] = [x[i] - rest[i].x, y[i] - rest[i].y];
      const [k0, k1] = [pull[i - 1] / heavy[i], pull[i] / heavy[i]];
      // Wind comes in over the canopy first, and little of it gets down to the ground.
      const high = 1 - rest[i].y / lay.tall;
      const since = (blown - (1 - high) * 0.7) / 2.6;
      const gust = since > 0 && since < 1 ? wind * Math.sin(since * Math.PI) ** 2 * (0.45 + 0.55 * high) : 0;
      // The further it's pulled out the harder it comes back, so it never leaves its strip.
      const back = 3 + 0.12 * (ux * ux + uy * uy);
      // Wood creaks: neighbours that move apart slow each other down, and that takes the small shakes out first.
      const rub = 1.6;
      ax[i] = k0 * (x[i - 1] - rest[i - 1].x - ux) + k1 * (x[i + 1] - rest[i + 1].x - ux) - back * ux + rub * (vx[i - 1] + vx[i + 1] - 2 * vx[i]) + gust;
      ay[i] = k0 * (y[i - 1] - rest[i - 1].y - uy) + k1 * (y[i + 1] - rest[i + 1].y - uy) - back * uy + rub * (vy[i - 1] + vy[i + 1] - 2 * vy[i]);
    }
    const slow = Math.exp(-1.15 * grip * dt);
    for (let i = 1; i < n - 1; i++) {
      vx[i] = (vx[i] + ax[i] * dt) * slow;
      vy[i] = (vy[i] + ay[i] * dt) * slow;
      // Until the lengths are put right below, these hold where it was.
      ax[i] = x[i];
      ay[i] = y[i];
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
    }
    for (let pass = 0; pass < 6; pass++) {
      for (let j = 0; j < n - 1; j++) {
        const i = pass % 2 ? n - 2 - j : j;
        const [dx, dy] = [x[i + 1] - x[i], y[i + 1] - y[i]];
        const far = Math.hypot(dx, dy) || 1e-6;
        const off = (far - long[i]) / far;
        const first = i === 0 ? 0 : i === n - 2 ? 1 : 0.5;
        x[i] += dx * off * first;
        y[i] += dy * off * first;
        x[i + 1] -= dx * off * (1 - first);
        y[i + 1] -= dy * off * (1 - first);
      }
    }
    for (let i = 1; i < n - 1; i++) {
      vx[i] = (x[i] - ax[i]) / dt;
      vy[i] = (y[i] - ay[i]) / dt;
    }
  }

  return {
    x,
    y,
    moves,
    step(dt) {
      if (!(dt > 0)) return;
      const whole = Math.min(dt, 0.05);
      const steps = Math.ceil(whole * 100);
      for (let i = 0; i < steps; i++) move(whole / steps);
      pose();
    },
    tug(s, speed, dt) {
      const i = pieceAt(s);
      const k = clamp((s - lay.joints[i]) / (lay.joints[i + 1] - lay.joints[i]), 0, 1);
      // It climbs hand over hand, now on the one side and now on the other.
      const push = clamp(speed, -700, 700) * 1.3 * dt * Math.sin(s * 0.045);
      if (i > 0) vx[i] += push * (1 - k);
      if (i + 1 < n - 1) vx[i + 1] += push * k;
    },
    brush(x0, y0, x1, y1, dt) {
      const [px, py] = [clamp((x1 - x0) / dt, -800, 800), clamp((y1 - y0) / dt, -800, 800)];
      let touched = false;
      for (let i = 0; i < n - 1; i++) {
        const [dx, dy] = [x[i + 1] - x[i], y[i + 1] - y[i]];
        let [near, where] = [Infinity, 0];
        for (let j = 1; j <= 5; j++) {
          const [qx, qy] = [x0 + ((x1 - x0) * j) / 5 - x[i], y0 + ((y1 - y0) * j) / 5 - y[i]];
          const k = clamp((qx * dx + qy * dy) / (dx * dx + dy * dy), 0, 1);
          const far = Math.hypot(qx - dx * k, qy - dy * k);
          if (far < near) [near, where] = [far, k];
        }
        if (near > 12) continue;
        touched = true;
        // It's carried along with the pointer for a moment, and never goes faster than it.
        const grab = (1 - smooth(near / 12)) * 0.5;
        for (const [j, share] of [
          [i, 1 - where],
          [i + 1, where],
        ]) {
          if (j === 0 || j === n - 1) continue;
          vx[j] += (px * 0.1 - vx[j]) * grab * share;
          vy[j] += (py * 0.02 - vy[j]) * grab * share;
        }
      }
      return touched;
    },
    blow(force) {
      wind = force;
      blown = 0;
    },
    hold(value) {
      grip = value;
    },
    calm() {
      if (blown < 3.4) return false;
      for (let i = 1; i < n - 1; i++) {
        if (Math.abs(x[i] - rest[i].x) + Math.abs(y[i] - rest[i].y) > 0.05 || Math.abs(vx[i]) + Math.abs(vy[i]) > 0.4) return false;
      }
      return true;
    },
    rest() {
      rest.forEach((p, i) => {
        x[i] = p.x;
        y[i] = p.y;
      });
      vx.fill(0);
      vy.fill(0);
      blown = 9;
      pose();
    },
    find(s, into) {
      const p = lay.at(s, spot);
      const i = pieceAt(s) * 4;
      into.x = moves[i] * p.x - moves[i + 1] * p.y + moves[i + 2];
      into.y = moves[i + 1] * p.x + moves[i] * p.y + moves[i + 3];
    },
  };
}
