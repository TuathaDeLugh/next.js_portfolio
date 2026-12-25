import type { Metadata } from "next";
import PageHeader from "@/components/admin/PageHeader";
import StandardForm from "@/components/admin/StandardForm";
import { getStandardById } from "@/server/queries/standards";

export const metadata: Metadata = { title: "Edit standard" };

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditStandardPage({ params }: PageProps) {
  const { id } = await params;
  const standard = await getStandardById(id);

  return (
    <>
      <PageHeader
        title="Edit standard"
        back={{ href: "/admin/content", label: "Back to content" }}
      />
      {standard ? (
        <StandardForm standard={standard} />
      ) : (
        <p className="max-w-text">
          This standard couldn&apos;t be loaded. It may have been deleted, or the
          database can&apos;t be reached right now. Go back to the content page
          to check.
        </p>
      )}
    </>
  );
}
