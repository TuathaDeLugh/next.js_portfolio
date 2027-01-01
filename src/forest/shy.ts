/** How far off the pointer still bothers a fish, how hard it pushes, and how a fish drifts back. */
const NEAR = 0.35;
const PUSH = 15;
const HOME = 2.6;
const DRAG = 3.1;
const FASTEST = 5;
/** How hard they turn away from something round, such as the submarine. */
const SWERVE = 60;
/** Clear water kept behind a sheet of paper, and how far beside it they begin to fall back. */
const BEHIND = 0.2;
const BESIDE = 1.6;

interface Spot {
  x: number;
  y: number;
  z: number;
}

/** Something round that everybody swims round. */
export interface Ball extends Spot {
  r: number;
}

/** A sheet of paper hanging in the water. Everybody passes behind it, never through it. */
export interface Wall {
  at: Spot;
  /** Along the sheet, up it, and out of it towards the eye. All one long. */
  right: Spot;
  up: Spot;
  out: Spot;
  /** Half its width and height. */
  wide: number;
  high: number;
}

interface Watch {
  eye: Spot;
  /** Where the pointer looks, and how alarming it is. */
  scare: Spot & { w: number };
  balls: readonly Ball[];
}

/**
 * Fish that keep away from the pointer. Each has a speed of its own, so it gathers pace, swerves
 * and drifts home. It never turns up somewhere else from one frame to the next.
 * `room` is half as long as one of them. Not everybody minds the pointer.
 */
export function createShy(count: number, room: number, bold = false) {
  /** How far each one has strayed from its place in the school, and how fast it's moving there. */
  const strayed = new Float32Array(count * 3);
  const rush = new Float32Array(count * 3);
  /** Its place in the school, and which way it faces there. */
  const home = new Float32Array(count * 3);
  const facing = new Float32Array(count * 3);
  // Some are jumpier than others, so a school opens up instead of moving as one piece.
  const nerve = Float32Array.from({ length: count }, (_, i) => 0.7 + 0.6 * ((i * 0.618) % 1));

  return {
    count,
    strayed,
    rush,
    home,
    facing,
    calm() {
      strayed.fill(0);
      rush.fill(0);
    },
    /** `place` gives the place in the school of each fish and the way it faces, written into the array it's handed. */
    step(dt: number, { eye, scare, balls }: Watch, place: (i: number, into: number[]) => void) {
      const steps = Math.max(1, Math.ceil(dt / 0.02));
      const h = dt / steps;
      const at = [0, 0, 0, 1, 0, 0];
      for (let i = 0; i < count; i++) {
        const k = i * 3;
        place(i, at);
        for (let axis = 0; axis < 3; axis++) {
          home[k + axis] = at[axis];
          facing[k + axis] = at[axis + 3];
        }
        if (!dt) continue;
        for (let s = 0; s < steps; s++) {
          // From the nearest point on the line you're looking along, to the fish.
          let x = at[0] + strayed[k] - eye.x;
          let y = at[1] + strayed[k + 1] - eye.y;
          let z = at[2] + strayed[k + 2] - eye.z;
          const along = Math.max(0, x * scare.x + y * scare.y + z * scare.z);
          x -= scare.x * along;
          y -= scare.y * along;
          z -= scare.z * along;
          const d2 = x * x + y * y + z * z;
          // Nothing right on the line, where there's no telling which way is away.
          const push = bold ? 0 : (PUSH * nerve[i] * scare.w * Math.exp(-d2 * NEAR)) / Math.sqrt(d2 + 0.16);
          // Steer round the submarine and the like, harder the nearer they get.
          let [ax, ay, az] = [0, 0, 0];
          for (const ball of balls) {
            const [bx, by, bz] = [at[0] + strayed[k] - ball.x, at[1] + strayed[k + 1] - ball.y, at[2] + strayed[k + 2] - ball.z];
            const far = Math.hypot(bx, by, bz);
            const wide = room + ball.r;
            if (far < wide) {
              const steer = (SWERVE * (1 - far / wide)) / (far + 0.05);
              ax += bx * steer;
              ay += by * steer;
              az += bz * steer;
            }
          }
          rush[k] += h * (ax + x * push - HOME * strayed[k] - DRAG * rush[k]);
          rush[k + 1] += h * (ay + y * push - HOME * strayed[k + 1] - DRAG * rush[k + 1]);
          rush[k + 2] += h * (az + z * push - HOME * strayed[k + 2] - DRAG * rush[k + 2]);
          const pace = Math.hypot(rush[k], rush[k + 1], rush[k + 2]);
          const held = pace > FASTEST ? FASTEST / pace : 1;
          for (let axis = 0; axis < 3; axis++) {
            rush[k + axis] *= held;
            strayed[k + axis] += h * rush[k + axis];
          }
        }
        // The submarine can be faster than any fish. Then it shoulders them aside.
        for (const ball of balls) {
          const [bx, by, bz] = [at[0] + strayed[k] - ball.x, at[1] + strayed[k + 1] - ball.y, at[2] + strayed[k + 2] - ball.z];
          const far = Math.hypot(bx, by, bz);
          const least = (room + ball.r) * 0.7;
          if (far < least) {
            const out = far > 0.001 ? (least - far) / far : 0;
            strayed[k] += far > 0.001 ? bx * out : 0;
            strayed[k + 1] += far > 0.001 ? by * out : least;
            strayed[k + 2] += far > 0.001 ? bz * out : 0;
          }
        }
      }
    },
  };
}

/** A school as its neighbours see it. */
export interface School {
  count: number;
  strayed: Float32Array;
  home: Float32Array;
  facing: Float32Array;
  /** Half the length of each one. */
  reach: Float32Array;
  /** How wide it is across the way it faces, as a share of its length. */
  slim: number;
  /** The most room any of them takes, whichever way you come at it. */
  widest: number;
  /** It has only just come into sight, so it can still be put somewhere else. */
  fresh: boolean;
}

/** How much room one takes up in a given direction: long bodies need more ahead than beside. */
export function roomFor(school: School, i: number, x: number, y: number, z: number) {
  const k = i * 3;
  const c = x * school.facing[k] + y * school.facing[k + 1] + z * school.facing[k + 2];
  const { slim } = school;
  return school.reach[i] * Math.sqrt(c * c + slim * slim * Math.max(0, 1 - c * c));
}

/** Moves any two that are too close away from each other, the smaller one further. `share` is how much of the gap to make up. Gives back how close the worst two were. */
export function keepApart(schools: readonly School[], share: number, onlyFresh = false) {
  let worst = 0;
  schools.forEach((a, s) => {
    for (let i = 0; i < a.count; i++) {
      const k = i * 3;
      for (let t = 0; t <= s; t++) {
        const b = schools[t];
        if (onlyFresh && !a.fresh && !b.fresh) continue;
        const most = (a.widest + b.widest) * 1.25;
        for (let j = 0; j < (t === s ? i : b.count); j++) {
          const m = j * 3;
          let x = a.home[k] + a.strayed[k] - b.home[m] - b.strayed[m];
          if (x > most || x < -most) continue;
          let y = a.home[k + 1] + a.strayed[k + 1] - b.home[m + 1] - b.strayed[m + 1];
          if (y > most || y < -most) continue;
          let z = a.home[k + 2] + a.strayed[k + 2] - b.home[m + 2] - b.strayed[m + 2];
          let far = Math.hypot(x, y, z);
          if (far > most) continue;
          // Right on top of each other, one goes up.
          if (far < 1e-4) [x, y, z, far] = [0, 1e-4, 0, 1e-4];
          x /= far;
          y /= far;
          z /= far;
          const gap = (roomFor(a, i, x, y, z) + roomFor(b, j, x, y, z)) * 1.25 - far;
          if (gap <= 0) continue;
          worst = Math.max(worst, gap);
          let [mine, theirs] = [b.reach[j] ** 3, a.reach[i] ** 3];
          if (onlyFresh && !a.fresh) mine = 0;
          if (onlyFresh && !b.fresh) theirs = 0;
          const move = (gap * share) / (mine + theirs);
          a.strayed[k] += x * move * mine;
          a.strayed[k + 1] += y * move * mine;
          a.strayed[k + 2] += z * move * mine;
          b.strayed[m] -= x * move * theirs;
          b.strayed[m + 1] -= y * move * theirs;
          b.strayed[m + 2] -= z * move * theirs;
        }
      }
    }
  });
  return worst;
}

const dot = (a: Spot, x: number, y: number, z: number) => a.x * x + a.y * y + a.z * z;

/** Moves anybody who would touch a ball out of it, and anybody level with a sheet behind it. */
export function keepOut(school: School, balls: readonly Ball[], walls: readonly Wall[], share: number) {
  const { strayed, home, reach } = school;
  for (let i = 0; i < school.count; i++) {
    const k = i * 3;
    for (const ball of balls) {
      const [x, y, z] = [home[k] + strayed[k] - ball.x, home[k + 1] + strayed[k + 1] - ball.y, home[k + 2] + strayed[k + 2] - ball.z];
      const far = Math.max(1e-4, Math.hypot(x, y, z));
      const gap = ball.r + roomFor(school, i, x / far, y / far, z / far) - far;
      if (gap <= 0) continue;
      strayed[k] += (x / far) * gap * share;
      strayed[k + 1] += (y / far) * gap * share;
      strayed[k + 2] += (z / far) * gap * share;
    }
    for (const { at, right, up, out, wide, high } of walls) {
      const [x, y, z] = [home[k] + strayed[k] - at.x, home[k + 1] + strayed[k + 1] - at.y, home[k + 2] + strayed[k + 2] - at.z];
      const near = dot(out, x, y, z);
      // Well out in front there's room to pass.
      if (near > 3) continue;
      const beside = Math.max(Math.abs(dot(right, x, y, z)) - wide, Math.abs(dot(up, x, y, z)) - high) - reach[i];
      if (beside > BESIDE) continue;
      const gap = near + roomFor(school, i, out.x, out.y, out.z) + BEHIND - 4 * Math.max(0, beside / BESIDE);
      if (gap <= 0) continue;
      strayed[k] -= out.x * gap * share;
      strayed[k + 1] -= out.y * gap * share;
      strayed[k + 2] -= out.z * gap * share;
    }
  }
}
