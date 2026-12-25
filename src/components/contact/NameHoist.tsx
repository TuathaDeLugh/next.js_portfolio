import type { CSSProperties } from "react";
import Hoist from "@/components/flags/Hoist";

const MAX = 25;

/** Accents have no flags of their own, so É flies as E. */
const toFlagWords = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .slice(0, MAX)
    .split(/[^A-Za-z]+/)
    .filter(Boolean);

/**
 * The visitor's name in flags, one word per line. The box never changes size:
 * the flags scale to fit it, so nothing around them moves. Decorative.
 */
export default function NameHoist({ name }: { name: string }) {
  const typed = name.trim();
  const own = toFlagWords(typed);
  const words = own.length ? own : ["Your", "name"];
  const size = {
    "--rows": words.length,
    "--cols": Math.max(...words.map((word) => word.length)),
  } as CSSProperties;

  return (
    <div aria-hidden>
      <div className="flex h-28 items-end [container-type:size] sm:h-36 lg:h-44">
        <div style={size}>
          {words.map((word, i) => (
            <Hoist
              key={i}
              text={word}
              className="!flex-nowrap"
              flagClassName="size-[min(5.5rem,100cqh/var(--rows),100cqw/var(--cols))]"
            />
          ))}
        </div>
      </div>
      <p className="mt-4 min-h-[2lh] text-small text-soft">
        {!typed && "These flags say “your name”. They change as you type it."}
        {typed && own.length > 0 && "Your name in signal flags."}
        {typed && !own.length && "Signal flags only cover the letters A to Z."}
      </p>
    </div>
  );
}
