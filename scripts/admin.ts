// Uses the admin page the way its owner would, and looks at what the site says afterwards.
//   PASSWORD=... node scripts/admin.ts <folder for pictures> <part>...     look change
// `look` only opens things, so the two can run at the same time.
// It changes what the site says and deletes messages, so only point it at a site with an empty database of its own. It stops when
// anything was ever saved there. README.md says how to start one. Its upload goes to the real bucket unless the site has a BUCKET_URL of its own.
import { launch, sleep } from './browser.ts';

const [folder, ...asked] = process.argv.slice(2);
const parts = asked.length ? asked : ['look', 'change'];
const site = process.env.SITE ?? 'http://localhost:3210';
const password = process.env.PASSWORD ?? '';
let wrong = 0;
const say = (ok: boolean, what: string, more: unknown = '') => {
  if (!ok) wrong++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`, ok ? '' : more);
};
const fetched = async (path: string) => (await fetch(`${site}${path}`)).text();

const browser = await launch();
try {
  const page = await browser.page({ width: 1280, height: 900 });
  const text = () => page.evaluate(() => document.querySelector('main')?.innerText ?? '');
  const go = async (part: string) => {
    await page.go(`${site}/admin/${part}`);
    await page.until(() => document.readyState === 'complete');
    await sleep(500);
  };
  /** Types into a field, as React sees it. */
  const type = (id: string, value: string) =>
    page.evaluate((id: string, value: string) => {
      const box = document.getElementById(id) as HTMLInputElement;
      for (let up = box.closest('details'); up; up = up.parentElement?.closest('details') ?? null) up.open = true;
      Object.getOwnPropertyDescriptor(box instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(box, value);
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }, id, value);
  const press = (words: string, inside = 'main') =>
    page.evaluate((words: string, inside: string) => {
      const button = [...document.querySelectorAll<HTMLElement>(`${inside} button, ${inside} summary`)].find((b) => (b.getAttribute('aria-label') ?? b.innerText).trim() === words);
      if (!button) throw new Error(`No button says ${words}`);
      button.click();
    }, words, inside);
  const save = async () => {
    await press('Save');
    await page.until(() => !/Saving/.test(document.querySelector('main form button[type=submit]')?.textContent ?? ''), 15000);
    await sleep(150);
    return page.evaluate(() => [...document.querySelectorAll('main form > div [role=status]')].at(-1)!.textContent!);
  };

  // ---- the door ----
  await go('');
  say((await text()).includes('Password'), 'a visitor only gets to see the door');
  say(await page.evaluate(() => !document.querySelector('canvas')), 'there is no forest on this page');
  await type('password', 'not the password');
  await press('Sign in');
  say(await page.until(() => document.querySelector('#problem')?.textContent === 'That isn’t the password.'), 'a wrong password stays outside');
  // React empties the form after each try.
  await sleep(400);
  if (folder) await page.shot(`${folder}/door.jpg`);
  await type('password', password);
  await press('Sign in');
  const inside = await page.until(() => Boolean(document.querySelector('nav a[aria-current]')));
  say(inside, 'the right one gets in');
  if (!inside) throw new Error('Not signed in.');
  await go('history');
  if (parts.includes('change') && !(await text()).includes('Nothing was saved yet')) throw new Error('Something was saved in this database before. This check only runs on an empty one.');

  if (parts.includes('look')) {
    // ---- every part ----
    for (const part of ['', 'projects', 'jobs', 'me', 'home', 'about', 'words', 'messages', 'garden', 'history']) {
      await go(part);
      if (folder) await page.shot(`${folder}/${part || 'overview'}.jpg`);
      await page.cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      await sleep(120);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - 320);
      say(over <= 0, `${part || 'overview'} fits on 320 pixels`, over);
      if (folder && (part === 'projects' || !part)) await page.shot(`${folder}/${part || 'overview'}-narrow.jpg`);
      const nameless = await page.evaluate(() => [...document.querySelectorAll<HTMLInputElement>('input:not([type=hidden], [type=file]), textarea')].filter((i) => !i.labels?.length).length);
      say(!nameless, `every field of ${part || 'overview'} has a label`, nameless);
      await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    }
  }

  if (parts.includes('change')) {
    // ---- a new project ----
    await go('projects');
    const count = await page.evaluate(() => document.querySelectorAll('#projects > ol > li').length);
    await press('Add a project');
    await sleep(100);
    const at = `projects.${count}`;
    await type(`${at}.name`, 'A Test Project');
    await sleep(50);
    say((await page.evaluate((id: string) => (document.getElementById(id) as HTMLInputElement).value, `${at}.id`)) === 'a-test-project', 'its address follows from its name');
    say((await save()).includes('Something needs fixing'), 'it isn’t saved half empty');
    say((await page.evaluate(() => document.activeElement?.id)) === `${at}.tagline`, 'the first mistake has the focus', await page.evaluate(() => document.activeElement?.id));
    if (folder) await page.shot(`${folder}/mistakes.jpg`);
    await type(`${at}.tagline`, 'Made by a check');
    say(!(await page.evaluate((id: string) => document.getElementById(`${id}-wrong`), `${at}.tagline`)), 'a mistake goes as soon as it’s put right');
    await type(`${at}.brief`, 'It shows that a project can be added.');
    await type(`${at}.alt`, 'A plain picture');
    const input = (await page.cdp('Runtime.evaluate', { expression: `document.getElementById('${at}.shot').parentElement.querySelector('input[type=file]')` })).result.objectId;
    await page.cdp('DOM.setFileInputFiles', { files: [`${process.cwd().replaceAll('\\', '/')}/src/content/images/relayflow.webp`], objectId: input });
    say(await page.until((id: string) => document.getElementById(id)?.parentElement?.parentElement?.querySelector('img')?.complete, 8000, `${at}.shot`), 'its picture is uploaded');
    // First in the list, so that everything else moves along.
    // Deleting asks first.
    const rows = () => page.evaluate(() => document.querySelectorAll('#projects > ol > li').length);
    const popup = () => page.until(() => Boolean(document.querySelector('dialog[open]')), 3000);
    await press('Delete A Test Project');
    say(await popup(), 'deleting asks first');
    await sleep(350);
    if (folder) await page.shot(`${folder}/popup.jpg`);
    say((await page.evaluate(() => document.activeElement?.textContent)) === 'Keep it as it is', 'the safe answer has the focus');
    await page.key('Escape');
    await sleep(300);
    say((await rows()) === count + 1, 'Escape keeps it');
    await press('Delete Blog Forge');
    await popup();
    await press('Delete', 'dialog');
    await sleep(300);
    say((await rows()) === count, 'yes deletes it', await rows());
    await press('Undo changes');
    await popup();
    await press('Keep it as it is', 'dialog');
    await sleep(200);
    say((await rows()) === count, 'undoing everything asks too');
    for (let i = 0; i < count - 1; i++) await press('Move A Test Project up');
    const saved = await save();
    say(saved.startsWith('Saved'), 'it’s saved', saved);
    if (folder) await page.shot(`${folder}/saved.jpg`);
    for (const path of ['/work', '/contact', '/work/a-test-project', '/sitemap.xml']) say((await fetched(path)).includes('a-test-project'), `${path} knows it at once`);
    const picture = (await fetched('/work')).match(/files(?:\/|%2F)[0-9a-f]{32}/)?.[0].replace('%2F', '/');
    const got = await fetch(`${site}/${picture}`);
    say(got.status === 200 && got.headers.get('content-type') === 'image/webp', 'its picture is there', `${picture} ${got.status}`);

    // ---- to the earlier projects and back ----
    const many = (list: string) => page.evaluate((list: string) => document.querySelectorAll(`#${list} > ol > li`).length, list);
    const [large, small] = [await many('projects'), await many('smaller')];
    await press('Move A Test Project to earlier');
    say(await popup(), 'moving a project down asks first');
    await sleep(350);
    if (folder) await page.shot(`${folder}/move.jpg`);
    await press('Move it', 'dialog');
    await sleep(400);
    say((await many('projects')) === large - 1 && (await many('smaller')) === small + 1, 'it goes to the other list');
    if (folder) await page.shot(`${folder}/moved.jpg`);
    say((await save()).startsWith('Saved'), 'both lists are saved');
    const work = await fetched('/work');
    say(work.includes('A Test Project') && !work.includes('/work/a-test-project') && (await fetch(`${site}/work/a-test-project`)).status === 404, 'it’s an earlier project on the site, without a page');
    say(!work.includes('Made by a check'), 'what’s kept of it isn’t sent to visitors');
    await go('projects');
    await press('Move A Test Project to projects');
    await sleep(400);
    say((await save()).startsWith('Saved'), 'it can go straight back');
    const again = await fetched('/work/a-test-project');
    say(again.includes('Made by a check') && /files(?:\/|%2F)[0-9a-f]{32}/.test(again), 'with everything it had');
    for (let i = 0; i < count - 1; i++) await press('Move A Test Project up');
    await save();

    // ---- other words ----
    await go('me');
    await type('me.name', 'Test Name Here');
    await save();
    say((await fetched('/about')).includes('<title>About Test Name Here</title>'), 'a new name is in the titles');
    await type('me.github', 'javascript:alert(1)');
    await save();
    say((await text()).includes('Start it with https://'), 'an address that isn’t one is refused');

    // ---- the forest with one more ----
    const visitor = await browser.page({});
    await visitor.go(`${site}/work`);
    say(await visitor.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 40000), 'the forest still grows');
    await sleep(1500);
    const leaves = await visitor.evaluate(() => document.querySelectorAll('.leaf[data-slot]').length);
    say(leaves === count, 'it has a leaf for each project', leaves);
    if (folder) await visitor.shot(`${folder}/forest-first.jpg`);
    await visitor.evaluate(() => document.querySelector<HTMLElement>('a[href="/contact"]')!.click());
    await visitor.until(() => location.pathname === '/contact' && !document.documentElement.dataset.flight, 9000);
    await sleep(1500);
    if (folder) await visitor.shot(`${folder}/forest-contact.jpg`);
    // Links elsewhere.
    const target = () => visitor.evaluate(() => document.querySelector<HTMLAnchorElement>('.elsewhere a')!.target);
    await visitor.evaluate(() => {
      const link = document.querySelector<HTMLAnchorElement>('.elsewhere a')!;
      link.addEventListener('click', (e) => e.preventDefault());
      link.click();
    });
    say((await target()) === '_blank', 'a link to another site opens in a new tab');
    say(await visitor.evaluate(() => {
      const link = document.querySelector<HTMLAnchorElement>('.header nav a')!;
      link.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
      return !link.target;
    }), 'a link inside the site doesn’t');
    // Somebody whose forest was planted before the last save. Links are normally fetched ahead, and then the older page goes with the older
    // forest. Here nothing is fetched ahead, so the newer page arrives.
    await visitor.before(`const real = fetch; window.fetch = (to, how) => (new Headers(how?.headers).has('next-router-prefetch') ? Promise.reject(new Error('not ahead')) : real(to, how));`);
    await visitor.go(`${site}/contact`);
    await visitor.until(() => document.documentElement.dataset.forest === 'on' && !document.querySelector('.sprouting'), 40000);
    await go('home');
    await type('home.does', 'New words on the home page.');
    await save();
    const loads = visitor.loads.length;
    await visitor.evaluate(() => document.querySelector<HTMLElement>('.header a[href="/"]')!.click());
    say(await visitor.until(() => location.pathname === '/' && document.body.innerText.includes('New words on the home page.') && document.documentElement.dataset.forest === 'on', 20000), 'somebody who was here before the save gets the new words');
    say(visitor.loads.length === loads + 1, 'after their forest was planted again, once', visitor.loads.slice(loads));
    say(!visitor.problems.length, 'nothing went wrong in the visitor’s browser', visitor.problems);
    await visitor.close();

    const phone = await browser.page({ width: 390, height: 844, touch: true });
    await phone.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' }] });
    await phone.go(`${site}/contact`);
    await phone.until(() => document.documentElement.dataset.forest === 'on', 40000);
    const coarse = await phone.evaluate(() => matchMedia('(pointer: coarse)').matches);
    await phone.evaluate(() => document.querySelector<HTMLAnchorElement>('.elsewhere a')!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })));
    say(coarse && (await phone.evaluate(() => !document.querySelector<HTMLAnchorElement>('.elsewhere a')!.target)), 'on a phone it stays in the same tab', { coarse });
    await phone.close();

    // ---- messages ----
    const letter = { name: 'Visitor <b>', email: 'visitor@example.com', message: 'Hello from a check\nSecond line' };
    const posted = await fetch(`${site}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(letter) });
    say((await posted.json()).sent, 'a message is taken in');
    await go('messages');
    say((await text()).includes('Hello from a check') && (await page.evaluate(() => document.querySelector('nav b')?.textContent)) === '1 new', 'it’s in the inbox, as new');
    if (folder) await page.shot(`${folder}/inbox.jpg`);
    await press('Mark as read');
    say(await page.until(() => !document.querySelector('nav b') && document.body.innerText.includes('Mark as new')), 'it can be marked as read');
    await press('Delete');
    await popup();
    await press('Delete it for good', 'dialog');
    say(await page.until(() => document.body.innerText.includes('No messages yet.')), 'it can be deleted');

    // ---- going back ----
    await go('history');
    if (folder) await page.shot(`${folder}/versions.jpg`);
    await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main li button')].at(-1)!.click());
    await popup();
    await press('Go back', 'dialog');
    say(await page.until(() => location.search.includes('done')), 'it goes back to what the code says');
    say(!(await fetched('/work')).includes('a-test-project'), 'and the site follows');
    say((await fetch(`${site}/work/a-test-project`)).status === 404, 'the page of the project is gone');

    // ---- signed out in the middle ----
    await go('home');
    await type('home.does', 'This must not be saved');
    await page.cdp('Network.clearBrowserCookies');
    const answer = await save();
    say(answer.includes('signed out') && !(await fetched('/')).includes('This must not be saved'), 'nobody saves anything without the password', answer);
  }
  // The browser mentions that unsaved changes were left behind, which this check does on purpose.
  const problems = page.problems.filter((one) => !one.includes('beforeunload'));
  say(!problems.length, 'nothing went wrong in the admin’s browser', problems);
} finally {
  await browser.close();
}
console.log(wrong ? `${wrong} wrong` : 'all good');
process.exitCode = wrong ? 1 : 0;
