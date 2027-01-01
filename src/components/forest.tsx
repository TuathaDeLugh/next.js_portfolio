'use client';

import Link from 'next/link';
import { createContext, use, useEffect, useLayoutEffect, useRef, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { VERSION } from '../content/live';
import { hasStill } from '../content/stills';
import { type PlaceId, placeOf } from '../forest/places';

/** What the pages may ask of the forest. The one in the layout answers, and it stays there for the whole visit. */
export interface Forest {
  /** A page says it's here. Gives back what to do when it leaves. */
  enter(id: PlaceId, page: HTMLElement): () => void;
  /** A link is followed. Gives back true when the forest takes care of it, after the words have left. */
  depart(href: string): boolean;
  /** A link is being pointed at, so its place can be got ready. */
  ready(href: string): void;
  /** A group of skills is pointed at, or null. */
  open(pod: number | null): void;
  /** A message really was sent, from this box. */
  sent(from: DOMRect): void;
}

export const ForestContext = createContext<Forest>({ enter: () => () => {}, depart: () => false, ready: () => {}, open: () => {}, sent: () => {} });
export const useForest = () => use(ForestContext);

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * One page, and the place in the forest it stands in. Every section in it with `data-stop` is somewhere the camera holds still.
 * Inside a section, `data-words` marks the words, so the scene can settle behind them, and `data-slot="name"` marks an empty box
 * that the scene fills.
 *
 * `version` is the content the page was made from. The forest was planted for the one this visit began with, so when the owner has
 * saved something since, the whole page loads again. Once, so that it can never go round in circles.
 */
export function Place({ id, version, children, className }: { id: PlaceId; version: string; children: ReactNode; className?: string }) {
  const page = useRef<HTMLDivElement>(null);
  const { enter } = useForest();
  useBeforePaint(() => enter(id, page.current!), [id, enter]);
  useEffect(() => {
    if (version === VERSION || sessionStorage.getItem('version') === version) return;
    sessionStorage.setItem('version', version);
    location.reload();
  }, [version]);
  // A still picture of this place stands in until the scene runs, and for good when it can't.
  const own = id.replace('/', '-');
  const name = hasStill(own) ? own : 'work';
  const still = { '--wide': `url(/stills/${name}-wide.webp)`, '--tall': `url(/stills/${name}-tall.webp)` } as CSSProperties;
  return (
    <div ref={page} className={`place ${className ?? ''}`} data-place={id.split('/')[0]} data-ink={placeOf(id).ink}>
      <div className="still" style={still} aria-hidden="true" />
      {children}
    </div>
  );
}

/** A link inside the site. It's an ordinary next/link that lets the forest fly first. */
export function Go({ href, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const { depart, ready } = useForest();
  return (
    <Link
      href={href}
      scroll={false}
      onNavigate={(e) => {
        if (depart(href)) e.preventDefault();
      }}
      onPointerEnter={() => ready(href)}
      onFocus={() => ready(href)}
      {...rest}
    />
  );
}
