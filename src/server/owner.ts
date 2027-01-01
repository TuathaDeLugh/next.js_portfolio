import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { createLimit } from '../lib/limit';

const COOKIE = 'owner';
const DAYS = 30;
const HOUR = 3_600_000;
const attempts = createLimit(8, 15 * 60_000);

/** `npm run password` makes it: some salt, a dot, and what scrypt makes of the password. */
const hash = () => process.env.ADMIN_PASSWORD_HASH ?? '';
export const hasPassword = () => /^[\w-]{20,}\.[\w-]{80,}$/.test(hash());

const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
/** Signed with the hash itself, so a new password ends every visit that began with the old one. */
const sign = (until: string) => createHmac('sha256', `owner ${hash()}`).update(until).digest();

/** Whether the right password was given here before. Every page and every action of the admin asks this first. */
export async function isOwner() {
  if (!hasPassword()) return false;
  const [until, mark] = ((await cookies()).get(COOKIE)?.value ?? '').split('.');
  return Boolean(mark) && Number(until) > Date.now() && same(Buffer.from(mark, 'base64url'), sign(until));
}

export async function signIn(password: string): Promise<'in' | 'wrong' | 'busy'> {
  if (!hasPassword()) return 'wrong';
  // For everyone together. There's only one person who should be trying.
  if (!attempts('all')) return 'busy';
  const [salt, right] = hash().split('.');
  if (!same(scryptSync(password.slice(0, 200), Buffer.from(salt, 'base64url'), 64), Buffer.from(right, 'base64url'))) return 'wrong';
  const until = String(Date.now() + DAYS * 24 * HOUR);
  (await cookies()).set(COOKIE, `${until}.${sign(until).toString('base64url')}`, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/admin',
    maxAge: DAYS * 24 * 3600,
  });
  return 'in';
}

export const signOut = async () => (await cookies()).delete({ name: COOKIE, path: '/admin' });
