"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { FiExternalLink, FiLogOut, FiMenu, FiX } from "react-icons/fi";
import Flag from "@/components/flags/Flag";
import ThemeToggle from "@/components/ui/ThemeToggle";

const items = [
  { label: "Dashboard", href: "/admin/dashboard", flag: "D" },
  { label: "Projects", href: "/admin/project", flag: "P" },
  { label: "Content", href: "/admin/content", flag: "C" },
  { label: "Messages", href: "/admin/contact", flag: "M" },
] as const;

const rowClass =
  "flex min-h-12 w-full cursor-pointer items-center gap-4 px-3 text-left font-medium hover:bg-ink/10";

function Brand() {
  return (
    <Link
      href="/admin/dashboard"
      className="flex min-h-11 items-center gap-3 font-semibold"
    >
      <span className="flex">
        <Flag letter="U" className="size-7" />
        <Flag letter="S" className="size-7" />
      </span>
      Admin
    </Link>
  );
}

function Menu({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      <nav aria-label="Admin">
        <ul className="space-y-1">
          {items.map(({ label, href, flag }) => {
            const current = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={onNavigate}
                  aria-current={current ? "page" : undefined}
                  className={`${rowClass} aria-[current=page]:bg-ink aria-[current=page]:text-ground`}
                >
                  <Flag letter={flag} className="size-6" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="mt-auto space-y-1 pt-8">
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className={rowClass}
        >
          <FiExternalLink size={20} className="mx-0.5" aria-hidden />
          View site
        </a>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className={rowClass}
        >
          <FiLogOut size={20} className="mx-0.5" aria-hidden />
          Log out
        </button>
      </div>
    </>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status } = useSession();
  const menu = useRef<HTMLDialogElement>(null);
  const closeMenu = () => menu.current?.close();

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
  }, [status, router]);

  useEffect(() => menu.current?.close(), [pathname]);

  // The sidebar replaces the menu on wide screens, so an open one must not linger
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const close = () => wide.matches && menu.current?.close();
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  return (
    <div className="lg:flex">
      <a
        href="#main"
        className="btn btn-primary !fixed left-5 top-2 z-50 -translate-y-20 focus:translate-y-0"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-line p-4 lg:flex">
        <div className="mb-6 flex items-center justify-between pl-3">
          <Brand />
          <ThemeToggle />
        </div>
        <Menu />
      </aside>

      <header className="sticky top-0 z-40 border-b border-line bg-ground lg:hidden">
        <div className="flex h-16 items-center justify-between px-5 sm:px-8">
          <Brand />
          <div className="-mr-3 flex">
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
      </header>

      <dialog
        ref={menu}
        aria-label="Menu"
        className="m-0 h-dvh max-h-none w-full max-w-none bg-ground text-ink"
      >
        <div className="flex min-h-full flex-col px-5 pb-8 sm:px-8">
          <div className="mb-4 flex h-16 items-center justify-between">
            <span className="font-semibold">Admin</span>
            <button
              type="button"
              aria-label="Close menu"
              onClick={closeMenu}
              className="-mr-3 grid size-11 cursor-pointer place-items-center"
            >
              <FiX size={24} aria-hidden />
            </button>
          </div>
          <Menu onNavigate={closeMenu} />
        </div>
      </dialog>

      <main
        id="main"
        tabIndex={-1}
        className="min-w-0 flex-1 px-5 pb-20 pt-8 outline-none sm:px-8 lg:px-12 lg:pt-10"
      >
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
