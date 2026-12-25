import type { Metadata } from "next";
import Link from "next/link";
import MessageList from "@/components/admin/MessageList";
import PageHeader from "@/components/admin/PageHeader";
import { getExperience } from "@/server/queries/experience";
import { getMessages } from "@/server/queries/messages";
import { getProjects } from "@/server/queries/projects";
import { getServices } from "@/server/queries/services";
import { getSkills } from "@/server/queries/skills";
import { getStandards } from "@/server/queries/standards";

export const metadata: Metadata = { title: "Dashboard" };

interface CountsProps {
  title: string;
  rows: { label: string; count: number; href: string }[];
}

function Counts({ title, rows }: CountsProps) {
  return (
    <section>
      <h2 className="mb-3 text-lead font-semibold">{title}</h2>
      <ul className="divide-y divide-line bg-surface">
        {rows.map(({ label, count, href }) => (
          <li key={label}>
            <Link
              href={href}
              className="flex min-h-12 items-center justify-between gap-4 px-5 py-3 hover:bg-ink/5"
            >
              {label}
              <span className="font-semibold tabular-nums">{count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function DashboardPage() {
  const [messages, projects, experience, skills, services, standards] =
    await Promise.all([
      getMessages(),
      getProjects({ all: true }),
      getExperience(),
      getSkills(),
      getServices(),
      getStandards(),
    ]);
  const archived = projects.filter((project) => project.archived).length;

  return (
    <>
      <PageHeader title="Dashboard">
        <Link href="/admin/project/addproject" className="btn btn-primary">
          Add project
        </Link>
        <Link href="/admin/content/add/exp" className="btn btn-secondary">
          Add experience
        </Link>
      </PageHeader>

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <section>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
            <h2 className="text-lead font-semibold">Latest messages</h2>
            {messages.length > 5 && (
              <Link href="/admin/contact" className="link py-1 text-small">
                See all {messages.length} messages
              </Link>
            )}
          </div>
          <MessageList messages={messages.slice(0, 5)} />
        </section>

        <div className="grid content-start gap-10 sm:grid-cols-2 xl:grid-cols-1">
          <Counts
            title="Projects"
            rows={[
              {
                label: "Active",
                count: projects.length - archived,
                href: "/admin/project",
              },
              { label: "Archived", count: archived, href: "/admin/project" },
            ]}
          />
          <Counts
            title="Content"
            rows={[
              {
                label: "Experience",
                count: experience.length,
                href: "/admin/content#experience",
              },
              {
                label: "Skills",
                count: skills.length,
                href: "/admin/content#skills",
              },
              {
                label: "Services",
                count: services.length,
                href: "/admin/content#services",
              },
              {
                label: "Standards",
                count: standards.length,
                href: "/admin/content#standards",
              },
            ]}
          />
        </div>
      </div>
    </>
  );
}
