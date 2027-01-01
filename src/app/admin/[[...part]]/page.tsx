import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { leave, marked, removed, restore } from '../../../admin/actions';
import css from '../../../admin/admin.module.css';
import { PARTS } from '../../../admin/fields';
import { Form } from '../../../admin/Form';
import { SignIn } from '../../../admin/SignIn';
import { FILES } from '../../../content/live';
import { hasDatabase, letters, versions } from '../../../server/db';
import { hasPassword, isOwner } from '../../../server/owner';
import { saved } from '../../../server/site';

export const metadata: Metadata = { title: { absolute: 'Admin' }, robots: { index: false, follow: false } };

const TIME = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const when = (at: Date) => <time dateTime={at.toISOString()}>{TIME.format(at)}</time>;

async function Messages() {
  const all = await (await letters()).find({}, { sort: { at: -1 }, limit: 200 }).toArray();
  return (
    <>
      {!process.env.SMTP_HOST && <p className={css.note}>Email isn’t set up, so messages only arrive here. Fill in SMTP_HOST and the lines under it to have them sent to you too.</p>}
      {!all.length && <p>No messages yet.</p>}
      <ul className={css.cards}>
        {all.map(({ _id, at, name, email, message, read }) => (
          <li key={_id} data-new={read ? undefined : true}>
            <h2>{name}</h2>
            <p className={css.hint}>
              {!read && <strong>New. </strong>}
              {when(at)}
            </p>
            <p className={css.letter}>{message}</p>
            <form className={css.row}>
              <input type="hidden" name="id" value={_id} />
              {/* A field of its own, because React drops the value of a button that has an action. */}
              <input type="hidden" name="read" value={read ? 'no' : 'yes'} />
              <a href={`mailto:${email}?subject=${encodeURIComponent('Re: your message')}`}>Reply to {email}</a>
              <button formAction={marked}>
                Mark as {read ? 'new' : 'read'}
              </button>
              <details className={css.sure}>
                <summary>Delete</summary>
                <button formAction={removed}>Delete it for good</button>
              </details>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}

async function History({ done }: { done: boolean }) {
  const all = await (await versions()).find({}, { sort: { at: -1 }, projection: { site: 0 } }).toArray();
  const back = (id: string, words: string) => (
    <form action={restore}>
      <input type="hidden" name="id" value={id} />
      <button>{words}</button>
    </form>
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
            {i ? back(_id, 'Go back to this') : <p>This is what the site says now.</p>}
          </li>
        ))}
        <li>
          <h2>What the code says</h2>
          <p className={css.hint}>The words the site was built with</p>
          {all.length ? back('files', 'Go back to this') : <p>This is what the site says now. Nothing was saved yet.</p>}
        </li>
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

  const [id = 'projects', ...more] = (await params).part ?? [];
  const part = PARTS.find((one) => one.id === id);
  const names: Record<string, string> = { messages: 'Messages', history: 'Earlier versions' };
  const title = part?.name ?? names[id];
  if (!title || more.length) notFound();

  const fresh = await (await letters()).countDocuments({ read: false });
  const site = part && ((await saved())?.site ?? FILES);
  const tab = (to: string, name: string, count = 0) => (
    <li key={to}>
      <a href={`/admin/${to}`} aria-current={to === id ? 'page' : undefined}>
        {name}
        {count > 0 && <b>{count} new</b>}
      </a>
    </li>
  );
  return (
    <div className={css.admin}>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <nav aria-label="Admin">
        <ul>
          {tab('messages', names.messages, fresh)}
          {PARTS.map((one) => tab(one.id, one.name))}
          {tab('history', names.history)}
        </ul>
        <div className={css.row}>
          <a href="/">Open the site</a>
          <form action={leave}>
            <button>Sign out</button>
          </form>
        </div>
      </nav>
      <main id="main">
        <h1>{title}</h1>
        {part && site ? <Form id={id} start={Object.fromEntries(part.keys.map((key) => [key, JSON.parse(JSON.stringify(site[key]))]))} /> : id === 'messages' ? <Messages /> : <History done={'done' in (await searchParams)} />}
      </main>
    </div>
  );
}
