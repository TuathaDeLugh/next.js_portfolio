import Link from "next/link";
import SkillTable from "@/components/about/SkillTable";
import { formatPeriod } from "@/lib/dates";
import type { IExperience, ISkill } from "@/types";

interface BackgroundProps {
  experience: IExperience[];
  skills: ISkill[];
}

export default function Background({ experience, skills }: BackgroundProps) {
  return (
    <div className="wrap space-y-20 py-20 lg:space-y-32 lg:py-32">
      <section
        aria-labelledby="work-title"
        className="grid gap-10 lg:grid-cols-12 lg:gap-12"
      >
        <div className="lg:col-span-4">
          <h2 id="work-title" className="heading text-title">
            Experience
          </h2>
          <Link href="/about" className="link mt-4 inline-block py-1">
            More about me
          </Link>
        </div>
        <ol className="lg:col-span-8">
          {experience.map(({ _id, position, orgName, duration }) => (
            <li
              key={_id}
              className="rule grid gap-x-8 gap-y-1 pb-10 pt-6 md:grid-cols-2 lg:pb-12"
            >
              <div>
                <h3 className="heading text-heading">{position}</h3>
                <p className="mt-1">{orgName}</p>
              </div>
              <p className="text-soft md:pt-1">
                {formatPeriod(duration?.start, duration?.end)}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="skills-title">
        <h2 id="skills-title" className="heading mb-10 text-title lg:mb-14">
          What I use
        </h2>
        <SkillTable skills={skills} />
      </section>
    </div>
  );
}
