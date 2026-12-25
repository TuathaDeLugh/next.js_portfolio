import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import DeleteButton from "@/components/admin/DeleteButton";
import PageHeader from "@/components/admin/PageHeader";
import { formatDay } from "@/lib/dates";
import { parseTechnologies } from "@/lib/skills";
import { isHtml, tidyRichText } from "@/lib/text";
import { getProjectById } from "@/server/queries/projects";

export const metadata: Metadata = { title: "Project" };

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-small text-soft">{name}</dt>
      <dd className="[overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function ExternalLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="link">
      {href.replace(/^https?:\/\//, "").replace(/\/$/, "")}
    </a>
  );
}

export default async function ProjectPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await getProjectById(id);
  const back = { href: "/admin/project", label: "Back to projects" };

  if (!project) {
    return (
      <PageHeader
        title="Project not found"
        description="It may have been deleted, or the link may be wrong."
        back={back}
      />
    );
  }

  const { title, info, image, technology, github, livedemo, summary } = project;

  return (
    <>
      <PageHeader title={title} description={info} back={back}>
        <Link
          href={`/admin/project/edit-project/${id}`}
          className="btn btn-primary"
        >
          Edit project
        </Link>
        <DeleteButton
          resource="projects"
          id={id}
          what={`the project "${title}"`}
          fileName={image?.name}
          redirectTo="/admin/project"
        />
      </PageHeader>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-10">
          {image?.link && (
            <Image
              src={image.link}
              alt={`Screenshot of ${title}`}
              width={1200}
              height={800}
              sizes="(min-width: 1024px) 50rem, 100vw"
              preload
              className="h-auto w-full bg-surface"
            />
          )}
          <h2 className="sr-only">Write-up</h2>
          {isHtml(summary) ? (
            <div
              className="rich"
              dangerouslySetInnerHTML={{ __html: tidyRichText(summary) }}
            />
          ) : (
            <p className="max-w-text whitespace-pre-line">{summary}</p>
          )}
        </div>

        <dl className="row-start-1 space-y-4 self-start bg-surface p-5 lg:col-start-2">
          <Fact name="Status">
            {project.archived ? (
              "Archived, hidden from the site"
            ) : (
              <>
                Active.{" "}
                <Link href={`/project/${id}`} className="link">
                  View on the site
                </Link>
              </>
            )}
          </Fact>
          <Fact name="Technologies">
            {parseTechnologies(technology).join(", ")}
          </Fact>
          <Fact name="Code">
            {github ? <ExternalLink href={github} /> : "None"}
          </Fact>
          <Fact name="Live demo">
            {livedemo && livedemo !== "/" ? (
              <ExternalLink href={livedemo} />
            ) : (
              "None"
            )}
          </Fact>
          {project.createdAt && (
            <Fact name="Added">{formatDay(project.createdAt)}</Fact>
          )}
        </dl>
      </div>
    </>
  );
}
