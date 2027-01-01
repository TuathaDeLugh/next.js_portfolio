import type { MetadataRoute } from 'next';
import { ME } from '../content/me';
import { HOME } from '../content/pages';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: ME.name,
    short_name: ME.name,
    description: HOME.description,
    start_url: '/',
    display: 'browser',
    background_color: '#f1e6d0',
    theme_color: '#f1e6d0',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
