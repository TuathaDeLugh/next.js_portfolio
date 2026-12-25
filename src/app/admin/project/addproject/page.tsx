import type { Metadata } from "next";
import PageHeader from "@/components/admin/PageHeader";
import ProjectForm from "@/components/admin/ProjectForm";

export const metadata: Metadata = { title: "Add a project" };

export default function AddProjectPage() {
  return (
    <>
      <PageHeader
        title="Add a project"
        back={{ href: "/admin/project", label: "Back to projects" }}
      />
      <ProjectForm />
    </>
  );
}
