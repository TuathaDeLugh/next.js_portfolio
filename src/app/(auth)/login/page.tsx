"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormik } from "formik";
import { signIn } from "next-auth/react";
import { submitAndFocus } from "@/components/contact/submitAndFocus";
import Flag from "@/components/flags/Flag";
import { TextField } from "@/components/ui/Field";
import { FLAGS } from "@/lib/flags";
import { site } from "@/lib/site";
import { loginSchema } from "@/lib/validation";

export default function LoginPage() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState("");

  const formik = useFormik({
    initialValues: { username: "", password: "" },
    validationSchema: loginSchema,
    onSubmit: async (credentials) => {
      setFailure("");
      try {
        const result = await signIn("credentials", {
          redirect: false,
          ...credentials,
        });
        if (result?.ok && !result.error) {
          router.push("/admin/dashboard");
          return;
        }
        if (result?.status !== 401)
          throw new Error(result?.error ?? "No reply");
        setFailure("That username and password don’t match.");
        form.current?.querySelector<HTMLInputElement>("#password")?.select();
      } catch (error) {
        console.error("Login failed:", error);
        setFailure(
          "The server didn’t answer. Check your connection and try again."
        );
      }
    },
  });
  const { errors, touched, isSubmitting } = formik;

  return (
    <main className="grid min-h-svh place-items-center px-5 py-12">
      <div className="w-full max-w-sm">
        <Flag letter="G" className="size-20" />
        <p className="mt-4 text-small text-soft">
          Flag G means “{FLAGS.G.meaning}” This is where the pilot of this site
          comes aboard.
        </p>
        <h1 className="hull mt-8 text-title">Log in</h1>
        <form
          ref={form}
          noValidate
          onSubmit={(event) => submitAndFocus(event, formik)}
          className="mt-6 space-y-6"
        >
          <TextField
            {...formik.getFieldProps("username")}
            id="username"
            required
            label="Username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            error={touched.username && errors.username}
          />
          <TextField
            {...formik.getFieldProps("password")}
            id="password"
            required
            label="Password"
            type="password"
            autoComplete="current-password"
            error={touched.password && errors.password}
          />
          <p role="alert" className="font-medium text-danger empty:hidden">
            {failure}
          </p>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <button
              type="submit"
              aria-disabled={isSubmitting}
              className="btn btn-primary"
            >
              {isSubmitting ? "Logging in…" : "Log in"}
            </button>
            <Link href="/" className="link py-2">
              Back to {site.name}
            </Link>
          </div>
        </form>
      </div>
    </main>
  );
}
