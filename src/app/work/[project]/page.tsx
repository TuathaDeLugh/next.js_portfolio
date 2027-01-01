import { notFound } from 'next/navigation';
import { Go, Place } from '../../../components/forest';
import { Leaf } from '../../../components/Leaf';
import { NextPlace } from '../../../components/NextPlace';
import { Stop } from '../../../components/Stop';
import { ME, PROJECTS, VERSION } from '../../../content/live';
import { pageMeta } from '../../../lib/page-meta';
import { hasStill } from '../../../content/stills';
import { listed } from '../../../lib/say';
import { latest } from '../../../server/site';

interface Props {
  params: Promise<{ project: string }>;
}

/** The ones there are when the site is built. One that's added later gets its page on the first visit. */
export async function generateStaticParams() {
  await latest();
  return PROJECTS.map(({ id }) => ({ project: id }));
}

async function projectFor({ params }: Props) {
  const { project } = await params;
  await latest();
  return PROJECTS.find(({ id }) => id === project);
}

export async function generateMetadata(props: Props) {
  const project = await projectFor(props);
  if (!project) return {};
  const { id, name, tagline, brief } = project;
  return pageMeta({ path: `/work/${id}`, picture: hasStill(`work-${id}`) ? `work-${id}` : 'work', type: 'article', title: `${name} by ${ME.name}`, description: `${tagline}. ${brief}` });
}

export default async function Page(props: Props) {
  const project = await projectFor(props);
  if (!project) notFound();
  const { id, name, tagline, brief, links, story, madeWith } = project;
  const place = `work/${id}` as const;
  return (
    <Place id={place} version={VERSION}>
      <Stop place={place} id="top" className="leafy close" back={`/work#${id}`}>
        <div className="words project" data-words>
          <h1 id="top-title" tabIndex={-1}>
            {name}
          </h1>
          <p className="lede">{tagline}</p>
          <p>{brief}</p>
          <p className="links">
            {links.slice(0, 1).map(({ name, url }) => (
              <a key={url} className="chief" href={url}>
                {name}
              </a>
            ))}
            <Go href={`/work#${id}`}>All projects</Go>
          </p>
        </div>
        <Leaf project={project} slot="leaf" sizes="(width >= 960px) 54vw, 78vw" eager />
      </Stop>

      <Stop place={place} id="story">
        <div className="words story" data-words>
          <h2 id="story-title" className="unseen">
            The story of {name}
          </h2>
          {story.map(({ title, says, list }) => (
            <div key={title} className="part">
              <h3>{title}</h3>
              {says?.map((line) => (
                <p key={line}>{line}</p>
              ))}
              {list && (
                <dl>
                  {list.map((item) => (
                    <div key={item.name}>
                      <dt>{item.name}</dt>
                      <dd>{item.says}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          ))}
          <div className="part">
            <h3>Made with</h3>
            {madeWith.length > 0 && <p>{listed(madeWith)}.</p>}
            <p className="links">
              {links.map((link) => (
                <a key={link.url} href={link.url}>
                  {link.name}
                </a>
              ))}
            </p>
          </div>
        </div>
      </Stop>

      <Stop place={place} id="next">
        <div className="words" data-words>
          <NextPlace path={`/work/${id}`} as="h2" />
          <p className="links">
            <Go href={`/work#${id}`}>All projects</Go>
          </p>
        </div>
      </Stop>
    </Place>
  );
}
