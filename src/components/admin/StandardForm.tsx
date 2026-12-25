"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormik } from "formik";
import { toast } from "react-hot-toast";
import { TextArea, TextField } from "@/components/ui/Field";
import { useFocusInvalid } from "./useFocusInvalid";
import type { IStandard } from "@/types";

export interface TitleAndText {
  title: string;
  desc: string;
}

interface TitleAndTextFormProps {
  /** Lower-case name of the thing, as in "Add service" */
  noun: string;
  initial?: TitleAndText;
  descHint?: string;
  /** Sends the values to the API. */
  save: (values: TitleAndText) => Promise<Response>;
}

/** A title and a short description: all that services and standards need. */
export function TitleAndTextForm({
  noun,
  initial,
  descHint,
  save,
}: TitleAndTextFormProps) {
  const router = useRouter();
  const [leaving, startLeaving] = useTransition();

  const { errors, touched, isSubmitting, submitCount, ...formik } =
    useFormik<TitleAndText>({
      initialValues: { title: initial?.title ?? "", desc: initial?.desc ?? "" },
      validate: ({ title, desc }) => ({
        ...(!title.trim() && { title: "Enter a title" }),
        ...(!desc.trim() && { desc: "Enter a description" }),
      }),
      onSubmit: async ({ title, desc }) => {
        try {
          const res = await save({ title: title.trim(), desc: desc.trim() });
          if (!res.ok) throw new Error(`Saving returned ${res.status}`);
          toast.success(
            initial
              ? "Changes saved"
              : `${noun[0].toUpperCase()}${noun.slice(1)} added`
          );
          startLeaving(() => {
            router.push("/admin/content");
            router.refresh();
          });
        } catch (error) {
          console.error(error);
          toast.error(
            `Couldn't save the ${noun}. Check your connection and try again.`
          );
        }
      },
    });

  const form = useFocusInvalid(isSubmitting, submitCount);

  const busy = isSubmitting || leaving;

  return (
    <form
      ref={form}
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) formik.handleSubmit();
      }}
      noValidate
      autoComplete="off"
      className="max-w-text space-y-6"
    >
      <TextField
        id="title"
        required
        label="Title"
        {...formik.getFieldProps("title")}
        error={touched.title && errors.title}
      />
      <TextArea
        id="desc"
        required
        label="Description"
        hint={descHint}
        {...formik.getFieldProps("desc")}
        error={touched.desc && errors.desc}
      />
      <div className="flex flex-wrap gap-3 pt-2">
        <button type="submit" aria-disabled={busy} className="btn btn-primary">
          {busy ? "Saving…" : initial ? "Save changes" : `Add ${noun}`}
        </button>
        <Link href="/admin/content" className="btn btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}

export default function StandardForm({ standard }: { standard?: IStandard }) {
  return (
    <TitleAndTextForm
      noun="standard"
      initial={standard}
      descHint="One or two sentences about how you work."
      save={({ title, desc }) =>
        fetch(standard ? `/api/standards/${standard._id}` : "/api/standards", {
          method: standard ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            standard ? { newTitle: title, newDesc: desc } : { title, desc }
          ),
        })
      }
    />
  );
}
