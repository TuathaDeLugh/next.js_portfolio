import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { FiEdit2 } from "react-icons/fi";
import AddSkill from "@/components/admin/AddSkill";
import DeleteButton from "@/components/admin/DeleteButton";
import PageHeader from "@/components/admin/PageHeader";
import { formatPeriod } from "@/lib/dates";
import connectdb from "@/server/db";
import Experience from "@/server/models/experience";
import Service from "@/server/models/service";
import Skill from "@/server/models/skills";
import Standard from "@/server/models/standard";
import type { IExperience, IService, ISkill, IStandard } from "@/types";

export const metadata: Metadata = { title: "Content" };

/**
 * The shared queries swap in built-in entries when a collection is empty or
 * unreachable. Those can't be edited or deleted, so this page reads the
 * database itself and says which of the two happened. Null means unreachable.
 */
async function load<T>(query: () => Promise<unknown>): Promise<T[] | null> {
  try {
    await connectdb();
    return JSON.parse(JSON.stringify(await query())) as T[];
  } catch (error) {
    console.error("Could not load content:", error);
    return null;
  }
}

interface SectionProps {
  id: string;
  title: string;
  description: string;
  items: unknown[] | null;
  add?: { href: string; label: string };
  /** For things short enough to add without leaving the page. */
  form?: React.ReactNode;
  children: React.ReactNode;
}

function Section({
  id,
  title,
  description,
  items,
  add,
  form,
  children,
}: SectionProps) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-5 flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id={id} className="heading text-lead">
            {title}
          </h2>
          <p className="text-soft">{description}</p>
        </div>
        {add && (
          <Link href={add.href} className="btn btn-secondary shrink-0">
            {add.label}
          </Link>
        )}
      </div>
      {form && <div className="mb-6">{form}</div>}
      {items?.length ? (
        children
      ) : (
        <p className="bg-surface px-4 py-6 sm:px-6">
          {items
            ? "Nothing saved here yet. Until you add something, the site shows its built-in text."
            : "This couldn't be loaded because the database didn't answer. Reload the page to try again."}
        </p>
      )}
    </section>
  );
}

interface RowProps {
  title: string;
  detail?: string;
  text: string;
  editHref: string;
  resource: "services" | "standards" | "exp";
  id: string;
  /** For the delete question: `the service "API design"` */
  what: string;
}

function Row({ title, detail, text, editHref, resource, id, what }: RowProps) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3 pl-4 pr-1 sm:pl-6 sm:pr-3">
      <div className="py-2">
        <h3 className="font-semibold [overflow-wrap:anywhere] [text-wrap:wrap]">{title}</h3>
        {detail && <p className="text-small text-soft">{detail}</p>}
      </div>
      <div className="flex sm:row-span-2">
        <Link
          href={editHref}
          aria-label={`Edit ${what}`}
          className="grid size-11 place-items-center text-soft hover:text-ink"
        >
          <FiEdit2 size={18} aria-hidden />
        </Link>
        <DeleteButton resource={resource} id={id} what={what} />
      </div>
      <p className="col-span-2 line-clamp-3 max-w-text pb-2 pr-3 text-small text-soft [overflow-wrap:anywhere] sm:col-span-1 sm:line-clamp-2 sm:pr-0">
        {text}
      </p>
    </li>
  );
}

const rows = "divide-y divide-line bg-surface";

export default async function ContentPage() {
  await connection();
  const [services, standards, jobs, skills] = await Promise.all([
    load<IService>(() => Service.find().lean()),
    load<IStandard>(() => Standard.find().lean()),
    load<IExperience>(() =>
      Experience.find().sort({ "duration.start": -1 }).lean()
    ),
    load<ISkill>(() => Skill.find().sort({ lang: 1 }).collation({ locale: "en" }).lean()),
  ]);

  const sections = [
    { id: "services", title: "Services", items: services },
    { id: "standards", title: "Standards", items: standards },
    { id: "experience", title: "Experience", items: jobs },
    { id: "skills", title: "Skills", items: skills },
  ];

  return (
    <>
      <PageHeader
        title="Content"
        description="The text on your public site, apart from projects. Changes show up there after a minute or so."
      />

      <nav aria-label="Sections on this page" className="mb-12 flex flex-wrap gap-x-6">
        {sections.map(({ id, title, items }) => (
          <a key={id} href={`#${id}`} className="link py-2">
            {title}
            {items && ` (${items.length})`}
          </a>
        ))}
      </nav>

      <div className="space-y-16">
        <Section
          {...sections[0]}
          description="What clients can hire you for. Shown on the home page under “What I do”."
          add={{ href: "/admin/content/add/service", label: "Add service" }}
        >
          <ul className={rows}>
            {services?.map(({ _id, title, desc }) => (
              <Row
                key={_id}
                id={_id}
                resource="services"
                title={title}
                text={desc}
                editHref={`/admin/content/edit/service/${_id}`}
                what={`the service “${title}”`}
              />
            ))}
          </ul>
        </Section>

        <Section
          {...sections[1]}
          description="Shown on the home page under “How I work”."
          add={{ href: "/admin/content/add/standard", label: "Add standard" }}
        >
          <ul className={rows}>
            {standards?.map(({ _id, title, desc }) => (
              <Row
                key={_id}
                id={_id}
                resource="standards"
                title={title}
                text={desc}
                editHref={`/admin/content/edit/standard/${_id}`}
                what={`the standard “${title}”`}
              />
            ))}
          </ul>
        </Section>

        <Section
          {...sections[2]}
          description="Your jobs, newest first. Shown on the home and about pages."
          add={{ href: "/admin/content/add/exp", label: "Add job" }}
        >
          <ul className={rows}>
            {jobs?.map(({ _id, orgName, position, duration, summary }) => (
              <Row
                key={_id}
                id={_id}
                resource="exp"
                title={`${position}, ${orgName}`}
                detail={formatPeriod(duration?.start, duration?.end)}
                text={summary}
                editHref={`/admin/content/edit/exp/${_id}`}
                what={`the job at ${orgName}`}
              />
            ))}
          </ul>
        </Section>

        <Section
          {...sections[3]}
          description="Languages, frameworks and tools. Shown on the home and about pages."
          form={skills && <AddSkill existing={skills.map(({ lang }) => lang)} />}
        >
          <ul className="flex flex-wrap gap-2">
            {skills?.map(({ _id, lang }) => (
              <li key={_id} className="flex min-w-0 items-center bg-surface pl-4">
                <span className="min-w-0 [overflow-wrap:anywhere]">{lang}</span>
                <DeleteButton
                  resource="skills"
                  id={_id}
                  what={`the skill “${lang}”`}
                  className="shrink-0"
                />
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}
