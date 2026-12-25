import Link from "next/link";

interface PageHeaderProps {
  title: string;
  description?: string;
  back?: { href: string; label: string };
  /** Usually one primary button. */
  children?: React.ReactNode;
}

export default function PageHeader({
  title,
  description,
  back,
  children,
}: PageHeaderProps) {
  return (
    <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {back && (
          <Link href={back.href} className="link mb-3 inline-block py-1 text-small">
            {back.label}
          </Link>
        )}
        <h1 className="heading text-heading">{title}</h1>
        {description && <p className="mt-1 text-soft">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-3">{children}</div>}
    </div>
  );
}
