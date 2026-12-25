const EMOJI =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{231A}-\u{23F3}\u{FE0F}\u{200D}]/gu;

/** Rich text to a single line of plain text. */
export function stripHtml(input?: string): string {
  if (!input) return "";
  return input
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(EMOJI, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncateText(text: string, maxLength = 220): string {
  const cleaned = stripHtml(text);
  if (cleaned.length <= maxLength) return cleaned;
  const cut = cleaned.slice(0, maxLength);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:]$/, "")}…`;
}

export const isHtml = (text?: string): boolean =>
  /<[a-z][\s\S]*>/i.test(text ?? "");

/** Drops emoji bullets and the empty paragraphs the editor leaves behind. */
export function tidyRichText(html: string): string {
  return html
    .replace(EMOJI, "")
    .replace(/<p>(\s|&nbsp;|<br\s*\/?>)*<\/p>/g, "");
}
