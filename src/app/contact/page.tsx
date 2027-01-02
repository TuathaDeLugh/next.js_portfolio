import { Flower } from '../../components/drawings';
import { Go, Place } from '../../components/forest';
import { Letter } from '../../components/Letter';
import { NextPlace } from '../../components/NextPlace';
import { Stop } from '../../components/Stop';
import { GARDEN } from '../../content/garden';
import { CONTACT, LINKS, ME, PROJECTS, VERSION } from '../../content/live';
import { pageMeta } from '../../lib/page-meta';
import { latest } from '../../server/site';

export async function generateMetadata() {
  await latest();
  return pageMeta({ path: '/contact', picture: 'contact', title: `Contact ${ME.name}`, description: CONTACT.description });
}

export default async function Page() {
  await latest();
  return (
    <Place id="contact" version={VERSION}>
      <Stop place="contact" id="write" back={GARDEN.path}>
        <div className="words write" data-words>
          <h1 id="write-title" tabIndex={-1}>
            {CONTACT.heading}
          </h1>
          <p className="lede">{CONTACT.says}</p>
          <Letter />
          <ul className="elsewhere">
            {LINKS.map(({ name, url }) => (
              <li key={name}>
                <a href={url}>{name}</a>
              </li>
            ))}
            <li>
              <Go href={GARDEN.visitors.path}>{GARDEN.visitors.title}</Go>
            </li>
          </ul>
          <NextPlace path="/contact" />
        </div>
        <nav className="flowers fades" aria-label="Projects">
          {PROJECTS.map(({ id, name }, i) => (
            <div key={id} className="flower">
              <div data-slot={`flower-${i}`}>
                <Flower />
              </div>
              <Go href={`/work/${id}`}>{name}</Go>
            </div>
          ))}
        </nav>
      </Stop>
    </Place>
  );
}
