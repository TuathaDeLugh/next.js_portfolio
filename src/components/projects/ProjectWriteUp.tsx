import { isHtml, tidyRichText } from "@/lib/text";

/** On wide screens headings sit in a column of their own, beside their text. */
const SIDE_HEADINGS = [
  "xl:grid xl:max-w-none xl:grid-cols-[repeat(9,minmax(0,1fr))] xl:items-baseline xl:gap-x-8 xl:gap-y-4",
  "xl:[&>*]:col-start-4 xl:[&>*]:col-end-[-1] xl:[&>*]:mt-0 xl:[&>*]:max-w-text",
  "xl:[&>:is(h1,h2,h3,h4)]:col-start-1 xl:[&>:is(h1,h2,h3,h4)]:col-end-4 xl:[&>:is(h1,h2,h3,h4)]:mt-0",
  "xl:[&>*+:is(h1,h2,h3,h4)]:mt-12 xl:[&>*+:is(h1,h2,h3,h4)+*]:mt-12",
].join(" ");

/** The admin's text: HTML from the editor, or plain text from older entries. */
export default function ProjectWriteUp({ summary }: { summary: string }) {
  const html = isHtml(summary)
    ? // The page already has its h1
      tidyRichText(summary).replace(/<(\/?)h1\b/gi, "<$1h2")
    : null;
  return (
    <>
      <h2 className="sr-only">About this project</h2>
      {html ? (
        <div
          className={`rich [overflow-wrap:anywhere] ${SIDE_HEADINGS}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <div className={`rich ${SIDE_HEADINGS}`}>
          <p className="whitespace-pre-line [overflow-wrap:anywhere]">
            {summary}
          </p>
        </div>
      )}
    </>
  );
}
