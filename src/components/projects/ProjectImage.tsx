import Image from "next/image";
import { IProject } from "@/types";

interface ProjectImageProps {
  project: Pick<IProject, "title" | "image">;
  sizes: string;
  /** Set the aspect ratio here. Leave it out to show the whole picture. */
  crop?: string;
  preload?: boolean;
}

/** A project's screenshot, cropped from the top or shown whole. */
export default function ProjectImage({
  project,
  sizes,
  crop,
  preload,
}: ProjectImageProps) {
  const shared = {
    src: project.image?.link || "/code.png",
    alt: `Screenshot of ${project.title}`,
    sizes,
    preload,
  };
  if (!crop) {
    return (
      <Image {...shared} width={1920} height={1080} className="h-auto w-full" />
    );
  }
  return (
    <div className={`relative overflow-hidden bg-surface ${crop}`}>
      <Image {...shared} fill className="object-cover object-top" />
    </div>
  );
}
