interface StatusPageProps {
  title: string;
  children: React.ReactNode;
  /** Set the minimum height here: it depends on whether there is a header. */
  className: string;
}

/** For pages where something went wrong. */
export default function StatusPage({
  title,
  children,
  className,
}: StatusPageProps) {
  return (
    <div className={`wrap flex flex-col justify-center py-16 ${className}`}>
      <h1 className="heading text-title">{title}</h1>
      {children}
    </div>
  );
}
