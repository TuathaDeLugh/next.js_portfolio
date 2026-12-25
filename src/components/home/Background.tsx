import TransitionLink from "@/components/motion/TransitionLink";
import { formatPeriod } from "@/lib/dates";
import { groupSkills } from "@/lib/skills";
import type { IExperience, ISkill } from "@/types";

interface BackgroundProps {
  experience: IExperience[];
  skills: ISkill[];
}

export default function Background({ experience, skills }: BackgroundProps) {
  return (
    <section className="bg-surface">
      <div className="wrap grid gap-16 py-20 lg:grid-cols-12 lg:gap-12 lg:py-32">
        <div className="lg:col-span-5">
          <h2 className="hull text-title">Where I&apos;ve worked</h2>
          <ol className="mt-8 space-y-8">
            {experience.map(({ _id, position, orgName, duration }) => (
              <li key={_id}>
                <p className="text-lead font-bold">{orgName}</p>
                <p>{position}</p>
                <p className="text-soft">
                  {formatPeriod(duration?.start, duration?.end)}
                </p>
              </li>
            ))}
          </ol>
          <TransitionLink href="/about" className="link mt-8 inline-block py-1">
            More about me
          </TransitionLink>
        </div>
        <div className="lg:col-span-7">
          <h2 className="hull text-title">What I use</h2>
          <dl className="mt-8 space-y-8">
            {groupSkills(skills).map(({ group, names }) => (
              <div key={group} className="grid gap-1 sm:grid-cols-[8rem_1fr]">
                <dt className="pt-1 text-soft">{group}</dt>
                <dd className="text-heading font-medium">{names.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
