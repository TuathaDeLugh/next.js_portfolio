import { Rings } from '../../components/drawings';
import { Place } from '../../components/forest';
import { NextPlace } from '../../components/NextPlace';
import { Stop } from '../../components/Stop';
import { EDUCATION, EXPERIENCE, JOBS, ME, VERSION } from '../../content/live';
import { pageMeta } from '../../lib/page-meta';
import { month, startOf } from '../../lib/say';
import { latest } from '../../server/site';

export async function generateMetadata() {
  await latest();
  return pageMeta({ path: '/experience', picture: 'experience', title: `Experience of ${ME.name}`, description: EXPERIENCE.description });
}

export default async function Page() {
  await latest();
  const start = startOf(JOBS);
  return (
    <Place id="experience" version={VERSION}>
      <Stop place="experience" id="rings" className="ringed" back="/work">
        <div className="words" data-words>
          <h1 id="rings-title" tabIndex={-1}>
            {EXPERIENCE.title}
          </h1>
          <p className="lede">{EXPERIENCE.intro.replace('{year}', String(start))}</p>
        </div>
        <div className="cut" data-slot="rings">
          <Rings from={start} to={new Date().getFullYear()} />
        </div>
      </Stop>

      {JOBS.map(({ id, role, at, city, from, to, says }) => (
        <Stop key={id} place="experience" id={id} className="ringed">
          <div className="words job" data-words>
            <h2 id={`${id}-title`}>{role}</h2>
            <p className="lede">{city ? `${at}, ${city}` : at}</p>
            <p className="when">
              <time dateTime={from}>{month(from)}</time> to {to ? <time dateTime={to}>{month(to)}</time> : 'now'}
            </p>
            <p>{says}</p>
          </div>
        </Stop>
      ))}

      <Stop place="experience" id="education" className="ringed">
        <div className="words education" data-words>
          <h2 id="education-title">{EXPERIENCE.education}</h2>
          <ul>
            {EDUCATION.map(({ name, at, result }) => (
              <li key={name}>
                <h3>{name}</h3>
                <p>{at}</p>
                <p className="soft">{result}</p>
              </li>
            ))}
          </ul>
          <p className="links">
            {ME.cv && (
              <a className="chief" href={ME.cv}>
                {EXPERIENCE.cv}
              </a>
            )}
          </p>
          <NextPlace path="/experience" />
        </div>
      </Stop>
    </Place>
  );
}
