import WavingFlag from "@/components/flags/WavingFlag";
import { flagFor } from "@/lib/flags";

/** One ripple when the surrounding `group` link is hovered or focused. */
const RIPPLE = [
  "group-hover:[&_.flag-strip]:[animation:flag-wave_900ms_ease-in-out_calc(var(--i)*45ms)_1]",
  "group-focus-visible:[&_.flag-strip]:[animation:flag-wave_900ms_ease-in-out_calc(var(--i)*45ms)_1]",
].join(" ");

/** The flag of a project's initial, for use inside a `group` link. */
export default function ProjectFlag({
  title,
  className,
}: {
  title: string;
  className: string;
}) {
  return (
    <div className={`relative z-10 shrink-0 ${RIPPLE} ${className}`}>
      <WavingFlag letter={flagFor(title)} />
    </div>
  );
}
