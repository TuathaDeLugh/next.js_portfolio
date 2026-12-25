"use client";

import { useEffect, useState, type Ref } from "react";
import dynamic from "next/dynamic";
import type ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";

const Quill = dynamic(
  async () => {
    const { default: Editor } = await import("react-quill-new");
    return function LoadedQuill({
      editorRef,
      ...props
    }: ReactQuill.ReactQuillProps & { editorRef: Ref<ReactQuill> }) {
      return <Editor ref={editorRef} {...props} />;
    };
  },
  {
    ssr: false,
    loading: () => <p className="min-h-80 p-4 text-soft">Loading editor…</p>,
  }
);

const modules = {
  toolbar: [
    ["bold", "italic", "underline", "link"],
    [{ header: 2 }, { header: 3 }],
    [{ list: "bullet" }, { list: "ordered" }],
    ["blockquote", "code-block", "clean"],
  ],
  keyboard: {
    // Tab moves to the next field, so keyboard users are never stuck in here
    bindings: { tab: null, indent: null, outdent: null },
  },
};

const BUTTON_NAMES: Record<string, string> = {
  ".ql-bold": "Bold",
  ".ql-italic": "Italic",
  ".ql-underline": "Underline",
  ".ql-link": "Link",
  '.ql-header[value="2"]': "Large heading",
  '.ql-header[value="3"]': "Small heading",
  '.ql-list[value="bullet"]': "Bulleted list",
  '.ql-list[value="ordered"]': "Numbered list",
  ".ql-blockquote": "Quote",
  ".ql-code-block": "Code",
  ".ql-clean": "Clear formatting",
};

/** Quill ships its own light theme; this puts it on our tokens. */
const css = `
.rich-editor .ql-toolbar.ql-snow { display: flex; flex-wrap: wrap; column-gap: 0.75rem; padding: 0.25rem; border: 0; border-bottom: 1px solid rgb(var(--line)); background: rgb(var(--surface)); font: inherit; }
.rich-editor .ql-toolbar.ql-snow::after { display: none; }
.rich-editor .ql-toolbar.ql-snow .ql-formats { display: flex; margin: 0; }
.rich-editor .ql-toolbar.ql-snow button { float: none; width: 2.75rem; height: 2.75rem; padding: 0.75rem; color: rgb(var(--ink)); }
.rich-editor .ql-toolbar.ql-snow button.ql-active { background: rgb(var(--ink)); color: rgb(var(--ground)); }
.rich-editor .ql-toolbar button :is(.ql-stroke, .ql-stroke-miter) { stroke: currentColor !important; }
.rich-editor .ql-toolbar button .ql-fill { fill: currentColor !important; }
.rich-editor .ql-toolbar button:focus-visible { outline-offset: -3px; }
@media (hover: hover) { .rich-editor .ql-toolbar.ql-snow button:hover:not(.ql-active) { background: rgb(var(--ink) / 0.1); } }
@media (min-width: 1024px) { .rich-editor .ql-toolbar.ql-snow { position: sticky; top: 0; z-index: 2; } }
.rich-editor .ql-container.ql-snow { height: auto; border: 0; font: inherit; }
.rich-editor .ql-editor { min-height: 16rem; padding: 1rem; line-height: inherit; overflow: visible; overflow-wrap: anywhere; }
.rich-editor .ql-editor:focus-visible { outline: 3px solid rgb(var(--action)); outline-offset: 0; }
.rich-editor .ql-editor > * + * { margin-top: 0.75em; }
.rich-editor .ql-editor :is(ol, ul) { padding-left: 0; }
.rich-editor .ql-snow .ql-editor :is(h1, h2, h3, h4) { font-stretch: 118%; font-weight: 700; font-size: 1.125rem; line-height: 1.3; }
.rich-editor .ql-snow .ql-editor :is(h1, h2) { font-size: 1.375rem; }
.rich-editor .ql-snow .ql-editor a { color: inherit; text-decoration: underline rgb(var(--action)) 2px; text-underline-offset: 4px; }
.rich-editor .ql-snow .ql-editor blockquote { margin-bottom: 0; border-left: 4px solid rgb(var(--line)); }
.rich-editor .ql-snow .ql-editor .ql-code-block-container { padding: 1rem; border-radius: 0; background: rgb(var(--ground)); color: rgb(var(--ink)); }
.rich-editor .ql-snow .ql-tooltip { left: 1rem !important; z-index: 3; max-width: calc(100% - 2rem); padding: 0.5rem 1rem; border: 2px solid rgb(var(--ink)); background: rgb(var(--surface)); box-shadow: none; color: rgb(var(--ink)); white-space: normal; }
.rich-editor .ql-snow .ql-tooltip a { color: inherit; line-height: 2.75rem; text-decoration: underline; }
.rich-editor .ql-snow .ql-tooltip a.ql-preview { max-width: 100%; }
.rich-editor .ql-snow .ql-tooltip input[type=text] { width: 12rem; max-width: 100%; height: 2.75rem; border: 0; border-bottom: 2px solid rgb(var(--ink)); background: rgb(var(--ground)); color: inherit; font: inherit; }
`;

interface RichTextEditorProps {
  id: string;
  label: string;
  hint?: string;
  error?: string | false;
  /** Read once, when the editor opens. */
  defaultValue: string;
  /** Called only for changes the person makes, with "" when nothing is left. */
  onChange: (html: string) => void;
  onBlur?: () => void;
}

export default function RichTextEditor({
  id,
  label,
  hint,
  error,
  defaultValue,
  onChange,
  onBlur,
}: RichTextEditorProps) {
  const [quill, setQuill] = useState<ReactQuill | null>(null);

  // Quill builds its own elements, so their names are set from outside
  useEffect(() => {
    if (!quill) return;
    const { root, container } = quill.getEditor();
    const describedBy = [hint && `${id}-hint`, error && `${id}-error`]
      .filter(Boolean)
      .join(" ");
    root.id = id;
    root.setAttribute("role", "textbox");
    root.setAttribute("aria-multiline", "true");
    root.setAttribute("aria-required", "true");
    root.setAttribute("aria-labelledby", `${id}-label`);
    root.setAttribute("aria-describedby", describedBy);
    root.setAttribute("aria-invalid", String(Boolean(error)));

    const toolbar = container.parentElement?.querySelector(".ql-toolbar");
    toolbar?.setAttribute("aria-label", "Text formatting");
    for (const [selector, name] of Object.entries(BUTTON_NAMES)) {
      const button = toolbar?.querySelector<HTMLElement>(selector);
      button?.setAttribute("aria-label", name);
      button?.setAttribute("title", name);
    }

    const popup = container.querySelector(".ql-tooltip");
    const address = popup?.querySelector("input");
    address?.setAttribute("aria-label", "Link address");
    address?.setAttribute("data-link", "https://example.com");
    // Quill makes these from <a> without href, which the keyboard can't reach
    const actions = popup?.querySelectorAll<HTMLElement>(".ql-action, .ql-remove");
    const press = (event: Event) => {
      const { key } = event as KeyboardEvent;
      if (key !== "Enter" && key !== " ") return;
      event.preventDefault();
      (event.currentTarget as HTMLElement).click();
    };
    actions?.forEach((action) => {
      action.setAttribute("role", "button");
      action.tabIndex = 0;
      action.addEventListener("keydown", press);
    });
    return () =>
      actions?.forEach((action) => action.removeEventListener("keydown", press));
  }, [quill, id, hint, error]);

  return (
    <div>
      <style href="rich-editor" precedence="high">
        {css}
      </style>
      <span
        id={`${id}-label`}
        onClick={() => quill?.focus()}
        className="mb-2 block font-semibold"
      >
        {label}
      </span>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 mb-2 text-small text-soft">
          {hint}
        </p>
      )}
      <div
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) onBlur?.();
        }}
        className={`rich-editor border-b-2 bg-surface ${
          error ? "border-danger" : "border-ink/50"
        }`}
      >
        <Quill
          editorRef={setQuill}
          defaultValue={defaultValue}
          modules={modules}
          onChange={(html, _delta, source, editor) => {
            if (source !== "user") return;
            // Quill turns every space into &nbsp;, which would stop lines wrapping
            onChange(
              editor.getText().trim() ? html.replace(/&nbsp;/g, " ") : ""
            );
          }}
        />
      </div>
      <div aria-live="polite">
        {error && (
          <p
            id={`${id}-error`}
            className="mt-2 text-small font-medium text-danger"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
