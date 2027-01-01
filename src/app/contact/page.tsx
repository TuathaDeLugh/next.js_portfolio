import { Flower } from '../../components/drawings';
import { Go, Place } from '../../components/forest';
import { Letter } from '../../components/Letter';
import { NextPlace } from '../../components/NextPlace';
import { Stop } from '../../components/Stop';
import { LINKS } from '../../content/me';
import { CONTACT } from '../../content/pages';
import { PROJECTS } from '../../content/projects';
import { pageMeta } from '../../lib/page-meta';

export const metadata = pageMeta({ path: '/contact', picture: 'contact', title: 'Contact Umang Sailor', description: CONTACT.description });

export default function Page() {
  return (
    <Place id="contact">
      <Stop place="contact" id="write" back="/experience">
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
