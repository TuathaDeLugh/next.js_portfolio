'use client';

import { type FormEvent, useRef, useState } from 'react';
import { FLOWERS, type FlowerKind } from '../content/garden';
import { checkNote, MOST, type Slips } from '../lib/flower';

type State = 'writing' | 'sending' | 'sent' | 'off' | 'busy' | 'failed';

const TROUBLE: Partial<Record<State, string>> = {
  off: 'The garden isn’t open yet, so nothing was planted.',
  busy: 'A lot of flowers came in just now. Try again in ten minutes.',
  failed: 'Your flower didn’t get through. Try again in a minute.',
};

/** A flower with a note. It's checked here first, and again on the server. Then it waits on the admin page until I plant it. */
export function Plant() {
  const form = useRef<HTMLFormElement>(null);
  const done = useRef<HTMLParagraphElement>(null);
  const [state, setState] = useState<State>('writing');
  const [slips, setSlips] = useState<Slips>({});
  const [words, setWords] = useState({ kind: 'heliconia' as FlowerKind, name: '', note: '' });

  function fix(found: Slips) {
    setSlips(found);
    setState('writing');
    const first = Object.keys(found)[0];
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (state === 'sending') return;
    const { flower, slips: found } = checkNote(words);
    if (Object.keys(found).length) return fix(found);
    setSlips({});
    setState('sending');
    try {
      const website = new FormData(form.current!).get('website');
      const reply = await fetch('/api/garden', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...flower, website }),
        signal: AbortSignal.timeout(20_000),
      });
      const body = await reply.json();
      if (body.sent) {
        setState('sent');
        requestAnimationFrame(() => done.current?.focus({ preventScroll: true }));
      } else if (body.problem === 'invalid' && Object.keys(body.mistakes ?? {}).length) fix(body.mistakes);
      else setState(body.problem === 'off' || body.problem === 'busy' ? body.problem : 'failed');
    } catch {
      setState('failed');
    }
  }

  const field = (name: 'name' | 'note') => ({
    name,
    value: words[name],
    maxLength: MOST[name],
    'aria-invalid': slips[name] ? true : undefined,
    'aria-describedby': slips[name] ? `flower-${name}` : undefined,
    onChange: (e: { target: { value: string } }) => setWords({ ...words, [name]: e.target.value }),
  });
  const slip = (name: keyof Slips) => slips[name] && <small id={`flower-${name}`}>{slips[name]}</small>;

  return (
    <div className="letter" data-state={state}>
      {state === 'sent' ? (
        <div className="sent">
          <p ref={done} tabIndex={-1}>
            Thank you. I’ll read your note, and then your flower goes in the ground.
          </p>
          <button
            type="button"
            className="link"
            onClick={() => {
              setWords({ ...words, note: '' });
              setState('writing');
            }}
          >
            Plant another
          </button>
        </div>
      ) : (
        <form ref={form} onSubmit={send} action="/api/garden" method="post" noValidate>
          <fieldset className="choose whole">
            <legend>Your flower</legend>
            <div>
              {Object.entries(FLOWERS).map(([kind, name]) => (
                <label key={kind}>
                  <input type="radio" name="kind" value={kind} checked={words.kind === kind} onChange={() => setWords({ ...words, kind: kind as FlowerKind })} />
                  {name}
                </label>
              ))}
            </div>
            {slip('kind')}
          </fieldset>
          <label className="whole">
            Your note, up to {MOST.note} characters
            <textarea {...field('note')} className="short" rows={2} required />
            {slip('note')}
          </label>
          <label className="whole">
            Your name, if you like
            <input {...field('name')} autoComplete="nickname" />
            {slip('name')}
          </label>
          <label className="unseen" aria-hidden="true">
            Leave this empty
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
          <div className="whole send">
            <button className="button" type="submit" aria-disabled={state === 'sending'}>
              {state === 'sending' ? 'Sending…' : 'Plant it'}
            </button>
            <p>Your note and name will be public.</p>
          </div>
          <div className="whole trouble" role="alert">
            {TROUBLE[state] && <p>{TROUBLE[state]}</p>}
          </div>
        </form>
      )}
      <noscript>
        <p>Planting a flower needs JavaScript.</p>
      </noscript>
    </div>
  );
}
