import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/literata/opsz.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Shell } from '../components/Shell';
import { ME } from '../content/me';
import { HOME } from '../content/pages';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || ME.url),
  title: HOME.title,
  description: HOME.description,
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#e6e2c8', viewportFit: 'cover' };

/** The only layout there is. Pages come and go inside it, and the forest behind them stays. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
