import { Go, Place } from '../../components/forest';
import { Leaf } from '../../components/Leaf';
import { NextPlace } from '../../components/NextPlace';
import { Stop } from '../../components/Stop';
import { WORK } from '../../content/pages';
import { PROJECTS, SMALLER } from '../../content/projects';
import { pageMeta } from '../../lib/page-meta';
import { listed, mainly } from '../../lib/say';

export const metadata = pageMeta({ path: '/work', picture: 'work', title: 'Work by Umang Sailor', description: WORK.description });

export default function Page() {
  return (
    <Place id="work">
      {PROJECTS.map((project, i) => {
        const { id, name, brief, links } = project;
        return (
          <Stop key={id} place="work" id={id} className="leafy" back={i ? undefined : '/about'}>
            <div className="words project" data-words>
              {!i && (
                <div className="opening">
                  <h1 tabIndex={-1}>{WORK.title}</h1>
                  <p>{WORK.intro}</p>
                </div>
              )}
              <h2 id={`${id}-title`}>{name}</h2>
              <p className="lede">{brief}</p>
              <p className="soft">Made with {listed(mainly(project))}.</p>
              <p className="links">
                <Go className="chief" href={`/work/${id}`}>
                  Read the story<span className="unseen"> of {name}</span>
                </Go>
                <a href={links[0].url}>{links[0].name}</a>
                <a href={links.find((link) => link.name === 'Source')!.url}>
                  Source<span className="unseen"> of {name}</span>
                </a>
              </p>
            </div>
            <Leaf project={project} slot={`leaf-${id}`} sizes="(width >= 960px) 45vw, 78vw" eager={!i} />
          </Stop>
        );
      })}

      <Stop place="work" id="smaller">
        <div className="words smaller" data-words>
          <h2 id="smaller-title">{WORK.smaller.title}</h2>
          <p>{WORK.smaller.says}</p>
          <ul>
            {SMALLER.map(({ name, says, madeWith, links }) => (
              <li key={name}>
                <h3>{name}</h3>
                <p>{says}</p>
                <p className="soft">{madeWith}.</p>
                <p className="links">
                  {links.map((link) => (
                    <a key={link.url} href={link.url}>
                      {link.name}
                      <span className="unseen">{link.name === 'Source' ? ` of ${name}` : ` ${name}`}</span>
                    </a>
                  ))}
                </p>
              </li>
            ))}
          </ul>
          <NextPlace path="/work" />
        </div>
      </Stop>
    </Place>
  );
}
