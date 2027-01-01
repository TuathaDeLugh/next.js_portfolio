import type { World } from '../forest/scene';
import { approach, type Box, type Hold, routeAt } from '../forest/journey';
import { type PlaceAt, placeAt, type PlaceId, placeOf } from '../forest/places';
import type { Loading } from './loading';
import { scrollByTicks, spotsFor, type Ticks } from './ticks';
import { entryKey, keepScroll, keptScroll, visit } from './visit';

/** How long the old words get to leave before the page is changed, in milliseconds. */
const LEAVE = 175;
/** How much of a flight has to be done before the new words come in, and before the wheel works again. */
const READABLE = 0.56;

/** What the scene needs to know about the page that stands in front of it. Everything in pixels on the screen. */
export interface PageView {
  id: PlaceId;
  /** 1.5 is halfway between the second stop and the third. */
  route: number;
  /** How far through each stop that's taller than the screen, 0 to 1. */
  through: readonly number[];
  /** The empty boxes, each measured where it is while its own stop holds still. */
  slots: ReadonlyMap<string, Box>;
  /** Where the words are right now: at most two boxes, as left, top, right, bottom. */
  words: readonly (readonly [number, number, number, number])[];
  /** How far the nearest stop is from being in place, -1 to 1. */
  off: number;
}

interface Page {
  id: PlaceId;
  el: HTMLElement;
  /** Its step in the browser's history. */
  key: string;
  stops: HTMLElement[];
  holds: Hold[];
  /** Where the last of the words of each stop ends, from the top of the page. */
  ends: number[];
  slots: { name: string; stop: number; left: number; top: number; width: number; height: number }[];
  words: HTMLElement[][];
  away(): void;
}

interface Choices {
  still: boolean;
  jump: boolean;
  notes: boolean;
}

export interface Now {
  place: PlaceAt;
  stop: number;
}

interface Options {
  canvas: HTMLCanvasElement;
  /** Where the scene may write names beside things. */
  names: HTMLElement;
  loading: Loading;
  /** Changes the page, without touching the scroll. */
  push(href: string): void;
  onMood(mood: { height: number; night: number }): void;
  onSound(what: 'drop' | 'wings' | 'star'): void;
}

/**
 * Joins the pages to the forest behind them. There is one of these for the whole visit: pages come and go through `enter`, links ask it to
 * `depart`, and it alone starts the scene, reads the scroll and decides when the camera flies. It knows nothing of React.
 */
export function createPilot() {
  let options: Options | null = null;
  let world: World | null = null;
  let ticks: Ticks | null = null;
  let page: Page | null = null;
  let choices: Choices = { still: false, jump: true, notes: false };
  let now: Now = { place: placeOf('home'), stop: 0 };
  const listeners = new Set<() => void>();

  /** Set while old words are on their way out and the address hasn't changed yet. */
  let leaving: { href: string; id: PlaceId; timer: ReturnType<typeof setTimeout> } | null = null;
  /** How the next page should be met: at its start, at its end, or where it was left. */
  let arrive: 'start' | 'end' | 'back' = 'start';
  let first = true;
  let release: ReturnType<typeof setTimeout> | undefined;

  const root = () => document.documentElement;
  const running = () => world !== null && root().dataset.forest === 'on';

  function tell(place: PlaceAt, stop: number) {
    if (now.place === place && now.stop === stop) return;
    now = { place, stop };
    listeners.forEach((listen) => listen());
  }

  // ---- the page in front ----

  function measure() {
    if (!page) return;
    const screen = window.innerHeight;
    const y = window.scrollY;
    page.holds = page.stops.map((el) => {
      const from = Math.max(0, el.getBoundingClientRect().top + y);
      return { from, to: Math.max(from, from + el.offsetHeight - screen) };
    });
    // The very end of the page can't be scrolled past, whatever the sums say.
    const end = Math.max(0, root().scrollHeight - screen);
    page.holds.forEach((h) => {
      h.from = Math.min(h.from, end);
      h.to = Math.min(h.to, end);
    });
    page.ends = page.words.map((list, i) => Math.max(page!.holds[i].from, ...list.map((el) => el.getBoundingClientRect().bottom + y)));
    page.slots = [...page.el.querySelectorAll<HTMLElement>('[data-slot]')].map((el) => {
      const box = el.getBoundingClientRect();
      const stop = page!.stops.findIndex((s) => s.contains(el));
      return { name: el.dataset.slot!, stop, left: box.left, top: box.top + y, width: box.width, height: box.height };
    });
    moved();
  }

  /** Runs on every scroll, so it only reads what it has to. */
  function moved() {
    if (!page) return;
    const y = window.scrollY;
    const screen = window.innerHeight;
    page.stops.forEach((el, i) => {
      const far = approach(y, page!.holds[i], screen);
      el.style.setProperty('--coming', Math.max(0, far).toFixed(3));
      el.style.setProperty('--going', Math.max(0, -far).toFixed(3));
    });
    tell(placeOf(page.id), Math.round(routeAt(y, page.holds)));
  }

  let keeping: ReturnType<typeof setTimeout> | undefined;
  const keep = () => {
    clearTimeout(keeping);
    keeping = undefined;
    if (page) keepScroll(page.key, window.scrollY);
  };
  function onScroll() {
    moved();
    keeping ??= setTimeout(keep, 250);
  }

  function view(): PageView | null {
    if (!page) return null;
    const y = window.scrollY;
    const { holds, slots } = page;
    const route = routeAt(y, holds);
    const near = Math.round(route);
    const parked = holds.map((h) => Math.min(h.to, Math.max(h.from, y)));
    return {
      id: page.id,
      route,
      through: holds.map((h, i) => (h.to - h.from < 2 ? 0 : (parked[i] - h.from) / (h.to - h.from))),
      slots: new Map(slots.map((s) => [s.name, { x: s.left + s.width / 2, y: s.top + s.height / 2 - parked[Math.max(0, s.stop)], width: s.width, height: s.height }])),
      words: page.words[near].slice(0, 2).map((el) => {
        const r = el.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom] as const;
      }),
      off: approach(y, holds[near], window.innerHeight),
    };
  }

  // ---- changing places ----

  /** The stop an address points at, as in /work#relayflow. */
  const stopOf = (place: PlaceAt, hash: string) => Math.max(0, place.stops.findIndex((s) => s.id === decodeURIComponent(hash.replace('#', ''))));

  function land() {
    clearTimeout(release);
    delete root().dataset.flight;
  }

  /** The camera leaves at once. The words follow it out, and only then does the address change. */
  function depart(href: string, how: 'start' | 'end' = 'start'): boolean {
    const url = new URL(href, location.href);
    if (url.origin !== location.origin) return false;
    const place = placeAt(url.pathname);
    if (page?.id === place.id && place.id !== 'lost') {
      if (leaving) {
        // They changed their mind before the page changed, so the camera simply comes back.
        clearTimeout(leaving.timer);
        leaving = null;
        world?.fly(place.id, now.stop);
        land();
        return true;
      }
      const y = page.holds[stopOf(place, url.hash)]?.from ?? 0;
      if (!ticks || choices.still) window.scrollTo({ top: y, behavior: 'instant' });
      else ticks.to(y);
      if (url.hash !== location.hash) history.replaceState(history.state, '', url.pathname + url.hash);
      return true;
    }
    arrive = how;
    if (!running() || choices.still) return false;
    ticks?.stop();
    keep();
    clearTimeout(leaving?.timer);
    clearTimeout(release);
    root().dataset.flight = 'out';
    world!.fly(place.id, how === 'end' ? place.stops.length - 1 : stopOf(place, url.hash));
    options?.onSound('wings');
    const timer = setTimeout(() => {
      leaving = null;
      options?.push(href);
    }, LEAVE);
    leaving = { href, id: place.id, timer };
    return true;
  }

  /** A page has been put in front of the forest. Runs before anything is painted. */
  function enter(id: PlaceId, el: HTMLElement) {
    const stops = [...el.querySelectorAll<HTMLElement>('[data-stop]')];
    const place = placeOf(id);
    const observer = new ResizeObserver(measure);
    const mine: Page = {
      id,
      el,
      key: entryKey(),
      stops,
      holds: stops.map(() => ({ from: 0, to: 0 })),
      ends: [],
      slots: [],
      words: stops.map((s) => [...s.querySelectorAll<HTMLElement>('[data-words]')]),
      away: () => observer.disconnect(),
    };
    page = mine;
    visit(id);
    // Another link may have been followed while this page was still on its way. Then it's only passing through.
    measure();

    const kept = keptScroll(mine.key);
    const again = first && (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type !== 'navigate';
    const y =
      (arrive === 'back' || again) && kept !== null ? kept : arrive === 'end' ? mine.holds.at(-1)!.to : location.hash ? (mine.holds[place.stops.findIndex((s) => s.id === decodeURIComponent(location.hash.slice(1)))]?.from ?? null) : 0;
    if (y !== null && (!first || y > 0)) window.scrollTo({ top: y, behavior: 'instant' });
    moved();
    observer.observe(el);

    if (!leaving) {
      if (running() && world!.to !== id) world!.fly(id, now.stop);
      if (running() && world!.flying) {
        root().dataset.flight = 'in';
        clearTimeout(release);
        // Should the browser stop drawing for a while, the words still turn up.
        release = setTimeout(land, 2600);
      } else land();
    }
    // Whoever can't see the page change hears it: the heading is read out, and the keyboard carries on from there.
    if (!first) el.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    first = false;
    arrive = 'start';

    return () => {
      mine.away();
      if (page === mine) page = null;
    };
  }

  // ---- what the visitor does ----

  const onPop = () => {
    clearTimeout(leaving?.timer);
    leaving = null;
    ticks?.stop();
    keep();
    arrive = 'back';
  };
  const WORKS = 'a, button, input, textarea, select, label, summary, [role="switch"], [popover]';
  const onMove = (e: PointerEvent) => e.pointerType === 'mouse' && world?.point(e.clientX, e.clientY);
  const onDown = (e: PointerEvent) => {
    if (e.button === 0 && !(e.target instanceof Element && e.target.closest(WORKS))) world?.tap(e.clientX, e.clientY);
  };
  const onLeave = () => world?.point(null);

  function beyond(way: 1 | -1) {
    if (!page) return;
    if (way > 0) {
      page.el.querySelector<HTMLElement>('a[data-next], [data-next] a')?.click();
      return;
    }
    const back = page.stops[0]?.dataset.back;
    if (back && depart(back, back.includes('#') ? 'start' : 'end')) return;
  }

  function mount(given: Options) {
    options = given;
    const { canvas, names, loading } = given;
    let cancelled = false;
    history.scrollRestoration = 'manual';
    ticks = scrollByTicks({
      spots: () => (page ? spotsFor(page.holds.map((h, i) => ({ ...h, wordsEnd: page!.ends[i] })), window.innerHeight) : []),
      // Without the scene, or with Motion or Scroll jump off, the page scrolls like any other.
      on: () => running() && !choices.still && choices.jump,
      busy: () => leaving !== null || (world?.flying ?? false) && world!.progress < READABLE,
      beyond,
    });

    async function boot() {
      loading.begin('engine');
      const { createWorld } = await import('../forest/scene');
      if (cancelled) return;
      loading.report('engine', 1);
      loading.begin('build');
      // Let the loader draw that before the busy part.
      await new Promise((done) => setTimeout(done, 16));
      if (cancelled) return;
      const made = await createWorld({
        canvas,
        names,
        start: page?.id ?? 'lost',
        view,
        still: choices.still,
        onMood: given.onMood,
        onSound: given.onSound,
        onProgress: (k) => k >= READABLE && root().dataset.flight === 'in' && land(),
        onLost: () => void (root().dataset.forest = 'off'),
        onFound: () => void (root().dataset.forest = 'on'),
      });
      if (cancelled) {
        made.dispose();
        return;
      }
      world = made;
      // For the browser checks: where the camera is and how fast it draws.
      (window as { __forest?: unknown }).__forest = made.report;
      if (process.env.NODE_ENV === 'development') (window as { __world?: unknown }).__world = made;
      loading.report('build', 1);
      await made.warm(loading.report);
      if (cancelled) return;
      // The visitor may have gone somewhere else while it was loading. It starts where they are now.
      if (page) made.put(page.id);
      made.setStill(choices.still);
      made.setNotes(choices.notes);
      made.start();
      root().dataset.forest = 'on';
      loading.finish('ready');
      measure();
    }
    // Without WebGL the page keeps its own pictures, and everything still works.
    boot().catch((error: unknown) => {
      if (cancelled) return;
      console.warn('The forest could not start, so the page is showing its pictures instead.', error);
      world?.dispose();
      world = null;
      root().dataset.forest = 'off';
      loading.finish('failed');
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure);
    window.addEventListener('popstate', onPop);
    window.addEventListener('pagehide', keep);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', onDown);
    root().addEventListener('pointerleave', onLeave);
    return () => {
      cancelled = true;
      clearTimeout(leaving?.timer);
      clearTimeout(keeping);
      clearTimeout(release);
      keeping = undefined;
      leaving = null;
      ticks?.dispose();
      ticks = null;
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measure);
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('pagehide', keep);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      root().removeEventListener('pointerleave', onLeave);
      world?.dispose();
      world = null;
      options = null;
      delete root().dataset.forest;
      delete root().dataset.flight;
    };
  }

  return {
    mount,
    /** What the pages are given. It never changes, so handing it to them never draws anything again. */
    forest: {
      enter,
      depart: (href: string) => depart(href),
      ready(href: string) {
        if (typeof window !== 'undefined') world?.ready(placeAt(new URL(href, location.href).pathname).id);
      },
      open: (pod: number | null) => world?.pod(pod),
      sent(from: DOMRect) {
        world?.star(from.left + from.width / 2, from.top + from.height / 2);
      },
    },
    choose(next: Choices) {
      const before = choices;
      choices = next;
      if (before.still !== next.still) {
        world?.setStill(next.still);
        if (next.still) {
          ticks?.stop();
          land();
        }
      }
      if (before.notes !== next.notes) world?.setNotes(next.notes);
    },
    /** To a stop on this page, for the knots on the map. */
    toStop(index: number) {
      const y = page?.holds[index]?.from;
      if (y === undefined) return;
      if (choices.still || !ticks) window.scrollTo({ top: y, behavior: 'instant' });
      else ticks.to(y);
    },
    /** The height of the camera, in metres. Without a scene, the height the page says it's at. */
    height: () => world?.height ?? now.place.stops[now.stop]?.pose.y ?? now.place.height[0],
    now: () => now,
    listen(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
export type Pilot = ReturnType<typeof createPilot>;
