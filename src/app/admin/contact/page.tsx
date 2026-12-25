import type { Metadata } from "next";
import MessageList from "@/components/admin/MessageList";
import PageHeader from "@/components/admin/PageHeader";
import { getMessages } from "@/server/queries/messages";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage() {
  const messages = await getMessages();
  return (
    <>
      <PageHeader
        title="Messages"
        description="Sent from the contact page, newest first."
      />
      <MessageList messages={messages} detailed />
    </>
  );
}
