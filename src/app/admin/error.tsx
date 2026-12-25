"use client";

import { useEffect } from "react";
import PageHeader from "@/components/admin/PageHeader";

interface AdminErrorProps {
  error: Error & { digest?: string };
  retry: () => void;
}

export default function AdminError({ error, retry }: AdminErrorProps) {
  useEffect(() => console.error(error), [error]);
  return (
    <>
      <PageHeader
        title="This page didn’t load"
        description="The database may be unreachable. Nothing was changed."
      />
      <button type="button" onClick={() => retry()} className="btn btn-primary">
        Try again
      </button>
    </>
  );
}
