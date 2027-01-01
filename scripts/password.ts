// Sets the password of the admin page: npm run password
import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const FILE = '.env.local';
const ask = createInterface({ input: process.stdin, output: process.stdout });
const password = (await ask.question('New password for /admin, at least 12 characters: ')).trim();
ask.close();
if (password.length < 12) {
  console.error('That’s too short. Nothing was changed.');
  process.exit(1);
}

const salt = randomBytes(16);
const line = `ADMIN_PASSWORD_HASH=${salt.toString('base64url')}.${scryptSync(password, salt, 64).toString('base64url')}`;
const now = existsSync(FILE) ? readFileSync(FILE, 'utf8') : '';
const had = /^ADMIN_PASSWORD_HASH=.*$/m;
writeFileSync(FILE, had.test(now) ? now.replace(had, line) : `${now}${now && !now.endsWith('\n') ? '\n' : ''}${line}\n`);
console.log(`Saved in ${FILE}. Start the site again to use it.\nOn your host, add the same line to the environment variables:\n\n${line}\n`);
