import { IExperience } from "@/types";
import Experience from "@/server/models/experience";
import { read } from "./read";
import { FALLBACK_EXPERIENCE } from "./fallback";

export async function getExperience(): Promise<IExperience[]> {
  const docs = await read<IExperience[]>("experience", () =>
    Experience.find().sort({ "duration.start": -1 }).lean()
  );
  return docs ?? FALLBACK_EXPERIENCE;
}

export function getExperienceById(id: string): Promise<IExperience | null> {
  return read<IExperience>("experience entry", () =>
    Experience.findById(id).lean()
  );
}
