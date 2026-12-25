"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormik, type FormikErrors } from "formik";
import { toast } from "react-hot-toast";
import { ValidationError } from "yup";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { useFocusInvalid } from "@/components/admin/useFocusInvalid";
import { FieldShell, TextField } from "@/components/ui/Field";
import { deleteFilesFromBucket, uploadFilesToBucket } from "@/lib/bucket";
import { projectSchema, upprojectSchema } from "@/lib/validation";
import type { IProject, ProjectImage } from "@/types";

interface ProjectValues {
  title: string;
  info: string;
  technology: string;
  github: string;
  livedemo: string;
  image: File | null;
  summary: string;
  archived: boolean;
}

/** One toast at a time: a new result replaces the last. */
const TOAST = { id: "project-save" };

const fieldId = (name: string) => `project-${name}`;

/** The edit endpoint and its schema name every field with a "new" prefix. */
const withPrefix = (fields: object) =>
  Object.fromEntries(
    Object.entries(fields).map(([name, value]) => [`new${name}`, value])
  );

function validate(values: ProjectValues, editing: boolean) {
  const errors: FormikErrors<ProjectValues> = {};
  const filled = Object.fromEntries(
    Object.entries({ ...values, image: values.image?.name }).map(
      ([name, value]) => [name, value === "" ? undefined : value]
    )
  );
  try {
    if (editing) {
      upprojectSchema.validateSync(withPrefix(filled), { abortEarly: false });
    } else {
      projectSchema.validateSync(filled, { abortEarly: false });
    }
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    for (const { path = "", message } of error.inner) {
      const name = (
        editing ? path.replace(/^new/, "") : path
      ) as keyof ProjectValues;
      errors[name] ??= message;
    }
  }
  return errors;
}

/** Adds a project, or edits the one it is given. */
export default function ProjectForm({ project }: { project?: IProject }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<string>();
  const uploaded = useRef<{ file: File; image: ProjectImage } | null>(null);

  /** Keeps the result, so trying a failed save again doesn't upload twice. */
  const upload = async (file: File): Promise<ProjectImage> => {
    if (uploaded.current?.file !== file) {
      const [image] = await uploadFilesToBucket([file]);
      uploaded.current = { file, image: { name: image.name, link: image.link } };
    }
    return uploaded.current.image;
  };

  const save = async ({ image: file, ...text }: ProjectValues) => {
    let image: ProjectImage | undefined;
    try {
      if (file) image = await upload(file);
    } catch (error) {
      console.error(error);
      toast.error(
        "Couldn't upload the image, so nothing was saved. Check your connection and try again.",
        TOAST
      );
      return;
    }

    try {
      const fields = image ? { ...text, image } : text;
      const res = await fetch(
        project ? `/api/projects/${project._id}` : "/api/projects",
        {
          method: project ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(project ? withPrefix(fields) : fields),
        }
      );
      if (!res.ok) throw new Error(`Saving the project returned ${res.status}`);
    } catch (error) {
      console.error(error);
      toast.error(
        "Couldn't save the project. Everything you typed is still here, so try again.",
        TOAST
      );
      return;
    }

    setSaved(true);
    const oldName = project?.image?.name;
    if (image && oldName && oldName !== image.name) {
      // The new image is live by now. A leftover old one is harmless.
      await deleteFilesFromBucket([oldName]).catch(console.error);
    }
    toast.success(project ? "Changes saved" : "Project added", TOAST);
    router.push("/admin/project");
    router.refresh();
  };

  const formik = useFormik<ProjectValues>({
    initialValues: {
      title: project?.title ?? "",
      info: project?.info ?? "",
      technology: project?.technology ?? "",
      github: project?.github ?? "",
      livedemo: project?.livedemo ?? "",
      image: null,
      summary: project?.summary ?? "",
      archived: project?.archived ?? false,
    },
    validate: (values) => validate(values, Boolean(project)),
    onSubmit: save,
  });
  const { values, errors, touched, dirty, setFieldValue } = formik;
  const busy = formik.isSubmitting || saved;

  useEffect(() => {
    if (!dirty || saved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saved]);

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const form = useFocusInvalid(formik.isSubmitting, formik.submitCount);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!busy) formik.handleSubmit();
  };

  const errorFor = (name: keyof ProjectValues) => touched[name] && errors[name];
  const text = (
    name: "title" | "info" | "technology" | "github" | "livedemo"
  ) => ({
    id: fieldId(name),
    name,
    value: values[name],
    onChange: formik.handleChange,
    onBlur: formik.handleBlur,
    error: errorFor(name),
    autoComplete: "off",
    required: true,
  });

  const imageError = errorFor("image");
  const shownImage = preview ?? project?.image?.link;

  return (
    <form
      ref={form}
      onSubmit={submit}
      noValidate
      className="max-w-3xl space-y-7"
    >
      <TextField {...text("title")} label="Title" hint="25 characters or fewer." />
      <TextField
        {...text("info")}
        label="Short description"
        hint="One line, shown next to the title."
      />
      <TextField
        {...text("technology")}
        label="Technologies"
        hint="Separate with commas."
      />
      <TextField
        {...text("github")}
        label="Code link"
        hint="The full GitHub address."
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
      />
      <TextField
        {...text("livedemo")}
        label="Live demo link"
        hint="Enter / if there isn't one."
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
      />

      <FieldShell
        id={fieldId("image")}
        label="Image"
        hint={
          project
            ? "Choose a file only if you want to replace the current image."
            : "A screenshot about 1200 by 800 pixels works best."
        }
        error={imageError}
      >
        {shownImage && (
          <div className="relative mb-3 aspect-[3/2] w-full max-w-sm bg-surface">
            <Image
              src={shownImage}
              alt={preview ? "The image you chose" : "Current image"}
              fill
              sizes="24rem"
              unoptimized={Boolean(preview)}
              className="object-contain"
            />
          </div>
        )}
        <input
          id={fieldId("image")}
          name="image"
          type="file"
          accept="image/*"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0] ?? null;
            setPreview(file ? URL.createObjectURL(file) : undefined);
            setFieldValue("image", file);
          }}
          onBlur={formik.handleBlur}
          aria-invalid={imageError ? true : undefined}
          aria-describedby={`${fieldId("image")}-hint${
            imageError ? ` ${fieldId("image")}-error` : ""
          }`}
          className="field cursor-pointer file:mr-4 file:cursor-pointer file:border-0 file:bg-ink/10 file:px-4 file:py-2 file:font-semibold file:text-ink"
        />
      </FieldShell>

      <RichTextEditor
        id={fieldId("summary")}
        label="Write-up"
        hint="What the project does and what you built."
        error={errorFor("summary")}
        defaultValue={values.summary}
        onChange={(html) => setFieldValue("summary", html)}
        onBlur={() => formik.setFieldTouched("summary")}
      />

      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input
          type="checkbox"
          name="archived"
          checked={values.archived}
          onChange={formik.handleChange}
          className="size-6 shrink-0 cursor-pointer accent-action"
        />
        Hide this project from the site
      </label>

      {/* The space below keeps a toast from covering the buttons on a phone */}
      <div className="flex flex-wrap gap-3 pb-10 pt-2">
        <button type="submit" aria-disabled={busy} className="btn btn-primary">
          {busy ? "Saving…" : project ? "Save changes" : "Add project"}
        </button>
        <Link href="/admin/project" className="btn btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
