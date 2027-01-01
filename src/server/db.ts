import { Binary, type Db, MongoClient } from 'mongodb';
import type { Letter } from '../lib/letter';

/** One saving of the whole site. The newest one is what the site says. */
export interface Version {
  _id: string;
  at: Date;
  /** Which part was changed. */
  what: string;
  site: Record<string, unknown>;
}
/** A picture or a PDF that was uploaded. Named after what's in it, so the same one is never kept twice. */
export interface Upload {
  _id: string;
  at: Date;
  type: string;
  /** Where it is in the bucket. */
  path?: string;
  /** The file itself. Only the ones from before the bucket have it, and it's only used when the bucket fails. */
  bytes?: Binary;
}
export interface Kept extends Letter {
  _id: string;
  at: Date;
  read: boolean;
}

export const hasDatabase = () => Boolean(process.env.MONGO_URI);

// The dev server loads this file again after every change, and the connection shouldn't be made again each time.
const kept = globalThis as { mongo?: Promise<Db> };
function connect() {
  kept.mongo ??= new MongoClient(process.env.MONGO_URI!, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5 }).connect().then(
    (client) => client.db(),
    (error: unknown) => {
      kept.mongo = undefined;
      throw error;
    },
  );
  return kept.mongo;
}

// The old site keeps its collections in the same database. These names are new, and nothing else is ever touched.
export const versions = async () => (await connect()).collection<Version>('forest_versions');
export const uploads = async () => (await connect()).collection<Upload>('forest_uploads');
export const letters = async () => (await connect()).collection<Kept>('forest_letters');
