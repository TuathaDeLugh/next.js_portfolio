'use client';

import { useEffect, useRef, useState } from 'react';
import type { Step } from '../lib/loading';
import { playOpening } from '../lib/opening';
import { useStill } from '../lib/settings';

/** After this long nobody is kept waiting. The words come out, and the rest loads behind them. */
const PATIENCE = 15_000;

/**
 * A tree that grows as the forest does, then opens onto it. It's in the page from the first byte, and it's seen once: after that the forest
 * never stops. Anybody can skip it, and the keyboard does so by moving on. The words are under it all along, for whoever can't see it.
 */
export function Loader({ share, state, steps }: { share: number; state: 'loading' | 'ready' | 'failed'; steps: readonly Step[] }) {
  const [still] = useStill();
  const [up, setUp] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const play = useRef<ReturnType<typeof playOpening> | null>(null);
  const calm = useRef(still);
  calm.current = still;

  useEffect(() => {
    if (!up) return;
    const close = () => setUp(false);
    const opening = playOpening(box.current!, calm.current || matchMedia('(prefers-reduced-motion: reduce)').matches, () => box.current && (box.current.dataset.opens = ''), close);
    play.current = opening;
    box.current!.dataset.alive = '';
    const onKey = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === 'Tab') && close();
    window.addEventListener('keydown', onKey);
    const timer = setTimeout(close, PATIENCE);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      opening.dispose();
      play.current = null;
    };
  }, [up]);
  useEffect(() => play.current?.share(share), [share]);
  useEffect(() => {
    if (state !== 'loading') play.current?.leave();
  }, [state]);

  const percent = Math.round(Math.min(1, Math.max(0, share)) * 100);
  const bar = { role: 'progressbar', 'aria-label': 'Growing the forest', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent } as const;
  if (up)
    return (
      <div className="sprouting" ref={box} data-state={state}>
        <div className="sprouting-words">
          <p {...bar}>
            {percent}
            <small>%</small>
          </p>
          <ol aria-hidden="true">
            {steps.map(({ id, label, done, of, began, took }) => (
              <li key={id} data-at={done >= of ? 'done' : began === undefined ? 'next' : 'now'}>
                <i style={{ scale: `${Math.min(1, done / of)} 1` }} />
                {label}
                {took !== undefined && <span>{(took / 1000).toFixed(1)} s</span>}
              </li>
            ))}
          </ol>
          <button type="button" className="link" onClick={() => setUp(false)}>
            Skip to the page
          </button>
        </div>
      </div>
    );
  if (state === 'ready') return null;
  if (state === 'failed')
    return (
      <p className="loader" data-state="failed" role="status">
        The forest can’t run here, so this is a picture of it.
      </p>
    );
  return (
    <div className="loader" data-state="loading" {...bar}>
      Growing the forest, <span>{percent}%</span>
      <i style={{ scale: `${percent / 100} 1` }} />
    </div>
  );
}
