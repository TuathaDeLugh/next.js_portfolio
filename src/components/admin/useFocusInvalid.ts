import { useEffect, useRef } from "react";

/** Moves focus to the first invalid field after a failed submit. */
export function useFocusInvalid(isSubmitting: boolean, submitCount: number) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (isSubmitting) return;
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [isSubmitting, submitCount]);
  return form;
}
