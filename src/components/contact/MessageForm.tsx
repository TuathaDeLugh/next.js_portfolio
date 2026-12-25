"use client";

import { useEffect, useRef, useState } from "react";
import { useFormik } from "formik";
import CopyEmail from "@/components/ui/CopyEmail";
import { TextArea, TextField } from "@/components/ui/Field";
import { site } from "@/lib/site";
import { emailSchema } from "@/lib/validation";
import MessageSent from "./MessageSent";
import { submitAndFocus } from "./submitAndFocus";

const initialValues = { fullname: "", email: "", subject: "", details: "" };

export default function MessageForm() {
  const section = useRef<HTMLElement>(null);
  const [status, setStatus] = useState<"writing" | "failed" | "sent">(
    "writing",
  );
  const [again, setAgain] = useState(false);

  const formik = useFormik({
    initialValues,
    validationSchema: emailSchema,
    onSubmit: async (message) => {
      setStatus("writing");
      try {
        const response = await fetch("/api/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(message),
        });
        if (!response.ok) throw new Error(`Status ${response.status}`);
        setStatus("sent");
      } catch (error) {
        console.error("Message not sent:", error);
        setStatus("failed");
      }
    },
  });
  const { values, errors, touched, isSubmitting } = formik;
  const field = (name: keyof typeof initialValues) => ({
    ...formik.getFieldProps(name),
    id: `contact-${name}`,
    required: true,
    error: touched[name] && errors[name],
  });

  // The confirmation is shorter than the form, so bring it back into view
  useEffect(() => {
    if (status !== "sent") return;
    section.current?.scrollIntoView({ block: "start" });
    section.current
      ?.querySelector<HTMLElement>("h2")
      ?.focus({ preventScroll: true });
  }, [status]);

  const writeAnother = () => {
    // Same person, new message
    formik.resetForm({ values: { ...values, subject: "", details: "" } });
    setAgain(true);
    setStatus("writing");
  };

  const mailto = `mailto:${site.email}?subject=${encodeURIComponent(
    values.subject,
  )}&body=${encodeURIComponent(values.details)}`;

  return (
    <section
      ref={section}
      id="message"
      className="flex scroll-mt-16 flex-col justify-center px-5 py-14 sm:px-8 lg:py-20 lg:pl-16 lg:pr-[max(3rem,calc((100vw-90rem)/2+3rem))]"
    >
      {status === "sent" ? (
        <MessageSent email={values.email} onWriteAnother={writeAnother} />
      ) : (
        <div className="w-full max-w-[42rem]">
          <h2 className="heading text-heading">Send me a message</h2>
          <p className="mb-8 mt-2 max-w-text text-soft">
            Tell me what you are working on and how I can help. Please fill in
            every field.
          </p>

          <form
            noValidate
            onSubmit={(event) => submitAndFocus(event, formik)}
            className="space-y-6"
          >
            <div className="grid gap-6 sm:grid-cols-2">
              <TextField
                {...field("fullname")}
                label="Your name"
                autoComplete="name"
              />
              <TextField
                {...field("email")}
                label="Your email address"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
            <TextField
              {...field("subject")}
              label="Subject"
              autoComplete="off"
              autoFocus={again}
            />
            <TextArea
              {...field("details")}
              label="Message"
              rows={7}
              autoComplete="off"
            />
            <div>
              <div role="alert">
                {status === "failed" && (
                  <div className="mb-6 rounded border border-danger p-5">
                    <p className="font-semibold text-danger">
                      Your message wasn’t sent
                    </p>
                    <p className="mt-1">
                      Everything you typed is still here, so you can try again.
                      Or{" "}
                      <a href={mailto} className="link">
                        email it to {site.email}
                      </a>
                      .
                    </p>
                    <CopyEmail className="link mt-2 py-1" />
                  </div>
                )}
              </div>
              <button
                type="submit"
                aria-disabled={isSubmitting}
                className="btn btn-primary"
              >
                {isSubmitting ? "Sending…" : "Send message"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
