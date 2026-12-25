import type { IStandard } from "@/types";

export default function Standards({ standards }: { standards: IStandard[] }) {
  return (
    <section aria-labelledby="standards-title" className="wrap py-20 lg:py-32">
      <h2 id="standards-title" className="hull text-title">
        How I work
      </h2>
      <dl className="mt-10 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:mt-14 lg:grid-cols-3 lg:gap-y-14">
        {standards.map(({ _id, title, desc }) => (
          <div key={_id}>
            <dt className="text-lead font-bold">{title}</dt>
            <dd className="mt-2 max-w-text text-soft">{desc}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
