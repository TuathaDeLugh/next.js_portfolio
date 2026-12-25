"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { usePageTransition } from "./PageTransition";

interface TransitionLinkProps extends Omit<ComponentProps<typeof Link>, "href"> {
  href: string;
  /** Flag to fly during the transition. Defaults to the destination's own. */
  flag?: string;
}

/** Use for every link between public pages. Plain <a> for other sites. */
export default function TransitionLink({
  href,
  flag,
  ...rest
}: TransitionLinkProps) {
  const navigate = usePageTransition();
  return (
    <Link
      href={href}
      onNavigate={(event) => {
        if (navigate(href, flag)) event.preventDefault();
      }}
      {...rest}
    />
  );
}
