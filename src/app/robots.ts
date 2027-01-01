import type { MetadataRoute } from 'next';
import { ME } from '../content/live';
import { latest } from '../server/site';

export default async function robots(): Promise<MetadataRoute.Robots> {
  await latest();
  return { rules: { userAgent: '*', allow: '/', disallow: '/bench/' }, sitemap: `${ME.url}/sitemap.xml` };
}
