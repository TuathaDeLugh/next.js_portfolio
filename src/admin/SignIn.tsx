'use client';

import { useActionState } from 'react';
import { enter } from './actions';
import css from './admin.module.css';

export function SignIn() {
  const [problem, act, busy] = useActionState(enter, '');
  return (
    <form action={act} className={css.door}>
      <h1>Admin</h1>
      <div className={css.line}>
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus aria-invalid={problem ? true : undefined} aria-describedby="problem" />
      </div>
      <p id="problem" role="alert" className={css.wrong}>
        {problem}
      </p>
      <button className={css.main} aria-disabled={busy}>
        {busy ? 'One moment…' : 'Sign in'}
      </button>
    </form>
  );
}
