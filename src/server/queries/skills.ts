import { ISkill } from "@/types";
import Skill from "@/server/models/skills";
import { read } from "./read";
import { FALLBACK_SKILLS } from "./fallback";

export async function getSkills(): Promise<ISkill[]> {
  const docs = await read<ISkill[]>("skills", () => Skill.find().lean());
  return docs ?? FALLBACK_SKILLS;
}
