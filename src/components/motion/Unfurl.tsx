"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

interface UnfurlProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Opens its content from the hoist side, once, as it scrolls into view.
 * For pictures only: text should never wait for an animation.
 */
export default function Unfurl({ children, className }: UnfurlProps) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // Already on screen at load: leave it alone
        if (ref.current!.getBoundingClientRect().top < innerHeight * 0.85)
          return;
        gsap.fromTo(
          ref.current,
          { clipPath: "inset(0% 100% 0% 0%)" },
          {
            clipPath: "inset(0% 0% 0% 0%)",
            duration: 0.9,
            ease: "power3.inOut",
            clearProps: "clipPath",
            scrollTrigger: { trigger: ref.current, start: "top 85%", once: true },
          }
        );
      });
    },
    { scope: ref }
  );

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
