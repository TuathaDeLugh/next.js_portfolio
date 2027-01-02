import { Go, Place } from '../../components/forest';
import { NextPlace } from '../../components/NextPlace';
import { Stop } from '../../components/Stop';
import { GARDEN, GITHUB } from '../../content/garden';
import { ME, VERSION } from '../../content/live';
import { pageMeta } from '../../lib/page-meta';
import { commits } from '../../server/garden';
import { latest } from '../../server/site';

export async function generateMetadata() {
  await latest();
  return pageMeta({ path: GARDEN.path, picture: 'garden', title: `The garden of ${ME.name}`, description: GARDEN.description });
}

const DAY = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Kolkata' });
const NUMBER = new Intl.NumberFormat('en-GB');

export default async function Page() {
  await latest();
  const count = await commits();
  const newest = count?.latest[0];
  const tally = [
    { number: count?.own, says: GARDEN.commits.own, grows: GARDEN.commits.fern, ...GITHUB.own },
    { number: count?.labs, says: GARDEN.commits.labs, grows: GARDEN.commits.lips, ...GITHUB.labs },
  ];
  return (
    <Place id="garden" version={VERSION}>
      <Stop place="garden" id="commits" back="/experience">
        <div className="words" data-words>
          <h1 id="commits-title" tabIndex={-1}>
            {GARDEN.commits.title}
          </h1>
          <p className="lede">{GARDEN.commits.says}</p>
          <ul className="tally">
            {tally.map(({ number, says, grows, account, url }) => (
              <li key={account}>
                {number !== undefined && (
                  <b>
                    {NUMBER.format(number)} {number === 1 ? 'commit' : 'commits'}
                  </b>
                )}{' '}
                {says} <a href={url}>{account}</a>. {grows}
              </li>
            ))}
          </ul>
          {newest && (
            <p>
              The newest is from <a href={newest.url}>{newest.repo.split('/')[1]}</a>, <time dateTime={newest.at}>{DAY.format(new Date(newest.at))}</time>.
            </p>
          )}
          <p>
            <Go className="button" href={GARDEN.visitors.path}>
              {GARDEN.visitors.title}
            </Go>
          </p>
          <NextPlace path={GARDEN.path} />
        </div>
      </Stop>
    </Place>
  );
}
