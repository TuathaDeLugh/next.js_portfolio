import type { Metadata } from "next";
import PageHeader from "@/components/admin/PageHeader";
import ServiceForm from "@/components/admin/ServiceForm";

export const metadata: Metadata = { title: "Add service" };

export default function AddServicePage() {
  return (
    <>
      <PageHeader
        title="Add service"
        back={{ href: "/admin/content", label: "Back to content" }}
      />
      <ServiceForm />
    </>
  );
}
