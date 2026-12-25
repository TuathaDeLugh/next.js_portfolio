import type { Metadata } from "next";
import PageHeader from "@/components/admin/PageHeader";
import ServiceForm from "@/components/admin/ServiceForm";
import { getServiceById } from "@/server/queries/services";

export const metadata: Metadata = { title: "Edit service" };

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditServicePage({ params }: PageProps) {
  const { id } = await params;
  const service = await getServiceById(id);

  return (
    <>
      <PageHeader
        title="Edit service"
        back={{ href: "/admin/content", label: "Back to content" }}
      />
      {service ? (
        <ServiceForm service={service} />
      ) : (
        <p className="max-w-text">
          This service couldn&apos;t be loaded. It may have been deleted, or the
          database can&apos;t be reached right now. Go back to the content page
          to check.
        </p>
      )}
    </>
  );
}
