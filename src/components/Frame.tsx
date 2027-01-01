'use client';

import { usePathname } from 'next/navigation';
import { type ReactNode, useRef } from 'react';
import { FILES, read, type Site } from '../content/live';
import { Shell } from './Shell';

/**
 * Puts saved content in place before anything is drawn, and the forest round every page but the admin's. `saved` is null while the
 * site says what its files say.
 */
export function Frame({ saved, children }: { saved: { site: Site; version: string } | null; children: ReactNode }) {
  const path = usePathname();
  // In the browser only once: the forest is planted for it, and stays.
  const planted = useRef(false);
  if (typeof window === 'undefined' || !planted.current) read(saved?.site ?? FILES, saved?.version ?? '');
  planted.current = true;
  return path === '/admin' || path.startsWith('/admin/') ? children : <Shell>{children}</Shell>;
}
