import type { IService } from "@/types";

export default function Services({ services }: { services: IService[] }) {
  return (
    <section
      aria-labelledby="services-title"
      className="bg-flag-yellow text-flag-navy"
    >
      <div className="wrap grid gap-10 py-20 lg:grid-cols-12 lg:gap-12 lg:py-32">
        <h2
          id="services-title"
          className="hull text-title lg:sticky lg:top-24 lg:col-span-5 lg:self-start"
        >
          What I do
        </h2>
        <dl className="space-y-12 lg:col-span-7 lg:space-y-20">
          {services.map(({ _id, title, desc }) => (
            <div key={_id}>
              <dt className="hull text-title">{title}</dt>
              <dd className="mt-3 max-w-text text-lead">{desc}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
