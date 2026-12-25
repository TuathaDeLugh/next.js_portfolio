"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { TextField } from "@/components/ui/Field";

export default function AddSkill({ existing }: { existing: string[] }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const focusInput = () => form.current?.querySelector("input")?.focus();

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const lang = name.trim();
    const duplicate = existing.some(
      (skill) => skill.trim().toLowerCase() === lang.toLowerCase()
    );
    if (!lang || duplicate) {
      // The message has to be on the field before it takes focus
      flushSync(() =>
        setError(lang ? `${lang} is already on the list` : "Enter a skill")
      );
      focusInput();
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang }),
      });
      if (!res.ok) throw new Error(`Saving returned ${res.status}`);
      toast.success("Skill added");
      setName("");
      focusInput();
      router.refresh();
    } catch (failure) {
      console.error(failure);
      toast.error("Couldn't add the skill. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      ref={form}
      onSubmit={add}
      noValidate
      autoComplete="off"
      className="flex max-w-text flex-col items-start gap-3 sm:flex-row"
    >
      <div className="w-full sm:flex-1">
        <TextField
          id="new-skill"
          label="New skill"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
          error={error}
        />
      </div>
      {/* The top margin is the label's height, so the button lines up with the input */}
      <button
        type="submit"
        aria-disabled={saving}
        className="btn btn-primary sm:mt-[2.2rem]"
      >
        {saving ? "Saving…" : "Add skill"}
      </button>
    </form>
  );
}
