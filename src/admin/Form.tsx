'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Site } from '../content/live';
import { save, upload } from './actions';
import css from './admin.module.css';
import { blank, checkPart, type Field, fieldOf, type List, PARTS, type Wrong } from './fields';
import { Icon, type IconName } from './icons';
import { isWhole, slug, toProject, toSmaller } from './move';
import { ask } from './Sure';

interface Box<F extends Field = Field> {
  field: F;
  value: unknown;
  /** Where it is, like `projects.2.name`. */
  at: string;
  wrong: Wrong;
  onChange(value: unknown): void;
  other?: Other;
}
/** Another list on the same page that things can be moved to. */
interface Other {
  name: string;
  icon: IconName;
  /** Why it can't be done now. */
  not?: string;
  sure(i: number): Promise<boolean>;
  move(i: number): void;
}

const object = (value: unknown) => (value ?? {}) as Record<string, unknown>;
const array = (value: unknown) => (Array.isArray(value) ? value : []) as unknown[];

/** Whether anything was filled in, anywhere inside. */
const hasWords = (value: unknown): boolean => (typeof value === 'object' && value !== null ? Object.values(value).some(hasWords) : value !== '' && value !== false && value != null);

/** The label, the hint and the mistake round one input. */
function Line({ field, at, wrong, children }: Pick<Box, 'field' | 'at' | 'wrong'> & { children: (its: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode }) {
  const bad = wrong[at];
  const about = [field.hint && `${at}-hint`, bad && `${at}-wrong`].filter(Boolean).join(' ');
  return (
    <div className={css.line}>
      <label htmlFor={at}>
        {field.label}
        {'optional' in field && field.optional && <span> (can be empty)</span>}
      </label>
      {children({ id: at, 'aria-invalid': bad ? true : undefined, 'aria-describedby': about || undefined })}
      {bad && (
        <p id={`${at}-wrong`} className={css.wrong}>
          {bad}
        </p>
      )}
      {field.hint && (
        <p id={`${at}-hint`} className={css.hint}>
          {field.hint}
        </p>
      )}
    </div>
  );
}

/** No wider than the forest or a page ever shows it, and small enough to send. */
async function shrink(file: File) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.round(picture.width * scale), Math.round(picture.height * scale)];
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const made = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.88));
  // Safari can't write WebP and gives back a PNG, which would be far larger.
  const webp = await made('image/webp');
  const blob = webp?.type === 'image/webp' ? webp : await made('image/jpeg');
  return { blob: blob!, width: canvas.width, height: canvas.height };
}

/** A button that picks a file and sends it. */
function Send({ id, want, children, onDone }: { id?: string; want: 'picture' | 'pdf'; children: ReactNode; onDone(url: string, size: { width: number; height: number }): void }) {
  const [state, setState] = useState('');
  const input = useRef<HTMLInputElement>(null);
  async function send(file?: File) {
    if (!file) return;
    setState('Uploading…');
    try {
      const { blob, ...size } = want === 'picture' ? await shrink(file) : { blob: file, width: 0, height: 0 };
      if (blob.size > 4_200_000) return setState('That file is too large. Keep it under 4 MB.');
      const form = new FormData();
      form.set('want', want);
      form.set('file', blob, 'file');
      const { url, problem } = await upload(form);
      setState(problem ?? 'Uploaded. Save to use it.');
      if (url) onDone(url, size);
    } catch {
      setState(want === 'picture' ? 'That didn’t work. Is it a picture, and are you online?' : 'That didn’t work. Are you online?');
    }
  }
  return (
    <div className={css.send}>
      <input ref={input} type="file" hidden accept={want === 'pdf' ? 'application/pdf' : 'image/*'} onChange={(e) => void send(e.target.files?.[0]).finally(() => (input.current!.value = ''))} />
      <button id={id} type="button" onClick={() => input.current!.click()}>
        {children}
      </button>
      <span role="status">{state}</span>
    </div>
  );
}

function ListBox({ field, value, at, wrong, onChange, other }: Box<List>) {
  const all = array(value);
  // Each one keeps a name of its own while it's moved about, so what's open stays open and typing isn't lost.
  const keys = useRef<string[]>([]);
  const next = useRef(0);
  while (keys.current.length < all.length) keys.current.push(`old-${next.current++}`);
  keys.current.length = all.length;
  const box = useRef<HTMLFieldSetElement>(null);

  const move = (from: number, to: number) => {
    for (const list of [all, keys.current] as unknown[][]) list.splice(to, 0, ...list.splice(from, 1));
    onChange([...all]);
  };
  const add = () => {
    keys.current.push(`new-${next.current++}`);
    onChange([...all, blank(field.of)]);
    requestAnimationFrame(() => {
      const last = box.current?.querySelector(`:scope > ol > li:nth-child(${all.length + 1})`);
      last?.querySelector<HTMLElement>('input:not([type=file]), textarea')?.focus();
    });
  };
  const remove = async (i: number, called: string) => {
    // Nothing is lost with an empty one, so that goes without a word.
    if (hasWords(all[i]) && !(await ask({ harm: true, title: `Delete ${called}?`, says: `This ${field.one} and everything in it goes. It stays on the site until you save.`, yes: 'Delete' }))) return;
    keys.current.splice(i, 1);
    onChange(all.filter((_, k) => k !== i));
    box.current?.querySelector<HTMLElement>(':scope > button')?.focus();
  };

  const give = async (i: number) => {
    if (!(await other!.sure(i))) return;
    keys.current.splice(i, 1);
    other!.move(i);
  };

  const row = (one: unknown, i: number) => {
    const name = (field.name && String(object(one)[field.name] ?? '')) || `New ${field.one}`;
    const called = field.name ? name : `${field.one} ${i + 1}`;
    const tools = !field.fixed && (
      <div className={css.tools}>
        {other && (
          <button type="button" disabled={Boolean(other.not)} title={other.not} onClick={() => void give(i)} aria-label={`Move ${called} to ${other.name}`}>
            <Icon name={other.icon} />
            To {other.name}
          </button>
        )}
        <button type="button" disabled={!i} onClick={() => move(i, i - 1)} aria-label={`Move ${called} up`}>
          <Icon name="up" />
        </button>
        <button type="button" disabled={i === all.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${called} down`}>
          <Icon name="down" />
        </button>
        <button type="button" disabled={all.length <= (field.min ?? 0)} onClick={() => void remove(i, field.name ? name : `“${String(one).length > 40 ? `${String(one).slice(0, 40)}…` : one}”`)} aria-label={`Delete ${called}`} className={css.harm}>
          <Icon name="bin" />
        </button>
      </div>
    );
    const inside = { value: one, at: `${at}.${i}`, wrong, onChange: (to: unknown) => onChange(all.map((was, k) => (k === i ? to : was))) };
    const key = keys.current[i];
    if (field.of.kind !== 'group')
      return (
        <li key={key} className={css.single}>
          <Input field={{ ...field.of, label: `${field.of.label} ${i + 1}` }} {...inside} />
          {tools}
        </li>
      );
    const picture = Object.entries(field.of.fields).find(([, { kind }]) => kind === 'picture')?.[0];
    const shot = picture && (object(one)[picture] as { src: string } | null);
    // A second line that tells more than the name does.
    const about = ['tagline', 'role', 'url', 'madeWith', 'at'].filter((key) => key !== field.name).map((key) => object(one)[key]).find((words) => typeof words === 'string' && words) as string | undefined;
    const bad = Object.keys(wrong).some((where) => where.startsWith(`${at}.${i}.`));
    return (
      <li key={key}>
        <details open={key.startsWith('new') || undefined}>
          <summary>
            {picture && (shot ? <img src={shot.src} alt="" /> : <span className={css.empty} />)}
            <span>
              {name}
              {about && <small>{about}</small>}
              {bad && <small className={css.wrong}>Something needs fixing</small>}
            </span>
            {object(one).selected === true && <em>On the home page</em>}
          </summary>
          <Fields fields={field.of.fields} fresh={key.startsWith('new')} {...inside} />
        </details>
        {tools}
      </li>
    );
  };

  const full = all.length >= (field.max ?? 50);
  return (
    <fieldset ref={box} className={css.list} id={at} tabIndex={-1}>
      <legend>{field.label}</legend>
      {field.hint && <p className={css.hint}>{field.hint}</p>}
      {wrong[at] && <p className={css.wrong}>{wrong[at]}</p>}
      <ol>{all.map(row)}</ol>
      {!field.fixed && (
        <button type="button" disabled={full} onClick={add}>
          {!full && <Icon name="add" />}
          {full ? 'That’s all there’s room for' : `Add ${/^[aeiou]/.test(field.one) ? 'an' : 'a'} ${field.one}`}
        </button>
      )}
    </fieldset>
  );
}

/** `fresh` is for something just added: its address is written along with its name. Later that would break links to it. */
function Fields({ fields, value, at, wrong, fresh, onChange }: Omit<Box, 'field'> & { fields: Record<string, Field>; fresh?: boolean }) {
  const now = object(value);
  const named = ['name', 'at'].find((key) => key in fields);
  return Object.entries(fields).map(([key, field]) => (
    <Input
      key={key}
      field={field}
      value={now[key]}
      at={`${at}.${key}`}
      wrong={wrong}
      onChange={(to) => {
        const follows = fresh && key === named && 'id' in fields && (now.id ?? '') === slug(String(now[key] ?? ''));
        onChange({ ...now, [key]: to, ...(follows && { id: slug(String(to)) }) });
      }}
    />
  ));
}

function Input(box: Box) {
  const { field, value, at, wrong, onChange } = box;
  const typed = String(value ?? '');
  switch (field.kind) {
    case 'fixed':
    case 'carried':
      return null;
    case 'list':
      return <ListBox {...box} field={field} />;
    case 'group':
      return (
        <fieldset className={css.group}>
          <legend>{field.label}</legend>
          <Fields {...box} fields={field.fields} />
        </fieldset>
      );
    case 'tick':
      return (
        <label className={css.tick}>
          <input id={at} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          {field.label}
        </label>
      );
    case 'picture': {
      const shot = value as { src: string; width: number; height: number } | null;
      return (
        <Line field={field} at={at} wrong={wrong}>
          {({ id }) => (
            <div className={css.picture}>
              {/* A plain img: it's only for me, and it may have been uploaded a second ago. */}
              {shot?.src && <img src={shot.src} alt="" width={shot.width} height={shot.height} />}
              <Send id={id} want="picture" onDone={(src, size) => onChange({ src, ...size })}>
                {shot?.src ? 'Choose another picture' : 'Choose a picture'}
              </Send>
            </div>
          )}
        </Line>
      );
    }
    default:
      return (
        <Line field={field} at={at} wrong={wrong}>
          {(its) => (
            <>
              {field.kind === 'text' && field.long ? (
                <textarea {...its} value={typed} rows={2} onChange={(e) => onChange(e.target.value)} />
              ) : (
                <input
                  {...its}
                  value={typed}
                  type={field.kind === 'day' ? 'date' : field.kind === 'email' ? 'email' : 'text'}
                  inputMode={field.kind === 'url' ? 'url' : undefined}
                  spellCheck={field.kind === 'text'}
                  autoComplete="off"
                  onChange={(e) => onChange(e.target.value)}
                />
              )}
              {field.kind === 'url' && field.file && (
                <Send want="pdf" onDone={(url) => onChange(url)}>
                  Upload a PDF
                </Send>
              )}
            </>
          )}
        </Line>
      );
  }
}

/** One part of the admin page: its fields, and the bar that saves them. */
export function Form({ id, start }: { id: string; start: Partial<Site> }) {
  const part = PARTS.find((one) => one.id === id)!;
  const [values, setValues] = useState(start as Record<string, unknown>);
  const [wrong, setWrong] = useState<Wrong>({});
  const [changed, setChanged] = useState(false);
  const [state, setState] = useState<'ready' | 'saving' | 'saved'>('ready');
  const [problem, setProblem] = useState('');
  /** Counts the saves that were refused, each of which leads to the first mistake. */
  const [refused, setRefused] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  /** What the site says, to go back to. */
  const kept = useRef(values);
  const latest = useRef(values);
  latest.current = values;

  useEffect(() => {
    if (!changed) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [changed]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      form.current?.requestSubmit();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);
  // The first mistake is brought into view, out of whatever it was folded away in.
  const mistakes = useRef(wrong);
  mistakes.current = wrong;
  useEffect(() => {
    const first = refused && Object.keys(mistakes.current)[0];
    const input = first && document.getElementById(first);
    if (!input) return;
    for (let up = input.closest('details'); up; up = up.parentElement?.closest('details') ?? null) up.open = true;
    input.focus();
  }, [refused]);

  async function send() {
    if (state === 'saving') return;
    const sent = latest.current;
    setState('saving');
    setProblem('');
    try {
      const answer = await save(id, sent);
      setWrong(answer.wrong ?? {});
      if (answer.wrong) setRefused((n) => n + 1);
      if (answer.changed) {
        // Anything typed while it was saving stays, and still has to be saved.
        if (latest.current === sent) {
          kept.current = answer.changed;
          setValues(answer.changed);
          setChanged(false);
        }
        setState('saved');
      } else {
        setProblem(answer.problem ?? 'Nothing was saved yet. Something needs fixing first.');
        setState('ready');
      }
    } catch {
      setProblem('That didn’t get through. Nothing was saved. Are you online?');
      setState('ready');
    }
  }

  function change(next: Record<string, unknown>) {
    setValues(next);
    setChanged(true);
    setState((was) => (was === 'saving' ? was : 'ready'));
    // Once something had to be fixed, every change shows at once whether it still has to.
    if (!Object.keys(wrong).length) return;
    const left = checkPart(part, next).wrong;
    setWrong(left);
    if (!Object.keys(left).length) setProblem('');
  }

  // What was just moved to the other list is opened there, at the first thing that's missing.
  const [arrived, setArrived] = useState('');
  useEffect(() => {
    const row = arrived && document.getElementById(arrived.split('.')[0])?.querySelectorAll<HTMLElement>(':scope > ol > li')[Number(arrived.split('.')[1])];
    if (!row) return;
    const details = row.querySelector('details')!;
    details.open = arrived.startsWith('projects');
    const empty = details.open && [...row.querySelectorAll<HTMLInputElement>('input[type=text], textarea')].find(({ value }) => !value);
    (empty || row.querySelector('summary')!).focus();
    row.scrollIntoView({ block: 'nearest' });
  }, [arrived]);

  /** The two lists of projects can hand one to each other. Both are saved together, so it's never in both or in neither. */
  function otherOf(key: string): Other | undefined {
    if (key !== 'projects' && key !== 'smaller') return undefined;
    const { projects, smaller } = values as unknown as Pick<Site, 'projects' | 'smaller'>;
    const room = (to: 'projects' | 'smaller') => array(values[to]).length < (fieldOf(to) as List).max!;
    const without = (list: unknown[], i: number) => list.filter((_, k) => k !== i);
    if (key === 'projects')
      return {
        name: 'earlier',
        icon: 'earlier',
        not: projects.length < 2 ? 'There has to be at least one project.' : room('smaller') ? undefined : 'There’s no room left among the earlier projects.',
        sure: (i) =>
          ask({
            icon: 'earlier',
            title: `Move ${projects[i].name || 'this project'} to the earlier projects?`,
            says: `Its page, leaf and flower go from the site, and links to its page stop working. ${isWhole(projects[i]) ? 'Its story and picture are kept here, and come back if you move it back.' : 'It isn’t finished, so only its name, words and links come along. The rest is lost.'}`,
            yes: 'Move it',
          }),
        move: (i) => {
          change({ ...values, projects: without(projects, i), smaller: [...smaller, toSmaller(projects[i])] });
          setArrived(`smaller.${smaller.length}.${Date.now()}`);
        },
      };
    return {
      name: 'projects',
      icon: 'projects',
      not: room('projects') ? undefined : 'The forest is full. Move or delete another project first.',
      sure: async () => true,
      move: (i) => {
        change({ ...values, projects: [...projects, toProject(smaller[i], projects)], smaller: without(smaller, i) });
        setArrived(`projects.${projects.length}.${Date.now()}`);
      },
    };
  }

  async function discard() {
    if (!(await ask({ harm: true, title: 'Undo your changes?', says: 'Everything you typed here since the last save goes.', yes: 'Undo them' }))) return;
    setValues(kept.current);
    setWrong({});
    setProblem('');
    setChanged(false);
    setState('ready');
  }

  return (
    <form
      ref={form}
      className={css.form}
      data-one={part.keys.length === 1 || undefined}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {part.keys.map((key) => (
        <Input
          key={key}
          field={fieldOf(key)}
          value={values[key]}
          at={key}
          wrong={wrong}
          other={otherOf(key)}
          onChange={(to) => change({ ...values, [key]: to })}
        />
      ))}
      <div className={css.bar} data-state={problem ? 'problem' : changed ? 'changed' : state}>
        <p role="status">{problem || (state === 'saved' && !changed ? 'Saved. It’s on the site now.' : changed ? 'You have changes that aren’t saved.' : 'Everything is saved.')}</p>
        <a href={part.page} target="_blank">
          See it on the site
          <Icon name="out" />
        </a>
        {changed && (
          <button type="button" onClick={() => void discard()}>
            Undo changes
          </button>
        )}
        <button className={css.main} type="submit" aria-disabled={state === 'saving'}>
          {state === 'saving' ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}
