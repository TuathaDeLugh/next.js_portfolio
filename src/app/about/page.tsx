import Image from 'next/image';
import { Place } from '../../components/forest';
import { NextPlace } from '../../components/NextPlace';
import { Skills } from '../../components/Skills';
import { Stop } from '../../components/Stop';
import { ABOUT, ME, VERSION } from '../../content/live';
import { pageMeta } from '../../lib/page-meta';
import { latest } from '../../server/site';

export async function generateMetadata() {
  await latest();
  return pageMeta({ path: '/about', picture: 'about', title: `About ${ME.name}`, description: ABOUT.description });
}

export default async function Page() {
  await latest();
  const { who, does, skills, how } = ABOUT;
  return (
    <Place id="about" version={VERSION}>
      <Stop place="about" id="who" back="/">
        <div className="words who" data-words>
          <h1 id="who-title" tabIndex={-1}>
            {who.title}
          </h1>
          <div className="portrait">
            <Image src={who.picture} alt={who.photo} sizes="(width >= 960px) 13rem, 8rem" loading="eager" />
            <div>
              {who.says.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </div>
        </div>
      </Stop>

      <Stop place="about" id="does">
        <div className="words does" data-words>
          <h2 id="does-title">{does.title}</h2>
          <dl>
            {does.list.map(({ name, says }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{says}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Stop>

      <Stop place="about" id="skills" className="hung">
        <div className="title" data-words>
          <h2 id="skills-title">{skills.title}</h2>
        </div>
        <Skills />
      </Stop>

      <Stop place="about" id="how">
        <div className="words how" data-words>
          <h2 id="how-title">{how.title}</h2>
          <ul>
            {how.list.map(({ name, says }) => (
              <li key={name}>
                <strong>{name}.</strong> {says}
              </li>
            ))}
          </ul>
          <NextPlace path="/about" />
        </div>
      </Stop>
    </Place>
  );
}
