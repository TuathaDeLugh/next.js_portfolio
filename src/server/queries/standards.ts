import { IStandard } from "@/types";
import Standard from "@/server/models/standard";
import { read } from "./read";
import { FALLBACK_STANDARDS } from "./fallback";

export async function getStandards(): Promise<IStandard[]> {
  const docs = await read<IStandard[]>("standards", () =>
    Standard.find().lean()
  );
  return docs ?? FALLBACK_STANDARDS;
}

export function getStandardById(id: string): Promise<IStandard | null> {
  return read<IStandard>("standard", () => Standard.findById(id).lean());
}
