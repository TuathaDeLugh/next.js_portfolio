import type { Metadata } from 'next';
import { Go, Place } from '../components/forest';
import { Stop } from '../components/Stop';
import { LOST, WAY } from '../content/pages';

export const metadata: Metadata = { title: { absolute: LOST.title } };

export default function NotFound() {
  return (
    <Place id="lost">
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
