import type { CSSProperties } from "react";
import { flagDataUri } from "@/lib/flags";

const STRIPS = 20;

interface WavingFlagProps {
  letter: string;
  className?: string;
  /** "always" ripples continuously, "gust" ripples once, "still" waits. */
  wind?: "still" | "gust" | "always";
}

/**
 * A flag cut into vertical strips so it can ripple like cloth. Decorative:
 * always give the meaning in text nearby. Fills its container by default.
 */
export default function WavingFlag({
  letter,
  className = "size-full",
  wind = "still",
}: WavingFlagProps) {
  const windClass = { still: "", gust: "flag-gust", always: "flag-waving" }[
    wind
  ];
  return (
    <div
      aria-hidden
      className={`relative ${windClass} ${className}`}
      style={{ "--art": flagDataUri(letter) } as CSSProperties}
    >
      {Array.from({ length: STRIPS }, (_, i) => {
        const across = i / (STRIPS - 1);
        // Strips overlap by a pixel to hide the seams, so the artwork is sized
        // and placed from the width without that pixel.
        const overlap = i === STRIPS - 1 ? 0 : 1;
        return (
          <span
            key={i}
            className="flag-strip absolute inset-y-0"
            style={
              {
                "--i": i,
                "--amp": `${across * 5}%`,
                left: `${(i * 100) / STRIPS}%`,
                width: `calc(${100 / STRIPS}% + ${overlap}px)`,
                backgroundImage: "var(--art)",
                backgroundRepeat: "no-repeat",
                backgroundSize: `calc((100% - ${overlap}px) * ${STRIPS}) 100%`,
                backgroundPosition: `calc(${across * 100}% - ${across * overlap}px) 0`,
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
