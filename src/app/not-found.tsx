import type { Metadata } from "next";
import Link from "next/link";
import MissingPage from "@/components/contact/MissingPage";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main>
      <MissingPage Link={Link} className="min-h-svh" />
    </main>
  );
}
