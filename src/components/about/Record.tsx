interface RecordProps {
  heading: string;
  children: React.ReactNode;
}

/** A headed list whose rows share one column line down the page. */
export function RecordList({ heading, children }: RecordProps) {
  return (
    <section>
      <h2 className="heading text-heading">{heading}</h2>
      <dl className="mt-6 border-b border-line">{children}</dl>
    </section>
  );
}

interface RecordRowProps {
  term: string;
  children: React.ReactNode;
}

export function RecordRow({ term, children }: RecordRowProps) {
  return (
    <div className="grid gap-x-8 gap-y-2 border-t border-line py-7 md:grid-cols-12">
      <dt className="text-soft md:col-span-4">{term}</dt>
      <dd className="md:col-span-8">{children}</dd>
    </div>
  );
}
