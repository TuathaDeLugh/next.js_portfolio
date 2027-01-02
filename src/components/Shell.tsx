'use client';

import { useRouter } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createLoading, type Loading } from '../lib/loading';
import { createMusic } from '../lib/music';
import { createPilot } from '../lib/pilot';
import { choose, chosen, useStill } from '../lib/settings';
import { ForestContext } from './forest';
import { Header } from './Header';
import { Liana } from './Liana';
import { Loader } from './Loader';
import type { Setting } from './Settings';

/** What browsers take for a click, a tap or a key. Scrolling isn't one, and Safari is pickier than the rest, so there are several. */
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'] as const;
const TOUCH = '(pointer: coarse)';
const watchTouch = (listener: () => void) => {
  const query = matchMedia(TOUCH);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};

/** How far the forest has got, as a whole number, so this only draws again when the number changes. */
function Growing({ loading }: { loading: Loading }) {
  const share = useSyncExternalStore(loading.listen, () => Math.round(loading.progress * 100), () => 0);
  const state = useSyncExternalStore(loading.listen, () => loading.outcome, () => 'loading' as const);
  return <Loader share={share / 100} state={state} steps={loading.steps} />;
}

/**
 * Everything that stays while the pages change: the forest, the header, the map, the music and the settings. It's in the one root layout,
 * so following a link never takes any of it away.
 */
export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pilot] = useState(createPilot);
  const [loading] = useState(() => createLoading());
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const music = useRef<ReturnType<typeof createMusic> | null>(null);
  const go = useRef(router);
  go.current = router;

  const now = useSyncExternalStore(pilot.listen, pilot.now, pilot.now);
  const touch = useSyncExternalStore(watchTouch, () => matchMedia(TOUCH).matches, () => false);
  const [still, setStill] = useStill();
  const [heard, setHeard] = useState(false);
  const [wanted, setWanted] = useState(true);
  const [jump, setJump] = useState(true);
  const [notes, setNotes] = useState(false);

  useEffect(() => {
    // What was chosen on an earlier visit is only known here, in the browser.
    setWanted(chosen('music') ?? true);
    setJump(chosen('jump') ?? true);
    setNotes(chosen('notes') ?? false);
  }, []);

  useEffect(() => {
    const player = createMusic(setHeard);
    music.current = player;
    const land = pilot.mount({
      canvas: canvas.current!,
      names: names.current!,
      loading,
      push: (href) => go.current.push(href, { scroll: false }),
      onMood: player.mood,
      onSound: player.play,
    });
    const rehearse = loading.listen(() => {
      if (loading.outcome !== 'loading' && (chosen('music') ?? true)) void player.rehearse();
    });
    return () => {
      rehearse();
      land();
      player.dispose();
      music.current = null;
    };
  }, [pilot, loading]);

  // Browsers only allow sound after a click or a key, so it starts with the first one.
  useEffect(() => {
    if (!wanted) {
      music.current?.set(false);
      return;
    }
    const begin = () => music.current?.set(true);
    begin();
    for (const gesture of GESTURES) window.addEventListener(gesture, begin, true);
    return () => {
      for (const gesture of GESTURES) window.removeEventListener(gesture, begin, true);
    };
  }, [wanted]);

  useEffect(() => pilot.choose({ still, jump, notes }), [pilot, still, jump, notes]);
  useEffect(() => void document.documentElement.toggleAttribute('data-notes', notes), [notes]);
  const onStop = useCallback((index: number) => pilot.toStop(index), [pilot]);

  const settings: Setting[] = [
    {
      id: 'music',
      name: 'Music',
      does: wanted && !heard ? 'Starts with your first click' : 'Changes with where you are',
      on: wanted,
      onSwitch: () => {
        choose('music', !wanted);
        setWanted(!wanted);
      },
    },
    { id: 'motion', name: 'Motion', does: 'The forest moves and the camera flies', on: !still, onSwitch: () => setStill(!still) },
  ];
  if (!touch)
    settings.push({
      id: 'jump',
      name: 'Scroll jump',
      does: 'One push of the wheel, one stop',
      on: jump && !still,
      disabled: still,
      onSwitch: () => {
        choose('jump', !jump);
        setJump(!jump);
      },
    });
  settings.push({
    id: 'notes',
    name: 'Field notes',
    does: 'The forest as an ink drawing',
    on: notes,
    onSwitch: () => {
      choose('notes', !notes);
      setNotes(!notes);
    },
  });

  return (
    <ForestContext value={pilot.forest}>
      {/* First, so that no browser paints the words before it. */}
      <Growing loading={loading} />
      <div className="stage" aria-hidden="true">
        <canvas ref={canvas} tabIndex={-1} />
        <div className="tags" ref={names} />
      </div>
      <Header settings={settings} />
      <main id="main">{children}</main>
      <Liana place={now.place} stop={now.stop} still={still} height={pilot.height} onStop={onStop} />
    </ForestContext>
  );
}
