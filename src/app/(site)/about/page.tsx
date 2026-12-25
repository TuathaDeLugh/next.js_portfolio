import type { Metadata } from "next";
import Image from "next/image";
import { RecordList, RecordRow } from "@/components/about/Record";
import SkillTable from "@/components/about/SkillTable";
import ContactBand from "@/components/layout/ContactBand";
import PageFade from "@/components/layout/PageFade";
import { formatPeriod } from "@/lib/dates";
import { getEducation } from "@/server/queries/education";
import { getExperience } from "@/server/queries/experience";
import { getSkills } from "@/server/queries/skills";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "About",
  description:
    "Umang Sailor is a full-stack web developer in Surat, India. His work history, education and tools.",
};

export default async function AboutPage() {
  const [experience, education, skills] = await Promise.all([
    getExperience(),
    getEducation(),
    getSkills(),
  ]);

  return (
    <PageFade>
      <div className="wrap grid items-start gap-x-8 gap-y-10 pb-20 pt-10 md:grid-cols-12 lg:pb-32 lg:pt-16">
        <div className="md:col-span-7">
          <h1 className="heading max-w-[14ch] text-title">
            I work on both ends of a web app
          </h1>
          <div className="mt-8 max-w-text space-y-5">
            <p className="text-lead">
              I&rsquo;m Umang Sailor, a full-stack web developer in Surat,
              India. Since December 2024 I&rsquo;ve been a Web App Developer at
              WeeTech Solution, working in React and MUI.
            </p>
            <p>
              Before that I freelanced as a full stack developer, from September
              2023 to November 2024. Most of it was back-end work with Express
              and Next.js, and some of it was turning Figma designs into code.
            </p>
            <p>
              For the front end I use React, Next.js, TypeScript and Tailwind.
              For the back end I use Node.js, NestJS and Express, with
              PostgreSQL or MongoDB. I keep larger code in Nx monorepos.
            </p>
          </div>
        </div>
        <div className="relative aspect-[4/5] overflow-hidden md:col-span-5">
          <Image
            fill
            src="/photo.jpg"
            alt="Umang Sailor in glasses and a dark green shirt, hands in his pockets"
            preload
            sizes="(min-width: 1440px) 35rem, (min-width: 768px) 40vw, 100vw"
            className="object-cover object-[50%_30%]"
          />
        </div>
      </div>

      <div className="wrap space-y-20 pb-20 lg:space-y-28 lg:pb-32">
        <RecordList heading="Work">
          {experience.map(
            ({ _id, position, orgName, address, duration, summary }) => (
              <RecordRow
                key={_id}
                term={formatPeriod(duration.start, duration.end)}
              >
                <h3 className="text-lead font-semibold">{position}</h3>
                <p>
                  {orgName}
                  {address && !/^n\/?a$/i.test(address.trim()) && (
                    <span className="text-soft">, {address}</span>
                  )}
                </p>
                <p className="mt-3 max-w-text whitespace-pre-line">{summary}</p>
              </RecordRow>
            ),
          )}
        </RecordList>

        <RecordList heading="Education">
          {education.map(({ _id, degree, place, marks }) => (
            <RecordRow key={_id} term={marks}>
              <h3 className="text-lead font-semibold">{degree}</h3>
              <p>{place}</p>
            </RecordRow>
          ))}
        </RecordList>

        <section>
          <h2 className="heading mb-8 text-heading">What I work with</h2>
          <SkillTable skills={skills} />
        </section>
      </div>

      <ContactBand />
    </PageFade>
  );
}
