import { ViewTransition } from "react";

/** Wrap every public page in this so it fades when the route changes. */
export default function PageFade({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      {children}
    </ViewTransition>
  );
}
