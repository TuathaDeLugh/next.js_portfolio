/** A stretch of the page that shows one thing. Scrolling about inside it changes nothing. */
export interface Spot {
  from: number;
  to: number;
}

/** Where one push goes from here, or null if there's nothing further that way. */
export function spotAfter(spots: readonly Spot[], y: number, way: 1 | -1): number | null {
  if (way > 0) return spots.find((s) => s.from > y + 2)?.from ?? null;
  return spots.findLast((s) => s.to < y - 2 && !(s.from <= y && y <= s.to))?.to ?? null;
}

/** Where to set off from. Crossing the rest of a spot shows nothing new, so the trip starts at its edge and none of it is spent waiting. */
export function edgeOf(spots: readonly Spot[], y: number, way: 1 | -1): number {
  const spot = spots.find((s) => s.from <= y + 2 && y - 2 <= s.to);
  return !spot ? y : way > 0 ? spot.to : spot.from;
}

/** Everywhere a push can take you: every stop, and further down any stop whose words are taller than the screen. */
export function spotsFor(stops: readonly { from: number; to: number; wordsEnd: number }[], screen: number): Spot[] {
  return stops.flatMap(({ from, to, wordsEnd }, i) => {
    // The last stop goes on to the end of the page. Any other is done once its last line is in view.
    const last = i === stops.length - 1 ? to : Math.min(to, wordsEnd + screen * 0.07 - screen);
    const found = [{ from, to: from }];
    while (last - found[found.length - 1].to > 24) {
      const next = Math.min(last, found[found.length - 1].to + screen * 0.72);
      found.push({ from: next, to: next });
    }
    return found;
  });
}

/** How long the page has to have been at rest, and the wheel quiet, before a push counts as leaving it. In milliseconds. */
const SETTLED = 450;
const QUIET = 260;

/**
 * Tells one push from the next. A wheel clicks, but a trackpad sends a long tail of ever smaller nudges after your fingers have left it, and
 * those shouldn't count again. `alone` is stricter: nothing at all came before it for a while. Only such a push may leave the page.
 */
export function createPushes() {
  let last = -1e9;
  let before = 0;
  return (delta: number, time: number) => {
    const gap = time - last;
    const size = Math.abs(delta);
    const fresh = gap > 160 || Math.sign(delta) !== Math.sign(before) || size > Math.abs(before) * 1.6 + 4;
    last = time;
    before = delta;
    return { fresh, click: size >= 90, alone: gap > QUIET && size > 3 };
  };
}

/** Soft at both ends. The camera eases along its own path as well, so anything steeper feels like a brake. */
const ease = (k: number) => 0.5 - Math.cos(Math.PI * k) / 2;
const TYPING = 'input, textarea, select, button, a, summary, [contenteditable], [role="radio"], [role="switch"]';

/** Whether something under the pointer has scrolling of its own left to do, like a long message in the form. */
function scrollsItself(from: EventTarget | null, delta: number) {
  for (let el = from instanceof Element ? from : null; el && el !== document.body; el = el.parentElement) {
    const room = el.scrollHeight - el.clientHeight;
    if (room < 2 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
    if (delta > 0 ? el.scrollTop < room - 1 : el.scrollTop > 1) return true;
  }
  return false;
}

interface Options {
  spots(): Spot[];
  /** Whether a push goes a whole section. */
  on(): boolean;
  /** While this is true the wheel does nothing, because the camera is between two pages. */
  busy(): boolean;
  /** A push past the last stop, or back before the first. */
  beyond(way: 1 | -1): void;
}

/** One push of the wheel, one stop. Fingers, the scrollbar and the arrow keys work as they always do. */
export function scrollByTicks({ spots, on, busy, beyond }: Options) {
  const push = createPushes();
  let frame = 0;
  let began = 0;
  let long = 0;
  let target = 0;
  let rested = performance.now();

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  function glide(from: number, to: number, seconds: number) {
    cancelAnimationFrame(frame);
    target = to;
    long = seconds * 1000;
    began = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - began) / long));
      window.scrollTo({ top: from + (to - from) * ease(k), behavior: 'instant' });
      frame = k < 1 ? requestAnimationFrame(step) : 0;
      rested = now;
    };
    frame = requestAnimationFrame(step);
  }
  const secondsFor = (far: number) => Math.min(2, 0.95 + (Math.abs(far) / window.innerHeight) * 0.36);

  function go(way: 1 | -1, alone: boolean) {
    // Another push on the way there counts from where it was going.
    const here = frame ? target : window.scrollY;
    const all = spots();
    const next = spotAfter(all, here, way);
    if (next === null) {
      if (alone && !frame && performance.now() - rested > SETTLED) beyond(way);
      return;
    }
    const from = frame ? window.scrollY : edgeOf(all, here, way);
    glide(from, next, secondsFor(next - from));
  }

  const onWheel = (e: WheelEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || !on() || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
    const delta = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? window.innerHeight : 1);
    if (scrollsItself(e.target, delta)) return;
    e.preventDefault();
    // Every nudge is looked at, even one that's ignored, or the tail of a swipe would look like something new.
    const { fresh, click, alone } = push(delta, e.timeStamp);
    if (busy()) return;
    // On the way somewhere, only a new push counts, and not before it's well under way.
    if (frame ? fresh && performance.now() - began > long * 0.5 : fresh || click) go(delta > 0 ? 1 : -1, alone);
  };
  const onKey = (e: KeyboardEvent) => {
    const page = e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey) ? 1 : e.key === 'PageUp' || (e.key === ' ' && e.shiftKey) ? -1 : 0;
    if (page && on() && !e.defaultPrevented && !e.ctrlKey && !e.altKey && !e.metaKey && !(e.target instanceof Element && e.target.closest(TYPING))) {
      e.preventDefault();
      // Keys never leave the page. The link at its end does.
      if (!busy()) go(page, false);
    } else if (!page) stop();
  };
  const onScroll = () => {
    if (!frame) rested = performance.now();
  };

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);
  window.addEventListener('pointerdown', stop);
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  return {
    /** Travels to a place on this page, for the knots of the map. */
    to: (y: number) => glide(window.scrollY, y, secondsFor(y - window.scrollY)),
    stop,
    dispose() {
      stop();
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('scroll', onScroll);
    },
  };
}
export type Ticks = ReturnType<typeof scrollByTicks>;
