'use client';

import { type FormEvent, useRef, useState } from 'react';
import { ME } from '../content/live';
import { checkLetter, type Letter as Words, LIMITS, mailto, type Mistakes } from '../lib/letter';
import { useForest } from './forest';

type State = 'writing' | 'sending' | 'sent' | 'off' | 'busy' | 'failed';

const TROUBLE: Partial<Record<State, string>> = {
  off: 'I haven’t connected this form to my mail yet, so nothing was sent. Your words are ready to go from your own mail app.',
  busy: 'This form has been used a lot in the last few minutes. Try again in ten minutes, or use your own mail app.',
  failed: 'Your message didn’t go through. Try again, or send it from your own mail app.',
};

/** A message to me. It's checked here first, and again on the server. */
export function Letter() {
  const { sent } = useForest();
  const form = useRef<HTMLFormElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const done = useRef<HTMLParagraphElement>(null);
  const [state, setState] = useState<State>('writing');
  const [mistakes, setMistakes] = useState<Mistakes>({});
  const [words, setWords] = useState<Words>({ name: '', email: '', message: '' });

  function fix(found: Mistakes) {
    setMistakes(found);
    setState('writing');
    const first = Object.keys(found)[0];
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (state === 'sending') return;
    const { letter, mistakes: found } = checkLetter({ ...words });
    if (Object.keys(found).length) return fix(found);
    setMistakes({});
    setState('sending');
    try {
      const website = new FormData(form.current!).get('website');
      const reply = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...letter, website }),
        signal: AbortSignal.timeout(30_000),
      });
      const body = await reply.json();
      if (body.sent) {
        sent(button.current!.getBoundingClientRect());
        setState('sent');
        requestAnimationFrame(() => done.current?.focus({ preventScroll: true }));
      } else if (body.problem === 'invalid' && Object.keys(body.mistakes ?? {}).length) fix(body.mistakes);
      else setState(body.problem === 'off' || body.problem === 'busy' ? body.problem : 'failed');
    } catch {
      setState('failed');
    }
  }

  const field = (name: keyof Words) => ({
    name,
    required: true,
    value: words[name],
    maxLength: name === 'message' ? undefined : LIMITS[name],
    'aria-invalid': mistakes[name] ? true : undefined,
    'aria-describedby': mistakes[name] ? `letter-${name}` : undefined,
    onChange: (e: { target: { value: string } }) => setWords({ ...words, [name]: e.target.value }),
  });
  const mistake = (name: keyof Words) => mistakes[name] && <small id={`letter-${name}`}>{mistakes[name]}</small>;

  return (
    <div className="letter" data-state={state}>
      {state === 'sent' ? (
        <div className="sent">
          <p ref={done} tabIndex={-1}>
            Your message is sent. I’ll reply to {words.email.trim()}.
          </p>
          <button
            type="button"
            className="link"
            onClick={() => {
              setWords({ ...words, message: '' });
              setState('writing');
            }}
          >
            Write another
          </button>
        </div>
      ) : (
        <form ref={form} onSubmit={send} action="/api/contact" method="post" noValidate>
          <label>
            Your name
            <input {...field('name')} autoComplete="name" />
            {mistake('name')}
          </label>
          <label>
            Your email
            <input {...field('email')} type="email" autoComplete="email" />
            {mistake('email')}
          </label>
          <label className="whole">
            Message
            <textarea {...field('message')} rows={4} />
            {mistake('message')}
          </label>
          <label className="unseen" aria-hidden="true">
            Leave this empty
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
          <div className="whole send">
            <button ref={button} className="button" type="submit" aria-disabled={state === 'sending'}>
              {state === 'sending' ? 'Sending…' : 'Send message'}
            </button>
            <p>
              or write to <a href={`mailto:${ME.email}`}>{ME.email}</a>
            </p>
          </div>
          <div className="whole trouble" role="alert">
            {TROUBLE[state] && (
              <p>
                {TROUBLE[state]} <a href={mailto(ME.email, checkLetter({ ...words }).letter)}>Open it in my mail app</a>
              </p>
            )}
          </div>
        </form>
      )}
      <noscript>
        <p>
          The form needs JavaScript. You can write to me at <a href={`mailto:${ME.email}`}>{ME.email}</a>.
        </p>
      </noscript>
    </div>
  );
}
