import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/literata/opsz.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Frame } from '../components/Frame';
import { HOME, ME } from '../content/live';
import { grown } from '../server/garden';
import { latest } from '../server/site';

/** Saving on the admin page makes every page again. This is for when that didn't get through, for example after a restored backup. */
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  await latest();
  return { metadataBase: new URL(process.env.SITE_URL || ME.url), title: HOME.title, description: HOME.description };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#e6e2c8', viewportFit: 'cover' };

/** Pages come and go inside this one layout, and the forest behind them stays. Only the admin page does without the forest. */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const saved = await latest();
  const growth = await grown();
  return (
    <html lang="en">
      <body>
        <Frame saved={saved} growth={growth}>{children}</Frame>
      </body>
    </html>
  );
}
