"use client";

import { useEffect } from "react";
import SignalPage from "@/components/contact/SignalPage";
import { FLAGS } from "@/lib/flags";
import { site } from "@/lib/site";

interface ErrorPageProps {
  error: Error & { digest?: string };
  retry: () => void;
}

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => console.error(error), [error]);

  return (
    <SignalPage
      letter="D"
      title="This page didn’t load"
      className="min-h-[calc(100svh-4rem)]"
    >
      <p className="mt-6 max-w-text text-lead">
        Something went wrong on my side. Trying again often fixes it.
      </p>
      <p className="mt-4 max-w-text text-soft">
        The flag is D. On a ship it means “{FLAGS.D.meaning}”
      </p>
      <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
        <button
          type="button"
          onClick={() => retry()}
          className="btn btn-primary"
        >
          Try again
        </button>
        <a href={`mailto:${site.email}`} className="link py-2">
          Tell me it’s broken
        </a>
      </div>
    </SignalPage>
  );
}
