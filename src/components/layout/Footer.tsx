import Hoist from "@/components/flags/Hoist";
import { site, social } from "@/lib/site";

export default function Footer() {
  return (
    <footer className="bg-flag-navy text-white">
      <div className="wrap flex flex-col gap-10 py-12 md:flex-row md:items-end md:justify-between">
        <div>
          <Hoist text={site.name} flagClassName="size-6 sm:size-7" />
          <p className="mt-4 max-w-text">
            {site.name}, web developer in {site.city}.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-7 gap-y-1">
          {social.map(({ label, href }) => (
            <li key={href}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block py-2 font-medium underline decoration-flag-yellow decoration-2 underline-offset-4 outline-flag-yellow hover:decoration-4"
              >
                {label}
              </a>
            </li>
          ))}
          <li>
            <a
              href={`mailto:${site.email}`}
              className="inline-block py-2 font-medium underline decoration-flag-yellow decoration-2 underline-offset-4 outline-flag-yellow hover:decoration-4"
            >
              {site.email}
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
