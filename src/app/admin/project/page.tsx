import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FiEdit2 } from "react-icons/fi";
import DeleteButton from "@/components/admin/DeleteButton";
import PageHeader from "@/components/admin/PageHeader";
import { formatYear } from "@/lib/dates";
import { getProjects } from "@/server/queries/projects";
import type { IProject } from "@/types";

export const metadata: Metadata = { title: "Projects" };

function ProjectRow({ project }: { project: IProject }) {
  const { _id, title, info, image, archived, createdAt } = project;
  return (
    <li className="relative flex flex-wrap items-center gap-x-4 px-5 py-4 hover:bg-ink/5 sm:flex-nowrap sm:gap-x-6">
      <div className="relative aspect-[3/2] w-16 shrink-0 self-start bg-ground sm:w-28">
        {image?.link && (
          <Image
            src={image.link}
            alt=""
            fill
            sizes="112px"
            className="object-cover"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <Link
          href={`/admin/project/${_id}`}
          className="font-semibold [overflow-wrap:anywhere] after:absolute after:inset-0"
        >
          {title}
        </Link>
        <p className="line-clamp-2 text-small text-soft [overflow-wrap:anywhere]">
          {info}
        </p>
      </div>
      <div className="flex w-full items-center pl-20 sm:w-auto sm:gap-x-6 sm:pl-0">
        <div className="flex flex-wrap gap-x-3 text-small sm:gap-x-6">
          <p className="sm:w-16">{archived ? "Archived" : "Active"}</p>
          <p className="text-soft">{formatYear(createdAt)}</p>
        </div>
        <div className="relative -mr-3 ml-auto flex">
          <Link
            href={`/admin/project/edit-project/${_id}`}
            aria-label={`Edit ${title}`}
            className="grid size-11 place-items-center text-soft hover:text-ink"
          >
            <FiEdit2 size={18} aria-hidden />
          </Link>
          <DeleteButton
            resource="projects"
            id={_id}
            what={`the project "${title}"`}
            fileName={image?.name}
          />
        </div>
      </div>
    </li>
  );
}

export default async function ProjectsPage() {
  const projects = await getProjects({ all: true });
  const archived = projects.filter((project) => project.archived).length;

  return (
    <>
      <PageHeader
        title="Projects"
        description={
          projects.length > 0
            ? `${projects.length - archived} active, ${archived} archived. Archived projects are hidden from the site.`
            : undefined
        }
      >
        <Link href="/admin/project/addproject" className="btn btn-primary">
          Add project
        </Link>
      </PageHeader>

      {projects.length > 0 ? (
        <ul className="divide-y divide-line bg-surface">
          {projects.map((project) => (
            <ProjectRow key={project._id} project={project} />
          ))}
        </ul>
      ) : (
        <div className="bg-surface px-5 py-8">
          <p className="font-semibold">No projects yet</p>
          <p className="mt-1 max-w-text text-soft">
            Projects you add appear here and on the projects page of the site.
          </p>
        </div>
      )}
    </>
  );
}
