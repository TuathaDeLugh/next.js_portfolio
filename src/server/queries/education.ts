import { IEducation } from "@/types";
import Education from "@/server/models/education";
import { read } from "./read";
import { FALLBACK_EDUCATION } from "./fallback";

export async function getEducation(): Promise<IEducation[]> {
  const docs = await read<IEducation[]>("education", () =>
    Education.find().lean()
  );
  return docs ?? FALLBACK_EDUCATION;
}
