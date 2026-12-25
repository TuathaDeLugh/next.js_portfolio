import type { Metadata } from "next";
import MessageForm from "@/components/contact/MessageForm";
import CopyEmail from "@/components/ui/CopyEmail";
import { site, social } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Email Umang Sailor, a web developer in Surat, India, or send a message from this page.",
};

const links = [
  ...social,
  { label: "Résumé", handle: "On Google Drive", href: site.resume },
];

const onBlue =
  "underline decoration-flag-yellow decoration-2 underline-offset-4 outline-flag-yellow";

export default function ContactPage() {
  return (
    <>
      {/* This section is the signal flag K: yellow at the pole, blue at the fly */}
      <section className="grid md:grid-cols-2 lg:min-h-[calc(100svh-9rem)]">
        <div className="flex flex-col justify-between gap-16 bg-flag-yellow px-5 py-14 text-flag-navy sm:px-8 lg:py-20 lg:pl-[max(3rem,calc(100%-42rem))]">
          <h1 className="hull text-title">I wish to communicate with you</h1>
          <p className="max-w-[30rem] text-lead">
            That is what a ship says when it flies this flag, the letter K.
            Email me, or{" "}
            <a
              href="#message"
              className="font-medium underline decoration-2 underline-offset-4 outline-flag-navy hover:decoration-4"
            >
              use the form below
            </a>
            .
          </p>
        </div>

        <div className="flex flex-col justify-between gap-16 bg-flag-blue px-5 py-14 text-white sm:px-8 lg:py-20 lg:pl-12 lg:pr-[max(3rem,calc(100%-42rem))]">
          <div>
            <a
              href={`mailto:${site.email}`}
              className={`text-heading font-semibold hover:decoration-4 ${onBlue}`}
            >
              {site.email}
            </a>
            <div className="mt-3">
              <CopyEmail
                className={`py-2 font-medium hover:decoration-4 ${onBlue}`}
              />
            </div>
            <p className="mt-6 text-lead">I live in {site.city}.</p>
          </div>

          <ul>
            {links.map(({ label, handle, href }) => (
              <li key={href}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex gap-4 py-2.5 outline-flag-yellow"
                >
                  <span className="w-24 shrink-0">{label}</span>
                  <span
                    className={`font-medium group-hover:decoration-4 ${onBlue}`}
                  >
                    {handle}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <MessageForm />
    </>
  );
}
