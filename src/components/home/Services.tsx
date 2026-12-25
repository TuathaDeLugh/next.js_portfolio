import type { IService } from "@/types";

export default function Services({ services }: { services: IService[] }) {
  return (
    <section aria-labelledby="services-title" className="bg-surface">
      <div className="wrap grid gap-10 py-20 lg:grid-cols-12 lg:gap-12 lg:py-32">
        <h2
          id="services-title"
          className="heading text-title lg:sticky lg:top-28 lg:col-span-4 lg:self-start"
        >
          What I do
        </h2>
        <dl className="lg:col-span-8">
          {services.map(({ _id, title, desc }) => (
            <div
              key={_id}
              className="rule grid gap-x-8 gap-y-2 pb-10 pt-6 md:grid-cols-2 lg:pb-16"
            >
              <dt className="heading text-heading">{title}</dt>
              <dd className="max-w-text text-soft">{desc}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
