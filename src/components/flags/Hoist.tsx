import { isFlagLetter } from "@/lib/flags";
import Flag from "./Flag";

interface HoistProps {
  text: string;
  className?: string;
  flagClassName?: string;
}

/**
 * Spells text in signal flags. Lines break between words where they can.
 * Characters other than A to Z are left out.
 */
export default function Hoist({
  text,
  className = "",
  flagClassName = "size-10",
}: HoistProps) {
  const words = text
    .toUpperCase()
    .split(/\s+/)
    .map((word) => [...word].filter(isFlagLetter))
    .filter((letters) => letters.length > 0);
  return (
    <div
      role="img"
      aria-label={`${text} in signal flags`}
      className={`flex flex-wrap gap-x-3 gap-y-1 ${className}`}
    >
      {words.map((letters, i) => (
        <span key={i} className="flex [flex-wrap:inherit]">
          {letters.map((letter, j) => (
            <Flag key={j} letter={letter} className={flagClassName} />
          ))}
        </span>
      ))}
    </div>
  );
}
