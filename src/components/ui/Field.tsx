import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

interface FieldShellProps {
  id: string;
  label: string;
  hint?: string;
  error?: string | false;
  children: React.ReactNode;
}

const describedBy = (id: string, hint?: string, error?: string | false) =>
  [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") ||
  undefined;

/** Label, hint and error around any control. */
export function FieldShell({ id, label, hint, error, children }: FieldShellProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 mb-2 text-small text-soft">
          {hint}
        </p>
      )}
      {children}
      <div aria-live="polite">
        {error && (
          <p
            id={`${id}-error`}
            className="mt-2 text-small font-medium text-danger"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

interface OwnProps {
  id: string;
  label: string;
  hint?: string;
  error?: string | false;
}

export function TextField({
  label,
  hint,
  error,
  className = "",
  ...input
}: OwnProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell id={input.id} label={label} hint={hint} error={error}>
      <input
        type="text"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(input.id, hint, error)}
        className={`field ${className}`}
        {...input}
      />
    </FieldShell>
  );
}

export function TextArea({
  label,
  hint,
  error,
  className = "",
  ...input
}: OwnProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell id={input.id} label={label} hint={hint} error={error}>
      <textarea
        rows={5}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(input.id, hint, error)}
        className={`field resize-y ${className}`}
        {...input}
      />
    </FieldShell>
  );
}
