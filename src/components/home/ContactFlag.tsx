import RippleBlock from "@/components/flags/RippleBlock";
import TransitionLink from "@/components/motion/TransitionLink";
import CopyEmail from "@/components/ui/CopyEmail";
import { site } from "@/lib/site";

/** The section is the K flag itself: yellow at the hoist, blue at the fly. */
export default function ContactFlag() {
  return (
    <section
      aria-labelledby="contact-title"
      className="grid overflow-y-clip bg-surface pt-5 lg:grid-cols-2"
    >
      <RippleBlock cloth="bg-flag-yellow" className="text-flag-navy">
        <div className="px-5 py-20 sm:px-8 lg:ml-auto lg:max-w-[45rem] lg:px-12 lg:py-36">
          <h2 id="contact-title" className="hull text-title">
            “I wish to communicate with you.”
          </h2>
          <p className="mt-5 max-w-text text-lead">
            That&apos;s what this yellow and blue flag, K, says at sea. Here it
            means the same: write to me about a project or a job.
          </p>
        </div>
      </RippleBlock>
      <RippleBlock cloth="bg-flag-blue" offset={1} className="text-white">
        <div className="px-5 py-20 sm:px-8 lg:max-w-[45rem] lg:px-12 lg:py-36">
          <a
            href={`mailto:${site.email}`}
            className="hull text-lead underline sm:text-heading decoration-flag-yellow decoration-[3px] underline-offset-8 outline-flag-yellow [overflow-wrap:anywhere] hover:decoration-[6px]"
          >
            {site.email}
          </a>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <TransitionLink
              href="/contact"
              className="btn text-flag-navy outline-flag-yellow [--btn-bg:#FFC91F]"
            >
              Send a message
            </TransitionLink>
            <CopyEmail className="py-3 font-medium underline decoration-flag-yellow decoration-2 underline-offset-4 outline-flag-yellow hover:decoration-4" />
          </div>
        </div>
      </RippleBlock>
    </section>
  );
}
