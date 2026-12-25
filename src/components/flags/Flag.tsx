import { FLAGS } from "@/lib/flags";

interface FlagProps {
  letter: string;
  className?: string;
  /** Read out by screen readers. Leave it out when nearby text says the same. */
  label?: string;
  /** Let the artwork stretch to fill its box. */
  stretch?: boolean;
}

/** One still signal flag. Size it with className. */
export default function Flag({
  letter,
  className = "size-10",
  label,
  stretch = false,
}: FlagProps) {
  const flag = FLAGS[letter];
  if (!flag) return null;
  return (
    <svg
      viewBox="0 0 60 60"
      preserveAspectRatio={stretch ? "none" : undefined}
      className={`block shrink-0 ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: flag.art }}
    />
  );
}
