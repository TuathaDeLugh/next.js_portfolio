import { PROJECTS, walk } from '../content/live';
import { Go } from './forest';

/** What comes after an address: the next project after a project, and the next page after a page. The last page leads back to the first. */
function after(path: string) {
  const project = PROJECTS.findIndex(({ id }) => path === `/work/${id}`);
  if (project >= 0 && project < PROJECTS.length - 1) {
    const { id, name, tagline } = PROJECTS[project + 1];
    return { path: `/work/${id}`, name, says: tagline };
  }
  const way = walk();
  // A page inside another one goes on from there.
  const page = way.findIndex((p) => p.path === `/${path.split('/')[1]}`);
  return way[(page + 1) % way.length];
}

/** The way on, at the end of every page. `path` is the page it stands on. */
export function NextPlace({ path, as: Name = 'span' }: { path: string; as?: 'span' | 'h2' }) {
  const next = after(path);
  const label = next.path === '/' ? next.says : `Next: ${next.name}`;
  return (
    <div className="next">
      <Name className="next-name" id={Name === 'h2' ? 'next-title' : undefined}>
        <Go href={next.path} data-next>
          {label}
        </Go>
      </Name>
      {next.path !== '/' && <p>{next.says}</p>}
    </div>
  );
}
