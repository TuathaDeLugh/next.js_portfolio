'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { FILES, type Site } from '../content/live';
import { drop, get, idOf, put } from '../server/bucket';
import { flowers, hasDatabase, letters, uploads, versions } from '../server/db';
import { isOwner, signIn, signOut } from '../server/owner';
import { pack, unpack } from '../server/pack';
import { saved } from '../server/site';
import { checkPart, PARTS, type Wrong } from './fields';

// Anyone can call these, signed in or not. So each one asks who it is first.

const KEPT = 40;
const DAY = 86_400_000;
const LOST = 'You’re signed out. Open this page in another tab, sign in there, and try again here.';
const NO_DATABASE = 'There’s no database yet. Put its address in MONGO_URI.';
const DOWN = 'The database didn’t answer. Nothing was saved. Try again in a minute.';
const NO_BUCKET = 'The bucket didn’t take that file. Try again in a minute.';
/** The reason goes in the server's log, and words for a person come back. */
const failed = (what: string, error: unknown, problem = DOWN) => {
  console.error(`${what}:`, error instanceof Error ? error.message : error);
  return { problem };
};

export async function enter(_: string, form: FormData) {
  const password = form.get('password');
  const answer = await signIn(typeof password === 'string' ? password : '');
  if (answer === 'in') redirect('/admin');
  return answer === 'busy' ? 'Too many tries. Wait a quarter of an hour.' : 'That isn’t the password.';
}

export async function leave() {
  await signOut();
  redirect('/admin');
}

/** Keeps a new version of the whole site, lets go of the oldest ones, and has every page made again. */
async function keep(site: Site, what: string) {
  const all = await versions();
  await all.insertOne({ _id: randomUUID(), at: new Date(), what, site: pack(site) });
  revalidatePath('/', 'layout');
  for (const path of ['/sitemap.xml', '/robots.txt', '/manifest.webmanifest']) revalidatePath(path);
  // Tidying up. The save is done already, so nothing here may undo it.
  try {
    const old = await all.find({}, { projection: { _id: 1 }, sort: { at: -1 }, skip: KEPT }).toArray();
    if (old.length) await all.deleteMany({ _id: { $in: old.map(({ _id }) => _id) } });
    const used = JSON.stringify(await all.find({}, { projection: { site: 1 } }).toArray()).match(/(?<=\/files\/)[0-9a-f]{32}/g) ?? [];
    // A day, because an upload comes before the save that uses it.
    const files = await uploads();
    const unused = await files.find({ _id: { $nin: used }, at: { $lt: new Date(Date.now() - DAY) } }, { projection: { path: 1 } }).toArray();
    // The bucket first. If it doesn't answer, they're still listed here for the next time.
    await drop(unused.flatMap(({ path }) => path ?? []));
    if (unused.length) await files.deleteMany({ _id: { $in: unused.map(({ _id }) => _id) } });
  } catch (error) {
    failed('Old versions could not be tidied away', error);
  }
}

export async function save(id: string, given: Record<string, unknown>): Promise<{ changed?: Partial<Site>; wrong?: Wrong; problem?: string }> {
  if (!(await isOwner())) return { problem: LOST };
  if (!hasDatabase()) return { problem: NO_DATABASE };
  const part = PARTS.find((one) => one.id === id);
  if (!part || typeof given !== 'object' || given === null) return { problem: 'There’s no such part.' };
  const { changed, wrong } = checkPart(part, given);
  if (Object.keys(wrong).length) return { wrong };
  try {
    await keep({ ...((await saved())?.site ?? FILES), ...changed }, part.name);
    return { changed };
  } catch (error) {
    return failed('The site could not be saved', error);
  }
}

export async function restore(form: FormData) {
  if (!(await isOwner())) redirect('/admin');
  const id = String(form.get('id'));
  if (id === 'files') await keep(FILES, 'Back to what the code says');
  else {
    const old = await (await versions()).findOne({ _id: id });
    if (!old) redirect('/admin/history');
    await keep(unpack(old.site), `Back to ${old.at.toISOString().slice(0, 16).replace('T', ' ')} UTC`);
  }
  redirect('/admin/history?done');
}

/** What a file really is, from how it begins. Its name and what the browser says about it prove nothing. */
function typeOf(bytes: Buffer) {
  const begins = (text: string, at = 0) => bytes.subarray(at, at + text.length).toString('latin1') === text;
  if (begins('RIFF') && begins('WEBP', 8)) return 'image/webp';
  if (begins('\xff\xd8\xff')) return 'image/jpeg';
  if (begins('\x89PNG')) return 'image/png';
  if (begins('%PDF-')) return 'application/pdf';
  return null;
}

export async function upload(form: FormData): Promise<{ url?: string; problem?: string }> {
  if (!(await isOwner())) return { problem: LOST };
  if (!hasDatabase()) return { problem: NO_DATABASE };
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return { problem: 'That file is empty.' };
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = typeOf(bytes);
  if (!type || (form.get('want') === 'pdf') !== (type === 'application/pdf')) return { problem: form.get('want') === 'pdf' ? 'That isn’t a PDF.' : 'That isn’t a picture I can use. Try a JPEG, PNG or WebP.' };
  const _id = idOf(bytes);
  try {
    const files = await uploads();
    const known = await files.findOne({ _id });
    let path = known?.path;
    try {
      // Sent again when the one in the bucket was lost or changed.
      if (!(path && (await get(path, _id)))) path = await put(bytes, type);
    } catch (error) {
      return failed('A file could not be put in the bucket', error, NO_BUCKET);
    }
    await files.updateOne({ _id }, { $set: { at: new Date(), type, ...(path && { path }) } }, { upsert: true });
    return { url: `/files/${_id}` };
  } catch (error) {
    return failed('A file could not be kept', error);
  }
}

export async function marked(form: FormData) {
  if (!(await isOwner())) redirect('/admin');
  await (await letters()).updateOne({ _id: String(form.get('id')) }, { $set: { read: form.get('read') === 'yes' } });
  redirect('/admin/messages');
}

export async function removed(form: FormData) {
  if (!(await isOwner())) redirect('/admin');
  await (await letters()).deleteOne({ _id: String(form.get('id')) });
  redirect('/admin/messages');
}

/** Says yes to a visitor's flower, or takes it out of the ground again. */
export async function planted(form: FormData) {
  if (!(await isOwner())) redirect('/admin');
  await (await flowers()).updateOne({ _id: String(form.get('id')) }, { $set: { planted: form.get('plant') === 'yes' ? new Date() : null } });
  // The forest is on every page.
  revalidatePath('/', 'layout');
  redirect('/admin/garden');
}

export async function uprooted(form: FormData) {
  if (!(await isOwner())) redirect('/admin');
  await (await flowers()).deleteOne({ _id: String(form.get('id')) });
  revalidatePath('/', 'layout');
  redirect('/admin/garden');
}
