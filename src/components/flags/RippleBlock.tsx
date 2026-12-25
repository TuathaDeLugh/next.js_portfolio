"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const POINTS = 32;
const SWELL = 18;

/** The cloth outline: a sine wave along the top, straight everywhere else. */
const outline = (progress: number, offset: number) => {
  const height = SWELL * (1 - progress);
  const top = Array.from({ length: POINTS + 1 }, (_, i) => {
    const t = i / POINTS;
    const y =
      SWELL + Math.sin((t + offset) * Math.PI * 2 - progress * 9) * height;
    return `${(t * 100).toFixed(2)}% ${y.toFixed(2)}px`;
  });
  return `polygon(${top.join(",")},100% 100%,0% 100%)`;
};

interface RippleBlockProps {
  /** Tailwind background class for the cloth, e.g. "bg-flag-yellow". */
  cloth: string;
  /** Wavelengths already drawn to the left, so the wave carries across blocks. */
  offset?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * A block of flag cloth whose top edge ripples while it scrolls into view and
 * settles flat as it arrives. The ripple follows the scroll position.
 */
export default function RippleBlock({
  cloth,
  offset = 0,
  className = "",
  children,
}: RippleBlockProps) {
  const ref = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const wave = { progress: 0 };
        const draw = () => {
          sheet.current!.style.clipPath = outline(wave.progress, offset);
        };
        draw();
        gsap.to(wave, {
          progress: 1,
          ease: "none",
          onUpdate: draw,
          scrollTrigger: {
            trigger: ref.current,
            start: "top bottom",
            // Clamped, so tall windows that can't scroll that far still settle
            end: "clamp(top 25%)",
            scrub: 0.6,
          },
        });
        return () => sheet.current?.style.removeProperty("clip-path");
      });
    },
    { scope: ref }
  );

  return (
    <div ref={ref} className={`relative ${className}`}>
      <div
        ref={sheet}
        aria-hidden
        className={`absolute inset-x-0 ${cloth}`}
        // Reaches under the next block, whose edge dips while it ripples
        style={{ top: -SWELL, bottom: -SWELL }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}
