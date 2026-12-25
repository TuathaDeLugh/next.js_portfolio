"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { FiMenu, FiX } from "react-icons/fi";
import Flag from "@/components/flags/Flag";
import TransitionLink from "@/components/motion/TransitionLink";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { nav, site } from "@/lib/site";

export default function Header() {
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const isCurrent = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  // The new page is in place behind the transition, so the menu can go
  useEffect(() => menu.current?.close(), [pathname]);

  return (
    <header className="sticky top-0 z-40 bg-ground">
      <a
        href="#main"
        className="btn btn-primary !absolute left-5 top-2 z-10 -translate-y-20 focus:translate-y-0"
      >
        Skip to content
      </a>
      <div className="wrap flex h-16 items-center justify-between gap-6">
        <TransitionLink
          href="/"
          className="flex items-center gap-3 text-body font-semibold"
        >
          <span className="flex">
            <Flag letter="U" className="size-7" />
            <Flag letter="S" className="size-7" />
          </span>
          {site.name}
        </TransitionLink>

        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {nav.slice(1).map(({ label, href }) => (
            <TransitionLink
              key={href}
              href={href}
              aria-current={isCurrent(href) ? "page" : undefined}
              className="group relative py-3 font-medium"
            >
              {label}
              <span
                aria-hidden
                className="absolute inset-x-0 bottom-2 h-[3px] origin-left scale-x-0 bg-action transition-transform duration-300 ease-out group-hover:scale-x-100 group-aria-[current=page]:scale-x-100"
              />
            </TransitionLink>
          ))}
          <a
            href={site.resume}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative py-3 font-medium"
          >
            Résumé
            <span
              aria-hidden
              className="absolute inset-x-0 bottom-2 h-[3px] origin-left scale-x-0 bg-action transition-transform duration-300 ease-out group-hover:scale-x-100"
            />
          </a>
          <ThemeToggle className="-mr-3" />
        </nav>

        <div className="-mr-3 flex md:hidden">
          <ThemeToggle />
          <button
            type="button"
            aria-label="Open menu"
            aria-haspopup="dialog"
            onClick={() => menu.current?.showModal()}
            className="grid size-11 cursor-pointer place-items-center"
          >
            <FiMenu size={22} aria-hidden />
          </button>
        </div>
      </div>

      <dialog
        ref={menu}
        aria-label="Menu"
        className="m-0 h-dvh max-h-none w-full max-w-none bg-ground text-ink"
      >
        <div className="flex min-h-full flex-col px-5 pb-8">
          <div className="flex h-16 items-center justify-between">
            <span className="font-semibold">{site.name}</span>
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => menu.current?.close()}
              className="-mr-3 grid size-11 cursor-pointer place-items-center"
            >
              <FiX size={24} aria-hidden />
            </button>
          </div>
          <nav aria-label="Mobile" className="mt-4 flex flex-col">
            {nav.map(({ label, href, flag }) => (
              <TransitionLink
                key={href}
                href={href}
                aria-current={isCurrent(href) ? "page" : undefined}
                onClick={() => {
                  // A modal dialog sits above the transition flag, so close first
                  menu.current?.close();
                }}
                className="hull flex items-center gap-5 py-3 text-title aria-[current=page]:underline aria-[current=page]:decoration-action aria-[current=page]:decoration-4 aria-[current=page]:underline-offset-8"
              >
                <Flag letter={flag} className="size-14" />
                {label}
              </TransitionLink>
            ))}
          </nav>
          <div className="mt-auto flex flex-wrap gap-x-6 gap-y-3 pt-8">
            <a
              href={site.resume}
              target="_blank"
              rel="noopener noreferrer"
              className="link"
            >
              Résumé
            </a>
            <a href={`mailto:${site.email}`} className="link">
              {site.email}
            </a>
          </div>
        </div>
      </dialog>
    </header>
  );
}
