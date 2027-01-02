import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { CSSProperties, ReactNode } from 'react';
import { leave, marked, planted, removed, restore, uprooted } from '../../../admin/actions';
import css from '../../../admin/admin.module.css';
import { PARTS } from '../../../admin/fields';
import { Form } from '../../../admin/Form';
import { Icon, type IconName } from '../../../admin/icons';
import { SignIn } from '../../../admin/SignIn';
import { Asker, ShowTab, SureButton } from '../../../admin/Sure';
import { FLOWERS } from '../../../content/garden';
import { FILES, type Site } from '../../../content/live';
import { flowers, hasDatabase, letters, versions } from '../../../server/db';
import { hasPassword, isOwner } from '../../../server/owner';
import { saved } from '../../../server/site';

export const metadata: Metadata = { title: { absolute: 'Admin' }, robots: { index: false, follow: false } };

/** The place in the forest behind the title of each part. */
const STILLS: Record<string, string> = { overview: 'home', messages: 'contact', garden: 'garden', jobs: 'experience', me: 'about', home: 'home', about: 'about', words: 'contact', history: 'lost' };

const TIME = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const when = (at: Date) => <time dateTime={at.toISOString()}>{TIME.format(at)}</time>;

async function Messages() {
  const all = await (await letters()).find({}, { sort: { at: -1 }, limit: 200 }).toArray();
  return (
    <>
      {!process.env.SMTP_HOST && <p className={css.note}>Email isn’t set up, so messages only arrive here. Fill in SMTP_HOST and the lines under it to have them sent to you too.</p>}
      {!all.length && (
        <div className={css.quiet}>
          <Icon name="messages" />
          <p>No messages yet.</p>
        </div>
      )}
      <ul className={css.cards}>
        {all.map(({ _id, at, name, email, message, read }) => (
          <li key={_id} data-new={read ? undefined : true}>
            <h2>{name}</h2>
            <p className={css.hint}>
              {!read && <strong>New. </strong>}
              {when(at)}
            </p>
            <p className={css.letter}>{message}</p>
            <div className={css.row}>
              <a className={css.button} href={`mailto:${email}?subject=${encodeURIComponent('Re: your message')}`}>
                <Icon name="messages" />
                Reply to {email}
              </a>
              <form>
                <input type="hidden" name="id" value={_id} />
                {/* A field of its own, because React drops the value of a button that has an action. */}
                <input type="hidden" name="read" value={read ? 'no' : 'yes'} />
                <button formAction={marked}>
                  Mark as {read ? 'new' : 'read'}
                </button>
              </form>
              <SureButton action={removed} id={_id} harm title="Delete this message?" says={`${name} wrote it. It can’t be brought back.`} yes="Delete it for good">
                <Icon name="bin" />
                Delete
              </SureButton>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

async function Flowers() {
  // The ones that wait come first.
  const all = await (await flowers()).find({}, { sort: { planted: 1, at: -1 }, limit: 400 }).toArray();
  return (
    <>
      <p>Visitors plant these at <a href="/garden/plant">the garden</a>. Nobody sees one until you plant it. The newest 100 are shown.</p>
      {!all.length && (
        <div className={css.quiet}>
          <Icon name="garden" />
          <p>No flowers yet.</p>
        </div>
      )}
      <ul className={css.cards}>
        {all.map(({ _id, at, kind, name, note, planted: since }) => (
          <li key={_id} data-new={since ? undefined : true}>
            <h2>{name || 'No name'}</h2>
            <p className={css.hint}>
              {!since && <strong>Waiting. </strong>}
              {FLOWERS[kind]}, {when(at)}
            </p>
            <p className={css.letter}>{note}</p>
            <div className={css.row}>
              <form>
                <input type="hidden" name="id" value={_id} />
                <input type="hidden" name="plant" value={since ? 'no' : 'yes'} />
                <button formAction={planted}>
                  <Icon name={since ? 'down' : 'garden'} />
                  {since ? 'Take it down' : 'Plant it'}
                </button>
              </form>
              <SureButton action={uprooted} id={_id} harm title="Delete this flower?" says={`${name || 'A visitor'} left it. It can’t be brought back.`} yes="Delete it for good">
                <Icon name="bin" />
                Delete
              </SureButton>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

async function History({ done }: { done: boolean }) {
  const all = await (await versions()).find({}, { sort: { at: -1 }, projection: { site: 0 } }).toArray();
  const back = (id: string, name: string) => (
    <SureButton action={restore} id={id} title="Go back to this version?" says={`The whole site changes to ${name}. What it says now stays in this list, so you can return to it.`} yes="Go back">
      Go back to this
    </SureButton>
  );
  return (
    <>
      {done && (
        <p role="status" className={css.note}>
          Done. The site is back to what you picked.
        </p>
      )}
      <p>The last 40 saves of the whole site. Going back adds a new one on top, so nothing is lost.</p>
      <ul className={css.cards}>
        {all.map(({ _id, at, what }, i) => (
          <li key={_id}>
            <h2>{what}</h2>
            <p className={css.hint}>{when(at)}</p>
            {i ? back(_id, `how it was on ${TIME.format(at)}`) : <p>This is what the site says now.</p>}
          </li>
        ))}
        <li>
          <h2>What the code says</h2>
          <p className={css.hint}>The words the site was built with</p>
          {all.length ? back('files', 'the words the code came with') : <p>This is what the site says now. Nothing was saved yet.</p>}
        </li>
      </ul>
    </>
  );
}

/** What's on the site at a glance, and a way in to each part of it. */
function Overview({ site, fresh, waiting, last }: { site: Site; fresh: number; waiting: number; last?: Date }) {
  const pages = [
    ['home', 'Home', 'home'],
    ['about', 'About', 'about'],
    ['projects', 'Work', 'work'],
    ['jobs', 'Experience', 'experience'],
    ['words', 'Contact and other words', 'contact'],
  ];
  const facts: [string, number, string][] = [
    ['messages', fresh, fresh === 1 ? 'new message' : 'new messages'],
    ['garden', waiting, waiting === 1 ? 'flower to look at' : 'flowers to look at'],
    ['projects', site.projects.length, site.projects.length === 1 ? 'project in the forest' : 'projects in the forest'],
    ['projects#smaller', site.smaller.length, site.smaller.length === 1 ? 'earlier project' : 'earlier projects'],
    ['about', site.about.skills.groups.reduce((sum, { list }) => sum + list.length, 0), 'skills in four pods'],
  ];
  return (
    <>
      <p className={css.lede}>{last ? <>Last saved {when(last)}.</> : 'Nothing was saved yet. The site says what its code says.'}</p>
      <ul className={css.facts}>
        {facts.map(([to, count, words]) => (
          <li key={to} data-new={(to === 'messages' || to === 'garden') && count > 0 ? true : undefined}>
            <a href={`/admin/${to}`}>
              <b>{count}</b> {words}
            </a>
          </li>
        ))}
      </ul>
      <h2>Pages</h2>
      <ul className={css.pages}>
        {pages.map(([to, name, still]) => (
          <li key={to}>
            <a href={`/admin/${to}`}>
              <img src={`/stills/${still}-wide.webp`} alt="" loading="lazy" />
              <span>{name}</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

function Door({ children }: { children: ReactNode }) {
  return <main className={`${css.admin} ${css.alone}`}>{children}</main>;
}

export default async function Page({ params, searchParams }: { params: Promise<{ part?: string[] }>; searchParams: Promise<Record<string, unknown>> }) {
  if (!hasPassword() || !hasDatabase())
    return (
      <Door>
        <h1>Admin</h1>
        <p>This isn’t set up yet.</p>
        <ul>
          {!hasPassword() && (
            <li>
              Set a password: run <code>npm run password</code> in the project.
            </li>
          )}
          {!hasDatabase() && (
            <li>
              Put the address of a MongoDB database in <code>MONGO_URI</code>.
            </li>
          )}
        </ul>
        <p>Then start the site again.</p>
      </Door>
    );
  if (!(await isOwner()))
    return (
      <Door>
        <SignIn />
      </Door>
    );

  const [id = 'overview', ...more] = (await params).part ?? [];
  const part = PARTS.find((one) => one.id === id);
  const names: Record<string, string> = { overview: 'Overview', messages: 'Messages', garden: 'Garden', history: 'Earlier versions' };
  const title = part?.name ?? names[id];
  if (!title || more.length) notFound();

  const [fresh, waiting] = await Promise.all([(await letters()).countDocuments({ read: false }), (await flowers()).countDocuments({ planted: null })]);
  const site = part || id === 'overview' ? ((await saved())?.site ?? FILES) : null;
  const last = id === 'overview' ? (await (await versions()).findOne({}, { sort: { at: -1 }, projection: { at: 1 } }))?.at : undefined;
  const tab = (to: string, name: string, count = 0) => (
    <li key={to}>
      <a href={to === 'overview' ? '/admin' : `/admin/${to}`} aria-current={to === id ? 'page' : undefined}>
        <Icon name={to as IconName} />
        {name}
        {count > 0 && <b>{count} new</b>}
      </a>
    </li>
  );
  return (
    <div className={`${css.admin} ${css.desk}`}>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <nav aria-label="Admin">
        <ul>
          {tab('overview', names.overview)}
          {tab('messages', names.messages, fresh)}
          {tab('garden', names.garden, waiting)}
          {PARTS.map((one) => tab(one.id, one.name))}
          {tab('history', names.history)}
        </ul>
        <div className={css.row}>
          <a href="/">
            <Icon name="out" />
            Open the site
          </a>
          <form action={leave}>
            <button>
              <Icon name="leave" />
              Sign out
            </button>
          </form>
        </div>
      </nav>
      <main id="main">
        <header className={css.banner} style={{ '--still': `url(/stills/${STILLS[id] ?? 'work'}-wide.webp)`, '--down': STILLS[id] ? '40%' : '97%' } as CSSProperties}>
          <h1>{title}</h1>
        </header>
        {part && site ? <Form id={id} start={Object.fromEntries(part.keys.map((key) => [key, JSON.parse(JSON.stringify(site[key]))]))} /> : site ? <Overview site={site} fresh={fresh} waiting={waiting} last={last} /> : id === 'messages' ? <Messages /> : id === 'garden' ? <Flowers /> : <History done={'done' in (await searchParams)} />}
      </main>
      <Asker />
      <ShowTab />
    </div>
  );
}
