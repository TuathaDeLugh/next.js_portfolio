import type { Metadata } from "next";
import MessageForm from "@/components/contact/MessageForm";
import PageFade from "@/components/layout/PageFade";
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

export default function ContactPage() {
  return (
    <PageFade>
      <div className="grid lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[5fr_7fr]">
        <section className="flex flex-col justify-between gap-12 bg-brand px-5 py-14 text-white sm:px-8 lg:py-20 lg:pl-[max(3rem,calc((100vw-90rem)/2+3rem))] lg:pr-12">
          <div>
            <h1 className="heading text-title">Contact</h1>
            <p className="mt-5 max-w-[26rem] text-lead text-brand-soft">
              Write to me about a project or a job. Email works best, or use the
              form on this page.
            </p>
            <a
              href={`mailto:${site.email}`}
              className="link mt-9 inline-block py-1 text-lead font-semibold sm:text-heading"
            >
              {site.email}
            </a>
            <div className="mt-2">
              <CopyEmail className="link py-2" />
            </div>
          </div>

          <ul className="max-w-[26rem] border-b border-white/30">
            {links.map(({ label, handle, href }) => (
              <li key={href} className="border-t border-white/30">
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex justify-between gap-6 py-3"
                >
                  <span className="text-brand-soft">{label}</span>
                  <span className="font-medium underline-offset-4 group-hover:underline">
                    {handle}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <MessageForm />
      </div>
    </PageFade>
  );
}
