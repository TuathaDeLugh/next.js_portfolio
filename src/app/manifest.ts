import type { MetadataRoute } from 'next';
import { HOME, ME } from '../content/live';
import { latest } from '../server/site';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  await latest();
  return {
    name: ME.name,
    short_name: ME.name,
    description: HOME.description,
    start_url: '/',
    display: 'browser',
    background_color: '#f1e6d0',
    theme_color: '#f1e6d0',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
