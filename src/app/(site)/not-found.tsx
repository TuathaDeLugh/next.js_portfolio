import type { Metadata } from "next";
import MissingPage from "@/components/contact/MissingPage";
import TransitionLink from "@/components/motion/TransitionLink";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <MissingPage Link={TransitionLink} className="min-h-[calc(100svh-4rem)]" />
  );
}
