import { groupSkills } from "@/lib/skills";
import type { ISkill } from "@/types";

/** One column per layer of an app, from what people see down to the tools. */
export default function SkillTable({ skills }: { skills: ISkill[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-12">
      {groupSkills(skills).map(({ group, names }, i) => (
        <div
          key={group}
          className={`rule pt-5 ${i === 0 ? "sm:row-span-2 lg:row-span-1 lg:col-span-5" : i === 3 ? "lg:col-span-3" : "lg:col-span-2"}`}
        >
          <dt className="heading text-lead">{group}</dt>
          <dd className="mt-4">
            <ul className={`columns-2 gap-x-8 ${i === 0 ? "" : "sm:columns-1"}`}>
              {names.map((name) => (
                <li key={name} className="py-1 text-soft">
                  {name}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  );
}
