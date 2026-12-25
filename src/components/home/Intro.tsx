import TransitionLink from "@/components/motion/TransitionLink";

export default function Intro() {
  return (
    <div className="wrap grid gap-8 pb-20 pt-6 lg:grid-cols-12 lg:items-end lg:gap-12 lg:pb-28 lg:pt-8">
      <h1 className="hull text-display lg:col-span-8">
        Umang Sailor builds web apps, front&nbsp;end to back&nbsp;end.
      </h1>
      <div className="lg:col-span-4">
        <p className="max-w-text text-lead">
          I&apos;m a full-stack developer in Surat, India. I work in React and
          Next.js, with Node.js and MongoDB or PostgreSQL behind them.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <TransitionLink href="/project" className="btn btn-primary">
            See projects
          </TransitionLink>
          <TransitionLink href="/contact" className="btn btn-secondary">
            Contact me
          </TransitionLink>
        </div>
      </div>
    </div>
  );
}
