'use client';

import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef } from 'react';
import { grew, type Growth } from '../content/garden';
import { FILES, read, type Site } from '../content/live';
import { Shell } from './Shell';

const MOUSE = '(hover: hover) and (pointer: fine)';

/** Links to other sites open in a new tab where there's a mouse. A phone stays in one tab, where going back is a swipe. */
function useNewTabs() {
  useEffect(() => {
    const look = ({ target }: Event) => {
      const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || !/^https?:$/.test(link.protocol) || (link.origin === location.origin && !link.pathname.startsWith('/files/'))) return;
      const mouse = matchMedia(MOUSE).matches;
      link.target = mouse ? '_blank' : '';
      link.rel = 'noopener';
      link.ariaDescription = mouse ? 'Opens in a new tab' : null;
    };
    // The first two come before the click, so a screen reader and the browser's own menu know it too.
    const events = ['focusin', 'pointerover', 'click'] as const;
    for (const event of events) document.addEventListener(event, look, true);
    return () => {
      for (const event of events) document.removeEventListener(event, look, true);
    };
  }, []);
}

/**
 * Puts saved content in place before anything is drawn, and the forest round every page but the admin's. `saved` is null while the
 * site says what its files say.
 */
export function Frame({ saved, growth, children }: { saved: { site: Site; version: string } | null; growth: Growth; children: ReactNode }) {
  const path = usePathname();
  // In the browser only once: the forest is planted for it, and stays.
  const planted = useRef(false);
  if (typeof window === 'undefined' || !planted.current) {
    read(saved?.site ?? FILES, saved?.version ?? '');
    grew(growth);
  }
  planted.current = true;
  useNewTabs();
  return path === '/admin' || path.startsWith('/admin/') ? children : <Shell>{children}</Shell>;
}
