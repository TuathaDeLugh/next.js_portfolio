import Link from "next/link";
import CopyEmail from "@/components/ui/CopyEmail";
import { site } from "@/lib/site";

export default function ContactBand() {
  return (
    <section aria-labelledby="contact-title" className="bg-brand text-white">
      <div className="wrap grid gap-10 py-20 lg:grid-cols-12 lg:items-end lg:gap-12 lg:py-28">
        <div className="lg:col-span-7">
          <h2 id="contact-title" className="heading text-title">
            Have a project or a job in mind?
          </h2>
          <p className="mt-4 max-w-text text-lead text-brand-soft">
            Tell me what you need built. I read every message myself.
          </p>
        </div>
        <div className="lg:col-span-5 lg:justify-self-end">
          <a
            href={`mailto:${site.email}`}
            className="link inline-block py-1 text-lead sm:text-heading"
          >
            {site.email}
          </a>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/contact" className="btn btn-white">
              Send a message
            </Link>
            <CopyEmail className="link py-3" />
          </div>
        </div>
      </div>
    </section>
  );
}
