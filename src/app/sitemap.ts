import type { MetadataRoute } from 'next';
import { ME, PROJECTS, WAY } from '../content/live';
import { latest } from '../server/site';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await latest();
  return [...WAY.map(({ path }) => path), ...PROJECTS.map(({ id }) => `/work/${id}`)].map((path) => ({ url: path === '/' ? ME.url : `${ME.url}${path}` }));
}
