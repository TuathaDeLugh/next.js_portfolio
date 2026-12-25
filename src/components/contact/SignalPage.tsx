import Flag from "@/components/flags/Flag";

interface SignalPageProps {
  letter: string;
  title: string;
  children: React.ReactNode;
  /** Set the minimum height here: it depends on whether there is a header. */
  className: string;
}

/** Half flag, half message. For pages where something went wrong. */
export default function SignalPage({
  letter,
  title,
  children,
  className,
}: SignalPageProps) {
  return (
    <div
      className={`grid grid-rows-[38svh_1fr] md:grid-cols-2 md:grid-rows-1 ${className}`}
    >
      <div className="relative">
        <Flag letter={letter} stretch className="absolute inset-0 size-full" />
      </div>
      <div className="flex flex-col justify-center px-5 py-14 sm:px-8 lg:px-16">
        <h1 className="hull text-title">{title}</h1>
        {children}
      </div>
    </div>
  );
}
