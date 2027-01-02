import { cache } from 'react';
import { FILES, read, type Site } from '../content/live';
import { hasDatabase, versions } from './db';
import { unpack } from './pack';

export interface Saved {
  site: Site;
  version: string;
}

/** What was saved last, or null when nothing was. Fails when the database can't be reached. */
export async function saved(): Promise<Saved | null> {
  if (!hasDatabase()) return null;
  const newest = await (await versions()).findOne({}, { sort: { at: -1 } });
  return newest && { site: unpack(newest.site), version: newest._id };
}

/** Whether pages are being made for visitors. Then one that fails keeps its last good version, which beats an emptier one. */
export const serving = () => process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build';

/**
 * Brings `src/content/live.ts` up to date. Every page asks for it before it says anything.
 *
 * Once the site runs, a failure is passed on. The page that was made before then stays up, which beats going back to the files.
 */
export const latest = cache(async (): Promise<Saved | null> => {
  let found: Saved | null = null;
  try {
    found = await saved();
  } catch (error) {
    if (serving()) throw error;
    console.warn('The database could not be reached, so the site says what its files say:', error instanceof Error ? error.message : error);
  }
  // What an earlier project used to be is for the admin page only. It would reach every visitor's browser from here.
  if (found) found = { ...found, site: { ...found.site, smaller: found.site.smaller.map(({ was: _, ...shown }) => shown) } };
  read(found?.site ?? FILES, found?.version ?? '');
  return found;
});
