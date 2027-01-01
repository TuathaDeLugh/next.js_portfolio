import { Go, Place } from '../components/forest';
import { Stop } from '../components/Stop';
import { HOME, ME, PROJECTS, VERSION, WAY } from '../content/live';
import { pageMeta } from '../lib/page-meta';
import { latest } from '../server/site';

export async function generateMetadata() {
  await latest();
  return pageMeta({ path: '/', picture: 'home', title: HOME.title, description: HOME.description });
}

const person = () => ({
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: ME.name,
  url: ME.url,
  jobTitle: ME.job,
  email: `mailto:${ME.email}`,
  homeLocation: { '@type': 'Place', name: ME.city },
  sameAs: [ME.github, ME.linkedin, ...ME.more.map(({ url }) => url)].filter(Boolean),
});

export default async function Page() {
  await latest();
  const [first, ...rest] = ME.name.split(' ');
  const [next, ...others] = WAY.slice(1, -1);
  return (
    <Place id="home" version={VERSION}>
      <Stop place="home" id="hello">
        <div className="words hello" data-words>
          <h1 id="hello-title" tabIndex={-1}>
            <span>{first}</span> <span>{rest.join(' ')}</span>
          </h1>
          <p className="lede">{HOME.does}</p>
          <p>{HOME.intro}</p>
          <p className="links">
            <Go className="button" href="/contact">
              Write to me
            </Go>
            <Go href="/work">See my work</Go>
          </p>
        </div>
      </Stop>

      <Stop place="home" id="selected">
        <div className="words selected" data-words>
          <div className="aside">
            <h2 id="selected-title">{HOME.selected.title}</h2>
            <p>{HOME.selected.says}</p>
          </div>
          <ul>
            {PROJECTS.filter((p) => p.selected).map(({ id, name, tagline }) => (
              <li key={id}>
                <h3>
                  <Go href={`/work/${id}`}>{name}</Go>
                </h3>
                <p>{tagline}</p>
              </li>
            ))}
          </ul>
        </div>
      </Stop>

      <Stop place="home" id="onward">
        <div className="words onward" data-words>
          <h2 id="onward-title">{HOME.onward.title}</h2>
          <ul>
            {[next, ...others].map(({ path, name, says }) => (
              <li key={path}>
                <Go href={path} data-next={path === next.path ? true : undefined}>
                  {name}
                </Go>
                <p>{says}</p>
              </li>
            ))}
          </ul>
          <p>
            <Go className="button" href="/contact">
              Write to me
            </Go>
          </p>
        </div>
      </Stop>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(person()).replace(/</g, '\\u003c') }} />
    </Place>
  );
}
