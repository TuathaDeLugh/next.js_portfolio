"use client";

import { TitleAndTextForm } from "@/components/admin/StandardForm";
import type { IService } from "@/types";

// The database requires an icon and a colour, but the site no longer shows
// them. New services get these defaults; existing ones keep what they have.
const DEFAULT_ICON = "PiDesktopTowerBold";
const DEFAULT_COLOR = "bg-blue-500";

export default function ServiceForm({ service }: { service?: IService }) {
  const icon = service?.icon || DEFAULT_ICON;
  const color = service?.color || DEFAULT_COLOR;

  return (
    <TitleAndTextForm
      noun="service"
      initial={service}
      descHint="One or two sentences about what a client gets."
      save={({ title, desc }) =>
        fetch(service ? `/api/services/${service._id}` : "/api/services", {
          method: service ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            service
              ? { newTitle: title, newDesc: desc, newIcon: icon, newColor: color }
              : { title, desc, icon, color }
          ),
        })
      }
    />
  );
}
