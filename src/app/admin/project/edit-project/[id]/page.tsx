import type { Metadata } from "next";
import PageHeader from "@/components/admin/PageHeader";
import ProjectForm from "@/components/admin/ProjectForm";
import { getProjectById } from "@/server/queries/projects";

export const metadata: Metadata = { title: "Edit project" };

export default async function EditProjectPage({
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

  return (
    <>
      <PageHeader title={`Edit ${project.title}`} back={back} />
      <ProjectForm project={project} />
    </>
  );
}
