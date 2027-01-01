import type { MetadataRoute } from 'next';
import { ME } from '../content/me';

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: '/bench/' }, sitemap: `${ME.url}/sitemap.xml` };
}
