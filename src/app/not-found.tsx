import { Go, Place } from '../components/forest';
import { Stop } from '../components/Stop';
import { LOST, VERSION, WAY } from '../content/live';
import { latest } from '../server/site';

export async function generateMetadata() {
  await latest();
  return { title: { absolute: LOST.title } };
}

export default async function NotFound() {
  await latest();
  return (
    <Place id="lost" version={VERSION}>
      <Stop place="lost" id="lost">
        <div className="words" data-words>
          <h1 id="lost-title" tabIndex={-1}>
            {LOST.title}
          </h1>
          <p className="lede">{LOST.says}</p>
          <p className="links">
            {WAY.map(({ path, name }) => (
              <Go key={path} href={path}>
                {name}
              </Go>
            ))}
          </p>
        </div>
      </Stop>
    </Place>
  );
}
