'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import css from './admin.module.css';
import { Icon, type IconName } from './icons';

interface Question {
  title: string;
  says: string;
  /** What the button that goes ahead says. */
  yes: string;
  /** Something is lost by it, so its button is red. */
  harm?: boolean;
  icon?: IconName;
}
type Asked = Question & { answer(yes: boolean): void };
let show: ((asked: Asked) => void) | null = null;

/** Asks in a popup, and gives back whether to go ahead. Escape, the back button and a click outside all mean no. */
export const ask = (question: Question) => new Promise<boolean>((answer) => (show ? show({ ...question, answer }) : answer(false)));

/** The popup itself. There's one on the page. */
export function Asker() {
  const [asked, setAsked] = useState<Asked | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    show = (next) => {
      setAsked(next);
      box.current!.returnValue = '';
      box.current!.showModal();
    };
    return () => void (show = null);
  }, []);
  return (
    <dialog
      ref={box}
      className={css.popup}
      aria-labelledby="sure-title"
      aria-describedby="sure-says"
      onClose={() => asked?.answer(box.current!.returnValue === 'yes')}
      onClick={(e) => e.target === box.current && box.current.close()}
    >
      <form method="dialog">
        <span className={css.seal} data-harm={asked?.harm || undefined}>
          <Icon name={asked?.icon ?? (asked?.harm ? 'bin' : 'history')} />
        </span>
        <h2 id="sure-title">{asked?.title}</h2>
        <p id="sure-says">{asked?.says}</p>
        <div className={css.row}>
          {/* First, so a quick Enter never deletes anything. */}
          <button value="">Keep it as it is</button>
          <button value="yes" className={asked?.harm ? css.main : css.go}>
            {asked?.yes}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** On a phone the menu is a strip that scrolls. This brings the open part into it. */
export function ShowTab() {
  useEffect(() => {
    const tab = document.querySelector<HTMLElement>('nav [aria-current]');
    const strip = tab?.closest('ul');
    if (tab && strip) strip.scrollLeft = tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2;
  }, []);
  return null;
}

/** A button that asks first and then does `action` with an id. */
export function SureButton({ action, id, children, ...question }: Question & { action(form: FormData): Promise<void>; id: string; children: ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={action}>
      <input type="hidden" name="id" value={id} />
      <button type="button" className={question.harm ? css.harm : undefined} onClick={async () => (await ask(question)) && form.current?.requestSubmit()}>
        {children}
      </button>
    </form>
  );
}
