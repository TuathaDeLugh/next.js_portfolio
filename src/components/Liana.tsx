'use client';

import { type CSSProperties, memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { GARDEN } from '../content/garden';
import { ABOUT, CONTACT, EXPERIENCE, HOME, JOBS, ME, PROJECTS, walk, whenRead, WORK } from '../content/live';
import type { PlaceAt, StopAt } from '../forest/places';
import { BEND, createRope, type Lay, layVine, type Part, smooth, type Spot, spread } from '../lib/vine';
import { Go } from './forest';
import css from './liana.module.css';

interface Props {
  place: PlaceAt;
  /** Which of its stops the camera is at. */
  stop: number;
  /** Nothing moves by itself. */
  still: boolean;
  /** How high the camera is now, in metres. Asked every frame. */
  height: () => number;
  onStop(index: number): void;
}

/** The strip it hangs in: from under the header to just above the bottom of the window. The styles say the same. */
const [WIDE, HEAD, FOOT] = [72, 88, 28];
const ROOM = '(min-width: 960px) and (min-height: 560px)';

/** Where each page's knot is tied: metres, and on which strand. */
const TIED: Record<string, { metres: number; strand: 0 | 1 }> = {
  '/': { metres: 52, strand: 0 },
  '/about': { metres: 34, strand: 0 },
  '/work': { metres: 24, strand: 0 },
  '/experience': { metres: 1.5, strand: 0 },
  // On the ground too, but with room below it for the stops of Experience.
  '/garden': { metres: 8, strand: 1 },
  '/contact': { metres: 50, strand: 1 },
};
const sectionOf = (place: PlaceAt) => walk().findIndex(({ path }) => path === place.path || (path !== '/' && place.path.startsWith(`${path}/`)));

let NAMES: Record<string, string> = {};
whenRead(() => {
  NAMES = {
    hello: ME.name,
    selected: HOME.selected.title,
    onward: HOME.onward.title,
    who: 'Who I am',
    does: ABOUT.does.title,
    skills: ABOUT.skills.title,
    how: ABOUT.how.title,
    smaller: WORK.smaller.title,
    rings: `The years since ${JOBS[0].from.slice(0, 4)}`,
    education: EXPERIENCE.education,
    write: CONTACT.heading,
    commits: GARDEN.commits.title,
    flowers: GARDEN.visitors.title,
    story: 'The full story',
    next: 'The next project',
  };
});
/** What a stop is called on the map. */
const nameOf = (place: PlaceAt, { id }: StopAt) => {
  const project = PROJECTS.find((p) => p.id === id || (id === 'top' && place.id === `work/${p.id}`));
  return project?.name ?? JOBS.find((j) => j.id === id)?.at ?? NAMES[id] ?? id;
};

/* ---------- The drawing ---------- */

const r = (n: number) => Math.round(n * 100) / 100;
/** A real overhand knot, open where the vine passes under itself. */
const KNOT =
  'M0 -8.6C.1 -8.3 .4 -7.5 .6 -7C.9 -6.4 1.2 -5.6 1.4 -5.3M1.2 -2.2C1 -2 .5 -1.2 .1 -.8C-.3 -.3 -.7 .1 -1.2 .5C-1.6 .8 -2.2 1 -2.6 1.4C-3 1.8 -3.5 2.4 -3.6 2.9C-3.7 3.4 -3.5 4.1 -3.1 4.4C-2.7 4.7 -1.9 4.8 -1.3 4.8C-.7 4.9 .1 4.5 .4 4.5M3 2.4C3.1 2.1 3.6 1.4 3.8 .9C3.9 .4 3.9 -.1 3.8 -.6C3.7 -1.2 3.4 -1.7 3.2 -2.1C2.9 -2.6 2.5 -3.1 2.1 -3.4C1.7 -3.8 1.3 -4.1 .8 -4.3C.3 -4.6 -.3 -4.7 -.8 -4.8C-1.4 -4.9 -2 -4.9 -2.5 -4.7C-2.9 -4.5 -3.6 -4.1 -3.7 -3.6C-3.9 -3.2 -3.5 -2.6 -3.2 -2.2C-2.9 -1.7 -2.2 -1.2 -2 -1M.5 1.2C.7 1.5 1.2 2.1 1.5 2.6C1.7 3.1 1.9 3.6 1.8 4.1C1.8 4.6 1.4 5.1 1.2 5.6C1 6.1 .7 6.6 .5 7.1C.3 7.6 .1 8.4 0 8.6';
/** Two turns of a tendril round the vine. */
const HITCH = 'M1.9 -3.3C3 -3.5 3.8 -2.9 3.4 -2C2.7 -.3 -1.9 .9 -3.3 -.5M-2 .4C-3.1 .6 -3.9 1.3 -3.4 2.1C-2.3 3.7 2.5 2.5 3.4 .7C3.6 .3 3.5 -.1 3.1 -.4';
/** The same knot tied where the vine turns with this radius. */
const bent = (path: string, radius: number) =>
  path.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${r(radius - (radius - Number(x)) * Math.cos(Number(y) / radius))} ${r((radius - Number(x)) * Math.sin(Number(y) / radius))}`);
/** How much of the vine a knot takes up, each way from its middle. */
const KNOTTED = 8.4;

interface Piece {
  /** The strand in front, and the other one. */
  bark: string;
  under: string;
  /** Fine lines: aerial roots, and the young shoot that winds along Work. */
  fine: string;
  leaves: { x: number; y: number; turn: number; size: number }[];
}

/** One piece of a stem, as the outline of a line that swells and thins. `shape` gives how far aside it is at `s` and half its width. */
function outline(lay: Lay, from: number, to: number, shape: (s: number) => [number, number]) {
  const steps = Math.max(2, Math.ceil((to - from) / 4));
  const [left, right]: [number, number][][] = [[], []];
  // Half a step over both ends, because the line below starts and stops half way between two points. So the pieces join smoothly.
  for (let i = -0.5; i <= steps + 0.5; i++) {
    const s = from + ((to - from) * i) / steps;
    const { x, y, turn } = lay.at(s);
    const [aside, half] = shape(s);
    const [nx, ny] = [-Math.sin(turn), Math.cos(turn)];
    left.push([x + nx * (aside + half), y + ny * (aside + half)]);
    right.unshift([x + nx * (aside - half), y + ny * (aside - half)]);
  }
  return `M${flow(left)}L${flow(right)}Z`;
}
/** A smooth line past these points: each pulls at it, and it goes through the middle between each two. */
function flow(points: [number, number][]) {
  const middle = (i: number) => `${r((points[i][0] + points[i + 1][0]) / 2)} ${r((points[i][1] + points[i + 1][1]) / 2)}`;
  return middle(0) + points.slice(1, -1).map(([x, y], i) => `Q${r(x)} ${r(y)} ${middle(i + 1)}`).join('');
}

/** Draws the whole vine once, at rest, in the pieces that the rope will carry. */
function draw(tall: number) {
  const lay = layVine(tall);
  const knots = walk().map(({ path }) => lay.along(TIED[path].strand, TIED[path].metres));
  const [work, last] = [knots[2], lay.along(0, 3)];
  const clear = (s: number) => Math.min(...knots.map((k) => Math.abs(k - s)));

  // Two stems wind round each other, now loosely and now tightly. Whichever passes in front looks thicker.
  const wind = (s: number) => s * 0.183 + 1.1 * Math.sin(s * 0.021) + 0.5 * Math.sin(s * 0.057 + 1);
  const stem = (side: 1 | -1) => (s: number): [number, number] => {
    const near = clear(s);
    if (near < KNOTTED) return [0, 0];
    const open = smooth((near - KNOTTED) / 13) * smooth(Math.min(s, lay.long - s) / 14);
    // Older wood is thicker, and the vine is oldest where it comes from.
    const age = 1.06 - 0.26 * (s / lay.long);
    const girth = age * (0.92 + 0.13 * Math.sin(s * 0.033 + side) + 0.08 * Math.sin(s * 0.11));
    const front = Math.cos(wind(s)) * side;
    return [side * Math.sin(wind(s)) * 1.42 * age * open, girth * (0.68 + (0.3 * front - 0.06) * open)];
  };
  // A young shoot winds along the whole stretch of Work and lets go at its end.
  const shoot = (s: number): [number, number] => {
    const [k, end] = [(s - work) * 0.088, smooth((s - work - 7) / 26) * smooth((last + 2 - s) / 14)];
    return [Math.sin(k) * (4.1 + 0.8 * Math.sin(s * 0.03)) * end, 0.36 + 0.14 * Math.cos(k)];
  };

  const pieces = lay.joints.slice(1).map((to, i): Piece => {
    const from = lay.joints[i];
    const fine = work + 6 < to && last > from ? outline(lay, Math.max(from, work + 6), Math.min(to, last), shoot) : '';
    return { bark: outline(lay, from, to, stem(1)), under: outline(lay, from, to, stem(-1)), fine, leaves: [] };
  });
  const pieceAt = (s: number) => pieces[lay.joints.findLastIndex((j, i) => j <= s && i < pieces.length)];

  // Aerial roots, as fine as hairs, feel their way down from it.
  const root = (s: number, side: number, long: number, lean = 0.26) => {
    const { x, y } = lay.at(s);
    const a = x + side * 0.9;
    const out = side * long * lean;
    const end = `${r(a + out * 0.9)} ${r(y + long)}`;
    pieceAt(s).fine +=
      `M${r(a)} ${r(y - 1.6)}C${r(a + out * 0.5)} ${r(y + long * 0.06)} ${r(a + out * 1.25 + side * 0.35)} ${r(y + long * 0.3)} ${end}` +
      `C${r(a + out * 1.25 - side * 0.35)} ${r(y + long * 0.34)} ${r(a + out * 0.4)} ${r(y + long * 0.14)} ${r(a)} ${r(y + 1.4)}Z`;
  };
  const ground = (s: number, side: number, lean: number, short = 0) => root(s, side, tall - lay.at(s).y - short, lean);
  root(lay.along(0, 47.4), 1, 17);
  root(lay.along(0, 27.5), 1, 24, 0.22);
  root(lay.along(0, 27), -1, 12);
  root(lay.along(1, 20.5), 1, 21, 0.2);
  root(lay.along(1, 20.1), -1, 12);
  root(lay.along(1, 37), -1, 15);
  // At the turn they've reached the ground.
  ground(lay.low - 31, -1, 0.14, 2);
  ground(lay.low - 17, -1, 0.2);
  ground(lay.low + 15, 1, 0.1, 5);
  ground(lay.low + 27, 1, 0.16);

  const leaf = (s: number, side: number, size: number, droop = 0.5) => pieceAt(s).leaves.push({ ...lay.at(s), turn: side * droop, size });
  leaf(lay.along(0, 42.2), -1, 1);
  leaf(lay.along(1, 30), 1, 0.86);
  leaf(lay.along(1, 29.2), -1, 0.66, 0.7);

  return { lay, knots, pieces };
}
type Vine = ReturnType<typeof draw>;

/** A leaf on its stalk, hanging from 0, 0. The tip is long and thin, so that rain runs off it. The gap between its halves is its rib. */
const Leaflet = ({ x, y, turn, size }: Piece['leaves'][number]) => (
  <g transform={`translate(${r(x)} ${r(y)}) scale(${turn < 0 ? -size : size} ${size})`}>
    <path d="M0 -.6C2.6 -1.2 4.6 -.6 5.9 1.2L5.4 1.7C4.2 .2 2.4 0 0 .5Z" />
    <g transform={`translate(5.6 1.3) rotate(${r(-Math.abs(turn) * 24)})`}>
      <path d="M-.25 .1C-1.6 -1.3 -4.3 -.6 -4.5 2.2C-4.7 5.6 -1.7 8.2 -.1 13.4C0 10.6 -.3 4.6 -.25 .1Z" />
      <path opacity=".62" d="M.35 .1C1.9 -1.2 4.4 -.3 4.4 2.4C4.4 5.5 1.5 8.4 .1 13.4C.5 10.2 .4 4.6 .35 .1Z" />
    </g>
  </g>
);

/** The wood itself. It's drawn once for each size of window, and the stretch of the page you're on is darker. */
const Wood = memo(function Wood({ vine: { lay, pieces }, on }: { vine: Vine; on?: string }) {
  return (
    <svg className={css.wood} width={WIDE} height={lay.tall} aria-hidden="true">
      {(Object.keys(lay.parts) as Part[]).map((part) => (
        <g key={part} className={css.part} data-on={part === on}>
          {pieces.slice(...lay.parts[part]).map(({ bark, under, fine, leaves }) => (
            <g key={bark} data-piece>
              <path d={under} opacity=".58" />
              <path d={bark} />
              {fine && <path d={fine} opacity=".8" />}
              {leaves.map((leaf) => (
                <Leaflet key={leaf.x} {...leaf} />
              ))}
            </g>
          ))}
        </g>
      ))}
      {/* The bough it hangs over, open where the vine passes in front, and the turn it takes round it. */}
      <path opacity=".8" d="M74 -8.4C68 -7.9 63 -7.2 57.6 -6.3L58 -2.3C63 -2.9 68 -3.1 74 -3.2ZM51.8 -5.9C44 -5.4 36 -5.6 28.4 -5.1L28.7 -2.2C36 -2.1 44 -2.6 52.1 -2.3ZM22.4 -5C18 -5.5 13 -7.2 8.6 -10.2C11.6 -7.2 14.6 -5.2 17.6 -4.2C15.2 -3 13.4 -1.2 12.2 1.6C14.6 -1 18 -2.6 22.7 -2.6Z" />
      <path d="M24.2 .4C23.6 -2.4 23.5 -5 24.6 -7.1C25.3 -8.3 26.6 -8.2 27.1 -7C25.9 -7.2 25.5 -6.2 25.4 -4.9C25.3 -3.2 25.6 -1.4 26.2 .4ZM53.2 .4C53 -2.4 53.1 -5.6 54.2 -7.9C54.9 -9.1 56.2 -9 56.6 -7.8C55.5 -7.9 55.1 -6.8 54.9 -5.4C54.7 -3.4 54.7 -1.4 55 .4Z" />
    </svg>
  );
});

/* ---------- The map ---------- */

const watchWindow = (tell: () => void) => {
  window.addEventListener('resize', tell);
  return () => window.removeEventListener('resize', tell);
};
const roomNow = () => (matchMedia(ROOM).matches ? window.innerHeight - HEAD - FOOT : 0);

/** A liana down the right edge of a wide window. It's the map of the site, and its knots are the links. */
export function Liana(props: Props) {
  const tall = useSyncExternalStore(watchWindow, roomNow, () => 0);
  return tall ? <Hanging {...props} tall={tall} /> : null;
}

/** Something tied to the vine, and where its name goes: to the left of everything. */
function spotStyle(lay: Lay, s: number) {
  const { x, y, turn } = lay.at(s);
  return { transform: `translate(${r(x)}px, ${r(y)}px)`, '--aside': `${r(x)}px`, '--turn': `${r(turn - Math.PI / 2)}rad` } as CSSProperties;
}

function Hanging({ place, stop, still, height, onStop, tall }: Props & { tall: number }) {
  const nav = useRef<HTMLElement>(null);
  const glow = useId();
  const vine = useMemo(() => draw(tall), [tall]);
  const { lay, knots } = vine;

  // The stops of the page before stay for a moment, to fade away.
  const [seen, setSeen] = useState<{ now: PlaceAt; before?: PlaceAt }>({ now: place });
  if (seen.now.id !== place.id) setSeen({ now: place, before: seen.now });

  const section = sectionOf(place);
  const stopsOf = (at: PlaceAt) => {
    const i = sectionOf(at);
    if (i < 0) return [];
    const { strand } = TIED[walk()[i].path];
    // A page with one stop is its knot.
    if (at.stops.length < 2) return [knots[i]];
    const marks = at.stops.map(({ pose }) => lay.along(strand, pose.y));
    return spread(knots[i], marks, i ? knots[i - 1] + 24 : 15, knots[i + 1] - 24 || lay.long);
  };
  const stops = useMemo(() => stopsOf(place), [place, vine]);

  const live = useRef({ place, stop, stops, height, tied: [] as HTMLElement[] });
  const wake = useRef(() => {});
  useLayoutEffect(() => {
    live.current = { place, stop, stops, height, tied: [...nav.current!.querySelectorAll<HTMLElement>('[data-s]')] };
    wake.current();
  });

  useEffect(() => {
    const strip = nav.current!;
    const rope = createRope(lay);
    const pieces = [...strip.querySelectorAll<SVGGElement>('[data-piece]')];
    const light = strip.querySelector<SVGGElement>('[data-light]')!;
    const tail = light.querySelector('path')!;
    const drawn = new Float64Array(rope.moves.length);
    const at: Spot = { x: 0, y: 0, turn: 0 };
    const over = { x: 0, y: 0 };
    let pointer = { x: -999, y: 0, when: 0 };

    /** Springs. `aside` is how far the light is from its true height, on each strand, so that it ends up on a stop's own knot. */
    const aside = [
      { at: 0, speed: 0 },
      { at: 0, speed: 0 },
    ];
    const across = { at: 0, speed: 0 };
    const chase = (spring: { at: number; speed: number }, goal: number, quick: number, dt: number) => {
      const off = spring.at - goal;
      const next = (spring.speed + quick * off) * dt;
      const fade = Math.exp(-quick * dt);
      spring.speed = (spring.speed - quick * next) * fade;
      spring.at = goal + (off + next) * fade;
      if (Math.abs(spring.at - goal) < 0.01 && Math.abs(spring.speed) < 0.1) [spring.at, spring.speed] = [goal, 0];
      return spring.speed !== 0;
    };

    let [frame, timer, last] = [0, 0, 0];
    let begun = false;
    let side: 0 | 1 = 0;
    let high = NaN;
    let [s, tx, ty, lx, ly] = [0, 0, 0, NaN, NaN];
    let windy = performance.now() + 4000;

    const altitude = () => {
      const { height, place, stop } = live.current;
      const now = height();
      return Number.isFinite(now) ? now : (place.stops[stop] ?? place.stops[0]).pose.y;
    };

    /** Puts everything where it is now. Gives back whether anything is still moving. */
    function paint(dt: number) {
      const { place, stop, stops, tied } = live.current;
      const jump = still || !begun;
      const now = altitude();
      let busy = Math.abs(now - high) > 0.002;
      high = now;
      const garden = place.path.startsWith('/garden');
      const strand = garden || place.id === 'contact' ? 1 : 0;

      // The light hangs at the camera's height. Close to a stop it goes to the stop's own knot, which may have been moved to make room.
      for (const i of [0, 1] as const) {
        const true_ = lay.along(i, high);
        const here = i === strand && stops.length ? (place.stops[stop] ?? place.stops[0]) : undefined;
        const near = here ? 1 - smooth((Math.abs(high - here.pose.y) - 0.8) / 2.6) : 0;
        const goal = here ? ((stops[stop] ?? stops[0]) - true_) * near : 0;
        if (jump) [aside[i].at, aside[i].speed] = [goal, 0];
        else if (chase(aside[i], goal, 13, dt)) busy = true;
      }
      // The strands only meet at the ground. It doesn't go all the way round: near the top it slides over, and for the garden near the
      // ground. Once there it stays on that side, so from the garden it climbs straight up to Contact.
      side = strand && (side || high > 43 || (garden && high < 9)) ? 1 : 0;
      if (jump) [across.at, across.speed] = [side, 0];
      else if (chase(across, side, 6, dt)) busy = true;
      const k = smooth(across.at);
      const main = k > 0.5 ? 1 : 0;
      const before = s;
      s = lay.along(main, high) + aside[main].at;

      if (still) rope.rest();
      else if (dt) {
        const speed = (s - before) / dt;
        if (begun && Math.abs(speed) > 8 && Math.abs(s - before) < 200) rope.tug(s, speed, dt);
        if (performance.now() > windy) {
          rope.blow((Math.random() < 0.3 ? -1 : 1) * (9 + Math.random() * 8));
          windy = performance.now() + 9000 + Math.random() * 9000;
        }
        rope.step(dt);
        if (!rope.calm()) busy = true;
      }

      const m = rope.moves;
      for (let i = 0; i < pieces.length; i++) {
        const j = i * 4;
        if (Math.abs(m[j + 2] - drawn[j + 2]) + Math.abs(m[j + 3] - drawn[j + 3]) < 0.02 && Math.abs(m[j + 1] - drawn[j + 1]) < 0.0001) continue;
        for (let n = 0; n < 4; n++) drawn[j + n] = m[j + n];
        const [c, t] = [m[j].toFixed(5), m[j + 1].toFixed(5)];
        pieces[i].setAttribute('transform', `matrix(${c} ${t} ${-m[j + 1].toFixed(5)} ${c} ${m[j + 2].toFixed(2)} ${m[j + 3].toFixed(2)})`);
      }
      for (const knot of tied) {
        rope.find(Number(knot.dataset.s), at);
        const move = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
        if (knot.style.transform !== move) knot.style.transform = move;
      }

      rope.find(lay.along(0, high) + aside[0].at, at);
      if (k > 0) {
        rope.find(lay.along(1, high) + aside[1].at, over);
        at.x += (over.x - at.x) * k;
        at.y += (over.y - at.y) * k + Math.sin(Math.PI * k) * 4;
      }
      // A drop, with its tail behind it.
      const [wx, wy] = jump || !dt || Number.isNaN(lx) ? [0, 0] : [((lx - at.x) / dt) * 0.016, ((ly - at.y) / dt) * 0.016];
      const ease = jump ? 1 : 1 - Math.exp(-14 * dt);
      tx += (wx - tx) * ease;
      ty += (wy - 3.9 - ty) * ease;
      const long = Math.max(0.01, Math.hypot(tx, ty));
      const reach = Math.min(13, Math.max(long, 2.9)) / long;
      const [ux, uy] = [tx / long, ty / long];
      const R = 2.75;
      const p = (along: number, out: number) => `${(ux * along - uy * out).toFixed(2)} ${(uy * along + ux * out).toFixed(2)}`;
      tail.setAttribute('d', `M${p(long * reach, 0)}Q${p(R * 0.9, R * 0.62)} ${p(R * 0.1, R)}A${R} ${R} 0 1 1 ${p(R * 0.1, -R)}Q${p(R * 0.9, -R * 0.62)} ${p(long * reach, 0)}Z`);
      light.setAttribute('transform', `translate(${at.x.toFixed(2)} ${at.y.toFixed(2)})`);
      if (Math.hypot(wx, wy) > 0.05) busy = true;
      [lx, ly] = [at.x, at.y];
      begun = true;
      return busy;
    }

    const loop = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      if (paint(dt)) frame = requestAnimationFrame(loop);
      else sleep();
    };
    function sleep() {
      cancelAnimationFrame(frame);
      frame = last = 0;
      clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(peek, 160);
    }
    /** While it sleeps it only looks up now and then: has the camera moved, or is there a wind? */
    function peek() {
      if (Math.abs(altitude() - high) > 0.004 || (!still && performance.now() > windy)) rouse();
      else sleep();
    }
    function rouse() {
      if (frame || document.hidden) return;
      clearTimeout(timer);
      frame = requestAnimationFrame(loop);
    }
    const look = () => {
      if (document.hidden) sleep();
      else rouse();
    };

    const onPointer = (e: PointerEvent) => {
      const from = pointer;
      pointer = { x: e.clientX - document.documentElement.clientWidth + WIDE, y: e.clientY - HEAD, when: e.timeStamp };
      if (still || (pointer.x < -40 && from.x < -40)) return;
      // A knot you're about to press holds still.
      rope.hold(e.target instanceof Element && e.target.closest('[data-s]') ? 7 : 1);
      const since = (pointer.when - from.when) / 1000;
      if (since < 0.12 && rope.brush(from.x, from.y, pointer.x, pointer.y, Math.max(0.004, since))) rouse();
    };

    wake.current = rouse;
    paint(0);
    rouse();
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('scroll', rouse, { passive: true, capture: true });
    document.addEventListener('visibilitychange', look);
    return () => {
      wake.current = () => {};
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', rouse, { capture: true });
      document.removeEventListener('visibilitychange', look);
    };
  }, [lay, still]);

  return (
    <nav ref={nav} className={css.strip} style={{ height: tall }} data-ink={place.ink} aria-label="Map">
      <Wood vine={vine} on={section < 0 ? undefined : walk()[section].path.slice(1) || 'home'} />
      <ol>
        {walk().map(({ path, name }, i) => (
          <li key={path}>
            <Go className={css.knot} href={path} style={spotStyle(lay, knots[i])} data-s={knots[i]} aria-current={i !== section ? undefined : place.path === path ? 'page' : 'true'}>
              <svg viewBox="-12 -12 24 24" aria-hidden="true">
                <path d={path === '/experience' ? bent(KNOT, BEND) : KNOT} />
              </svg>
              <span className={css.name}>{name}</span>
            </Go>
            {[seen.now, seen.before].map(
              (at) =>
                at &&
                sectionOf(at) === i &&
                at.stops.length > 1 && (
                  <ol key={at.id} className={css.stops} inert={at !== seen.now}>
                    {stopsOf(at).map((s, n) => (
                      <li key={at.stops[n].id}>
                        <button
                          type="button"
                          className={css.hitch}
                          style={{ ...spotStyle(lay, s), '--nth': n } as CSSProperties}
                          data-s={s}
                          aria-current={at === seen.now && n === stop ? 'true' : undefined}
                          onClick={() => onStop(n)}
                        >
                          <svg viewBox="-12 -12 24 24" aria-hidden="true">
                            <path d={HITCH} />
                          </svg>
                          <span className={css.name}>{nameOf(at, at.stops[n])}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                ),
            )}
          </li>
        ))}
      </ol>
      <svg className={css.light} width={WIDE} height={tall} aria-hidden="true">
        <radialGradient id={glow}>
          <stop offset=".25" stopOpacity=".5" />
          <stop offset=".6" stopOpacity=".14" />
          <stop offset="1" stopOpacity="0" />
        </radialGradient>
        <g data-light>
          <circle r="10" fill={`url(#${glow})`} />
          <path />
          <circle className={css.shine} cx="-.8" cy=".5" r=".85" />
        </g>
      </svg>
    </nav>
  );
}
