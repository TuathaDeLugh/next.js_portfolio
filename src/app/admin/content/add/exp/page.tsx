import type { Metadata } from "next";
import PageHeader from "@/components/admin/PageHeader";
import ExperienceForm from "@/components/admin/ExperienceForm";

export const metadata: Metadata = { title: "Add job" };

export default function AddJobPage() {
  return (
    <>
      <PageHeader
        title="Add job"
        back={{ href: "/admin/content", label: "Back to content" }}
      />
      <ExperienceForm />
    </>
  );
}
