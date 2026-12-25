import type { Metadata } from "next";
import DeleteButton from "@/components/admin/DeleteButton";
import PageHeader from "@/components/admin/PageHeader";
import { formatDay } from "@/lib/dates";
import { getMessageById } from "@/server/queries/messages";

export const metadata: Metadata = { title: "Message" };

const back = { href: "/admin/contact", label: "All messages" };

/** The address comes from a public form, so it is encoded before use in a link. */
const mailto = (email: string, subject?: string) => {
  const address = `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}`;
  if (!subject) return address;
  const reply = /^re:/i.test(subject) ? subject : `Re: ${subject}`;
  return `${address}?subject=${encodeURIComponent(reply)}`;
};

export default async function MessagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const message = await getMessageById(id);

  if (!message) {
    return (
      <PageHeader
        title="Message not found"
        description="It may have been deleted, or the database could not be reached. Go back to the list and try again."
        back={back}
      />
    );
  }

  const { fullname, email, subject, details, createdAt } = message;
  const sender = fullname || "No name";

  return (
    <article className="max-w-3xl [overflow-wrap:anywhere]">
      <PageHeader title={subject || "No subject"} back={back} />

      <div className="bg-surface">
        <div className="flex items-start gap-4 border-b border-line py-5 pl-5 pr-2">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{sender}</p>
            <a href={mailto(email)} className="link inline-block py-1">
              {email}
            </a>
            <p className="text-small text-soft">{formatDay(createdAt)}</p>
          </div>
          <DeleteButton
            resource="email"
            id={id}
            what={`the message from ${sender}`}
            redirectTo="/admin/contact"
            className="-mt-2 shrink-0"
          />
        </div>
        <p className="max-w-text whitespace-pre-wrap px-5 py-6">{details}</p>
      </div>

      <a href={mailto(email, subject)} className="btn btn-primary mt-6">
        Reply by email
      </a>
    </article>
  );
}
