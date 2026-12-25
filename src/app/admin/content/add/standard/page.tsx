import type { Metadata } from "next";
import PageHeader from "@/components/admin/PageHeader";
import StandardForm from "@/components/admin/StandardForm";

export const metadata: Metadata = { title: "Add standard" };

export default function AddStandardPage() {
  return (
    <>
      <PageHeader
        title="Add standard"
        back={{ href: "/admin/content", label: "Back to content" }}
      />
      <StandardForm />
    </>
  );
}
