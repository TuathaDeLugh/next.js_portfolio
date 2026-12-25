import { IEmail } from "@/types";
import Email from "@/server/models/mail";
import { read } from "./read";

export async function getMessages(): Promise<IEmail[]> {
  const docs = await read<IEmail[]>("messages", () =>
    Email.find().sort({ createdAt: -1 }).lean()
  );
  return docs ?? [];
}

export function getMessageById(id: string): Promise<IEmail | null> {
  return read<IEmail>("message", () => Email.findById(id).lean());
}
