"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import Flag from "@/components/flags/Flag";
import { nav } from "@/lib/site";

/** How long to hold the flag up for a page that is slow to arrive. */
const PATIENCE = 4000;

type Phase = "idle" | "rising" | "covered" | "leaving";

type Navigate = (href: string, flag?: string) => boolean;

const TransitionContext = createContext<Navigate>(() => false);

/** Returns false when the browser should follow the link normally. */
export const usePageTransition = () => useContext(TransitionContext);

const flagForPath = (path: string) =>
  nav.find((item) => item.href !== "/" && path.startsWith(item.href))?.flag ??
  "U";

/**
 * Hoists the next page's flag over the screen, swaps the route behind it, then
 * carries the flag off the top.
 */
export function PageTransitionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const overlay = useRef<HTMLDivElement>(null);
  const rise = useRef<gsap.core.Tween>(null);
  const [letter, setLetter] = useState("U");
  const [phase, setPhase] = useState<Phase>("idle");
  const [isPending, startTransition] = useTransition();

  const navigate = useCallback<Navigate>(
    (href, flag) => {
      const path = href.split(/[?#]/)[0];
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced || !overlay.current || path === pathname) return false;
      // The new page is already showing, so let the link work by itself
      if (phase === "leaving") return false;
      if (phase !== "idle") return true;

      setLetter(flag ?? flagForPath(path));
      setPhase("rising");
      router.prefetch(href);
      rise.current = gsap.fromTo(
        overlay.current,
        { yPercent: 100, autoAlpha: 1 },
        {
          yPercent: 0,
          duration: 0.4,
          ease: "power3.inOut",
          onComplete: () => {
            startTransition(() => router.push(href));
            setPhase("covered");
          },
        }
      );
      return true;
    },
    [pathname, phase, router]
  );

  // Back or forward while the flag is rising wins over the link
  useEffect(() => {
    if (phase !== "rising") return;
    const cancel = () => {
      rise.current?.kill();
      gsap.set(overlay.current, { autoAlpha: 0 });
      setPhase("idle");
    };
    window.addEventListener("popstate", cancel);
    return () => window.removeEventListener("popstate", cancel);
  }, [phase]);

  useEffect(() => {
    if (phase !== "covered") return;
    const timer = setTimeout(
      () => setPhase("leaving"),
      isPending ? PATIENCE : 0
    );
    return () => clearTimeout(timer);
  }, [phase, isPending]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const exit = gsap.to(overlay.current, {
      yPercent: -100,
      duration: 0.5,
      ease: "power3.inOut",
      onComplete: () => {
        gsap.set(overlay.current, { autoAlpha: 0 });
        setPhase("idle");
      },
    });
    return () => {
      exit.kill();
    };
  }, [phase]);

  return (
    <TransitionContext.Provider value={navigate}>
      {children}
      <div
        ref={overlay}
        aria-hidden
        className="invisible fixed inset-0 z-[100] bg-flag-blue"
      >
        <Flag letter={letter} stretch className="size-full" />
      </div>
    </TransitionContext.Provider>
  );
}
