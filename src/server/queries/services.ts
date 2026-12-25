import { IService } from "@/types";
import Service from "@/server/models/service";
import { read } from "./read";
import { FALLBACK_SERVICES } from "./fallback";

export async function getServices(): Promise<IService[]> {
  const docs = await read<IService[]>("services", () => Service.find().lean());
  return docs ?? FALLBACK_SERVICES;
}

export function getServiceById(id: string): Promise<IService | null> {
  return read<IService>("service", () => Service.findById(id).lean());
}
