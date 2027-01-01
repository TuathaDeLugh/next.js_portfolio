import type { MetadataRoute } from 'next';
import { ME } from '../content/me';
import { WAY } from '../content/pages';
import { PROJECTS } from '../content/projects';

export default function sitemap(): MetadataRoute.Sitemap {
  return [...WAY.map(({ path }) => path), ...PROJECTS.map(({ id }) => `/work/${id}`)].map((path) => ({ url: path === '/' ? ME.url : `${ME.url}${path}` }));
}
