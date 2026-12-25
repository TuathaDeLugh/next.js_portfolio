"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { FiTrash2 } from "react-icons/fi";
import { deleteFilesFromBucket } from "@/lib/bucket";

interface DeleteButtonProps {
  /** API collection, for example "projects" for DELETE /api/projects?id= */
  resource: "projects" | "exp" | "services" | "standards" | "skills" | "email";
  id: string;
  /** What is being deleted, as the person knows it: `the project "Blog Forge"` */
  what: string;
  /** Uploaded image to remove from the bucket as well. */
  fileName?: string;
  /** Where to go afterwards. Stays on the page when omitted. */
  redirectTo?: string;
  className?: string;
}

export default function DeleteButton({
  resource,
  id,
  what,
  fileName,
  redirectTo,
  className = "",
}: DeleteButtonProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (busy) return;
    if (!confirm(`Delete ${what}? You can't undo this.`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/${resource}?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(`DELETE ${resource} returned ${res.status}`);
      if (fileName) {
        // The record goes first: a leftover image is harmless, a missing one isn't
        await deleteFilesFromBucket([fileName]).catch(console.error);
      }
      toast.success("Deleted");
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (error) {
      console.error(error);
      toast.error(`Couldn't delete ${what}. Check your connection and try again.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={remove}
      aria-disabled={busy}
      aria-label={`Delete ${what}`}
      className={`grid size-11 cursor-pointer place-items-center text-soft hover:text-danger aria-disabled:opacity-50 ${className}`}
    >
      <FiTrash2 size={18} aria-hidden />
    </button>
  );
}
