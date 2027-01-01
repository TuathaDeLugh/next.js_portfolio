import type { Metadata } from 'next';
import { ME } from '../content/live';

/** What search engines and shared links show for a page. `picture` is a file in /previews. */
export function pageMeta({ path, picture, title, description, type = 'website' }: { path: string; picture: string; title: string; description: string; type?: 'website' | 'article' }): Metadata {
  const url = path === '/' ? ME.url : `${ME.url}${path}`;
  const images = [{ url: `${ME.url}/previews/${picture}.jpg`, width: 1200, height: 630, alt: title }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type, url, siteName: ME.name, title, description, images },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}
