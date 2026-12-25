import type { FormEvent } from "react";
import type { FormikValues, useFormik } from "formik";

/** Submits once at a time, or moves focus to the first field that needs fixing. */
export async function submitAndFocus<T extends FormikValues>(
  event: FormEvent<HTMLFormElement>,
  formik: ReturnType<typeof useFormik<T>>
) {
  event.preventDefault();
  if (formik.isSubmitting) return;
  const form = event.currentTarget;
  const errors = await formik.validateForm();
  await formik.submitForm();
  const first = Object.keys(formik.initialValues).find((key) => key in errors);
  const field = first && form.elements.namedItem(first);
  if (field instanceof HTMLElement) field.focus();
}
