"use client";

import { useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormik } from "formik";
import { toast } from "react-hot-toast";
import { TextArea, TextField } from "@/components/ui/Field";
import { useFocusInvalid } from "./useFocusInvalid";
import { experienceSchema } from "@/lib/validation";
import type { IExperience } from "@/types";

/** Stored in place of an end date while the job is ongoing. */
const PRESENT = "Present";

export default function ExperienceForm({ job }: { job?: IExperience }) {
  const router = useRouter();
  const lastEndDate = useRef("");
  const [leaving, startLeaving] = useTransition();
  const storedEnd = job?.duration?.end ?? "";

  const { values, errors, touched, isSubmitting, submitCount, ...formik } =
    useFormik({
      initialValues: {
        orgName: job?.orgName ?? "",
        position: job?.position ?? "",
        address: job?.address ?? "",
        durationStart: job?.duration?.start ?? "",
        durationEnd: /present/i.test(storedEnd) ? PRESENT : storedEnd,
        summary: job?.summary ?? "",
      },
      validationSchema: experienceSchema,
      onSubmit: async (entered) => {
        const { orgName, address, position, durationStart, durationEnd, summary } =
          experienceSchema.cast(entered);
        const body = job
          ? {
              newOrgName: orgName,
              newAddress: address,
              newPosition: position,
              newDurationStart: durationStart,
              newDurationEnd: durationEnd,
              newSummary: summary,
            }
          : {
              orgName,
              address,
              position,
              duration: { start: durationStart, end: durationEnd },
              summary,
            };
        try {
          const res = await fetch(job ? `/api/exp/${job._id}` : "/api/exp", {
            method: job ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (!res.ok) throw new Error(`Saving returned ${res.status}`);
          toast.success(job ? "Changes saved" : "Job added");
          startLeaving(() => {
            router.push("/admin/content");
            router.refresh();
          });
        } catch (error) {
          console.error(error);
          toast.error("Couldn't save the job. Check your connection and try again.");
        }
      },
    });

  const form = useFocusInvalid(isSubmitting, submitCount);

  const current = values.durationEnd === PRESENT;
  const busy = isSubmitting || leaving;

  const toggleCurrent = (checked: boolean) => {
    if (checked) lastEndDate.current = values.durationEnd;
    formik.setFieldValue("durationEnd", checked ? PRESENT : lastEndDate.current);
  };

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
        id="orgName"
        required
        label="Company"
        hint="Or “Freelance”, if you worked for yourself."
        {...formik.getFieldProps("orgName")}
        error={touched.orgName && errors.orgName}
      />
      <TextField
        id="position"
        required
        label="Job title"
        {...formik.getFieldProps("position")}
        error={touched.position && errors.position}
      />
      <TextField
        id="address"
        required
        label="Location"
        {...formik.getFieldProps("address")}
        error={touched.address && errors.address}
      />
      <div>
        <div className="grid gap-6 sm:grid-cols-2">
          <TextField
            id="durationStart"
            required
            type="date"
            label="Start date"
            {...formik.getFieldProps("durationStart")}
            error={touched.durationStart && errors.durationStart}
          />
          {!current && (
            <TextField
              id="durationEnd"
              required
              type="date"
              label="End date"
              {...formik.getFieldProps("durationEnd")}
              error={touched.durationEnd && errors.durationEnd}
            />
          )}
        </div>
        <label className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={current}
            onChange={(event) => toggleCurrent(event.target.checked)}
            className="size-5 cursor-pointer accent-action"
          />
          I work here now
        </label>
      </div>
      <TextArea
        id="summary"
        required
        label="What you did"
        {...formik.getFieldProps("summary")}
        error={touched.summary && errors.summary}
      />
      <div className="flex flex-wrap gap-3 pt-2">
        <button type="submit" aria-disabled={busy} className="btn btn-primary">
          {busy ? "Saving…" : job ? "Save changes" : "Add job"}
        </button>
        <Link href="/admin/content" className="btn btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
