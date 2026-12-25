import { site, social } from "@/lib/site";

const links = [...social, { label: "Résumé", href: site.resume }];

export default function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="wrap flex flex-col gap-6 py-10 md:flex-row md:items-center md:justify-between">
        <p>
          {site.name}, web developer in {site.city}
        </p>
        <ul className="flex flex-wrap gap-x-7 gap-y-1">
          {links.map(({ label, href }) => (
            <li key={href}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="link inline-block py-2"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
