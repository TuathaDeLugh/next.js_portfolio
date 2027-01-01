'use client';

import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { ME } from '../content/me';
import { WAY } from '../content/pages';
import { Go } from './forest';
import { type Setting, Settings } from './Settings';

/** My name, the pages and the settings. On a small screen the pages fold into a menu that the browser opens by itself, so it works without scripts. */
export function Header({ settings }: { settings: Setting[] }) {
  const path = usePathname();
  const pages = useRef<HTMLElement>(null);
  const current = (to: string) => (path === to ? 'page' : to !== '/' && path.startsWith(`${to}/`) ? 'true' : undefined);
  return (
    <>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="header">
        <Go className="me" href="/">
          {ME.name}
        </Go>
        <button type="button" className="opens opens-pages" popoverTarget="pages">
          Menu
        </button>
        <nav id="pages" className="sheet" popover="auto" aria-label="Pages" ref={pages} onClick={() => pages.current?.hidePopover()}>
          {WAY.map(({ path: to, name }) => (
            <Go key={to} href={to} aria-current={current(to)}>
              {name}
            </Go>
          ))}
        </nav>
        <Settings settings={settings} />
      </header>
    </>
  );
}
