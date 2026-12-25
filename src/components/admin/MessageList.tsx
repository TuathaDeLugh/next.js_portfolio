import Link from "next/link";
import DeleteButton from "@/components/admin/DeleteButton";
import { formatDay } from "@/lib/dates";
import { truncateText } from "@/lib/text";
import type { IEmail } from "@/types";

interface MessageListProps {
  messages: IEmail[];
  /** Adds the start of each message and a delete button. */
  detailed?: boolean;
}

/** Each row opens its message. */
export default function MessageList({
  messages,
  detailed = false,
}: MessageListProps) {
  if (messages.length === 0) {
    return (
      <div className="bg-surface px-5 py-8">
        <p className="font-semibold">No messages yet</p>
        <p className="mt-1 max-w-text text-soft">
          When someone uses the form on the contact page, their message appears
          here.
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-line bg-surface">
      {messages.map(({ _id, fullname, subject, details, createdAt }) => (
        <li key={_id} className="relative flex hover:bg-ink/5">
          <div className="grid min-w-0 flex-1 gap-x-6 gap-y-1 px-5 py-4 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_10rem] md:items-baseline">
            <p className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">
              {fullname || "No name"}
            </p>
            <div className="min-w-0">
              <Link
                href={`/admin/contact/${_id}`}
                className="line-clamp-2 [overflow-wrap:anywhere] after:absolute after:inset-0"
              >
                {subject || "No subject"}
              </Link>
              {detailed && (
                <p className="mt-1 line-clamp-2 text-small text-soft [overflow-wrap:anywhere]">
                  {truncateText(details ?? "", 180)}
                </p>
              )}
            </div>
            <p className="text-small text-soft md:text-right">
              {formatDay(createdAt)}
            </p>
          </div>
          {detailed && (
            <DeleteButton
              resource="email"
              id={_id}
              what={`the message from ${fullname || "an unnamed sender"}`}
              className="relative mr-2 mt-1.5 shrink-0"
            />
          )}
        </li>
      ))}
    </ul>
  );
}
