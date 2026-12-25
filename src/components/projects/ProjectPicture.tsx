import { ViewTransition } from "react";

/** Gives a project's picture one identity on every page, so it travels between them. */
export default function ProjectPicture({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  return (
    <ViewTransition name={`project-${id}`} share="picture" default="none">
      {children}
    </ViewTransition>
  );
}
