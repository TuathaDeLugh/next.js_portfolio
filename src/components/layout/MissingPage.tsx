import Link from "next/link";
import StatusPage from "./StatusPage";

export default function MissingPage({ className }: { className: string }) {
  return (
    <StatusPage title="This page doesn’t exist" className={className}>
      <p className="mt-5 max-w-text text-lead text-soft">
        The address may have a typo in it, or the page may have been removed.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary">
          Go to the home page
        </Link>
        <Link href="/project" className="btn btn-secondary">
          See my projects
        </Link>
      </div>
    </StatusPage>
  );
}
