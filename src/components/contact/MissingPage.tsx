import type { ComponentType, ReactNode } from "react";
import { FLAGS } from "@/lib/flags";
import SignalPage from "./SignalPage";

interface MissingPageProps {
  /** TransitionLink inside the site layout, next/link outside it. */
  Link: ComponentType<{
    href: string;
    className?: string;
    children: ReactNode;
  }>;
  className: string;
}

export default function MissingPage({ Link, className }: MissingPageProps) {
  return (
    <SignalPage
      letter="V"
      title="This page doesn’t exist"
      className={className}
    >
      <p className="mt-6 max-w-text text-lead">
        The address may have a typo in it, or the page may have been removed.
      </p>
      <p className="mt-4 max-w-text text-soft">
        The flag is V. On a ship it means “{FLAGS.V.meaning}”
      </p>
      <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
        <Link href="/" className="btn btn-primary">
          Go to the home page
        </Link>
        <Link href="/project" className="link py-2">
          See my projects
        </Link>
      </div>
    </SignalPage>
  );
}
