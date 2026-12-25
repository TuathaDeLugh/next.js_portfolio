"use client";

import { useLayoutEffect } from "react";
import { FiMoon, FiSun } from "react-icons/fi";

const KEY = "portfolio_theme";

/** Runs before first paint so the page never flashes the wrong theme. */
export function ThemeScript() {
  const script = `(function(){try{var q=matchMedia("(prefers-color-scheme: dark)"),r=document.documentElement;function a(){var s=localStorage.getItem("${KEY}");r.classList.toggle("dark",s==="dark"||(s!=="light"&&q.matches))}a();q.addEventListener("change",a)}catch(e){}})()`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}

/** Error pages are built in the browser, where the script above never runs. */
export function ThemeSync() {
  useLayoutEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(KEY);
    } catch {
      // Storage blocked: follow the device
    }
    const deviceDark = matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle(
      "dark",
      stored === "dark" || (stored !== "light" && deviceDark)
    );
  }, []);
  return null;
}

/** Follows the device until the visitor picks a side. */
export default function ThemeToggle({ className = "" }: { className?: string }) {
  const toggle = () => {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem(KEY, dark ? "dark" : "light");
    } catch {
      // Private browsing: the choice lasts for this page only
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className={`grid size-11 cursor-pointer place-items-center text-ink ${className}`}
    >
      <span className="sr-only dark:hidden">Switch to dark theme</span>
      <span className="sr-only hidden dark:block">Switch to light theme</span>
      <FiMoon size={20} className="dark:hidden" aria-hidden />
      <FiSun size={20} className="hidden dark:block" aria-hidden />
    </button>
  );
}
