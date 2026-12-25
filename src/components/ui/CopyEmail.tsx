"use client";

import { useState } from "react";
import { site } from "@/lib/site";

/** Copies the address, or opens the mail app when the clipboard is blocked. */
export default function CopyEmail({ className = "link" }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(site.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.location.href = `mailto:${site.email}`;
    }
  };
  return (
    <button type="button" onClick={copy} className={`cursor-pointer ${className}`}>
      <span aria-live="polite">{copied ? "Address copied" : "Copy address"}</span>
    </button>
  );
}
