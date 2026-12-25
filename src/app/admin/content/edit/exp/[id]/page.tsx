import type { Metadata } from "next";
import PageHeader from "@/components/admin/PageHeader";
import ExperienceForm from "@/components/admin/ExperienceForm";
import { getExperienceById } from "@/server/queries/experience";

export const metadata: Metadata = { title: "Edit job" };

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditJobPage({ params }: PageProps) {
  const { id } = await params;
  const job = await getExperienceById(id);

  return (
    <>
      <PageHeader
        title="Edit job"
        back={{ href: "/admin/content", label: "Back to content" }}
      />
      {job ? (
        <ExperienceForm job={job} />
      ) : (
        <p className="max-w-text">
          This job couldn&apos;t be loaded. It may have been deleted, or the
          database can&apos;t be reached right now. Go back to the content page
          to check.
        </p>
      )}
    </>
  );
}
