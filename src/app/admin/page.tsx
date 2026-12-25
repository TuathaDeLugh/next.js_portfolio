import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/server/auth";

export default async function AdminPage() {
  const session = await getServerSession(authOptions);
  redirect(session ? "/admin/dashboard" : "/login");
}
