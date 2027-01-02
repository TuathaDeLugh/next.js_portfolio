import { Go, Place } from '../../../components/forest';
import { NextPlace } from '../../../components/NextPlace';
import { Plant } from '../../../components/Plant';
import { Stop } from '../../../components/Stop';
import { FLOWERS, GARDEN } from '../../../content/garden';
import { VERSION } from '../../../content/live';
import { pageMeta } from '../../../lib/page-meta';
import { planted } from '../../../server/garden';
import { latest } from '../../../server/site';

const { path, title, description, says, list, back } = GARDEN.visitors;

export async function generateMetadata() {
  await latest();
  return pageMeta({ path, picture: 'garden-plant', title, description });
}

const DAY = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Kolkata' });

/** Where visitors plant a flower, and what others wrote with theirs. */
export default async function Page() {
  await latest();
  const flowers = await planted();
  return (
    <Place id="garden/plant" version={VERSION}>
      <Stop place="garden/plant" id="flowers" back={GARDEN.path}>
        <div className="words" data-words>
          <p className="links return">
            <Go href={GARDEN.path}>
              <span aria-hidden="true">← </span>
              {back}
            </Go>
          </p>
          <h1 id="flowers-title" tabIndex={-1}>
            {title}
          </h1>
          <p>{says}</p>
          <Plant />
          {flowers.length > 0 && (
            <div className="planted">
              <h2>{list}</h2>
              <ul>
                {flowers.map(({ id, at, kind, name, note }) => (
                  <li key={id}>
                    {note}
                    <small>
                      {name && <>{name}, </>}
                      {FLOWERS[kind].toLowerCase()}, <time dateTime={at.toISOString()}>{DAY.format(at)}</time>
                    </small>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <NextPlace path={path} />
        </div>
      </Stop>
    </Place>
  );
}
