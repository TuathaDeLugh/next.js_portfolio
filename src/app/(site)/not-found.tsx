import type { Metadata } from "next";
import MissingPage from "@/components/layout/MissingPage";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return <MissingPage className="min-h-[calc(100svh-9rem)]" />;
}
