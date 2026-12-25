import type { IStandard } from "@/types";

export default function Standards({ standards }: { standards: IStandard[] }) {
  return (
    <section aria-labelledby="standards-title" className="bg-surface">
      <div className="wrap py-20 lg:py-32">
        <h2 id="standards-title" className="heading text-title">
          How I work
        </h2>
        <dl className="mt-10 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:mt-14 lg:grid-cols-3 lg:gap-y-14">
          {standards.map(({ _id, title, desc }) => (
            <div key={_id}>
              <dt className="heading text-lead">{title}</dt>
              <dd className="mt-2 max-w-text text-soft">{desc}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
