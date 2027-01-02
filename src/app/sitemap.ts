import type { MetadataRoute } from 'next';
import { GARDEN } from '../content/garden';
import { ME, PROJECTS, walk } from '../content/live';
import { latest } from '../server/site';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await latest();
  return [...walk().map(({ path }) => path), GARDEN.visitors.path, ...PROJECTS.map(({ id }) => `/work/${id}`)].map((path) => ({ url: path === '/' ? ME.url : `${ME.url}${path}` }));
}
