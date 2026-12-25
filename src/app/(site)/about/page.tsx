import type { Metadata } from "next";
import Image from "next/image";
import { RecordList, RecordRow } from "@/components/about/Record";
import SignalBoard from "@/components/about/SignalBoard";
import TransitionLink from "@/components/motion/TransitionLink";
import { formatPeriod } from "@/lib/dates";
import { groupSkills } from "@/lib/skills";
import { getEducation } from "@/server/queries/education";
import { getExperience } from "@/server/queries/experience";
import { getSkills } from "@/server/queries/skills";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "About",
  description:
    "Umang Sailor is a full-stack web developer in Surat, India. His work history, education and tools, and why this site is set in signal flags.",
};

export default async function AboutPage() {
  const [experience, education, skills] = await Promise.all([
    getExperience(),
    getEducation(),
    getSkills(),
  ]);

  return (
    <>
      <div className="wrap grid items-start gap-x-8 gap-y-10 pb-20 pt-8 md:grid-cols-12 lg:pb-32 lg:pt-12">
        <div className="md:col-span-7">
          <h1 className="hull max-w-[14ch] text-title">
            I work on both ends of a web app
          </h1>
          <div className="mt-8 max-w-text space-y-5">
            <p className="text-lead">
              I&rsquo;m Umang Sailor, a full-stack web developer in Surat, India.
              Since December 2024 I&rsquo;ve been a Web App Developer at WeeTech
              Solution, working in React and MUI.
            </p>
            <p>
              Before that I freelanced as a full stack developer, from September
              2023 to November 2024. Most of it was back-end work with Express
              and Next.js, and some of it was turning Figma designs into code.
            </p>
            <p>
              For the front end I use React, Next.js, TypeScript and Tailwind.
              For the back end I use Node.js, NestJS and Express, with PostgreSQL
              or MongoDB. I keep larger code in Nx monorepos.
            </p>
          </div>
        </div>
        <Image
          src="/photo.jpg"
          alt="Umang Sailor in glasses and a dark green shirt, hands in his pockets"
          width={1254}
          height={1254}
          preload
          sizes="(min-width: 1440px) 35rem, (min-width: 768px) 40vw, 100vw"
          className="w-full md:col-span-5"
        />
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
            )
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

        <RecordList heading="What I work with">
          {groupSkills(skills).map(({ group, names }) => (
            <RecordRow key={group} term={group}>
              <ul className="text-heading font-medium">
                {names.map((name, i) => (
                  <li key={name} className="inline">
                    <span className="whitespace-nowrap">
                      {name}
                      {i < names.length - 1 && ","}
                    </span>{" "}
                  </li>
                ))}
              </ul>
            </RecordRow>
          ))}
        </RecordList>
      </div>

      {/* "dark" keeps the text and focus colours right on navy in both themes */}
      <section className="dark overflow-hidden bg-flag-navy text-white">
        <div className="wrap py-20 lg:py-32">
          <h2 className="hull text-title">Why the flags</h2>
          <p className="mt-6 max-w-text text-lead">
            My surname is Sailor and Surat is a port city, so this site is set in
            the flags ships use to spell words to each other.
          </p>
          <SignalBoard />
        </div>
      </section>

      <div className="wrap flex flex-wrap items-center gap-x-4 gap-y-4 py-16 lg:py-20">
        <TransitionLink href="/project" className="btn btn-primary">
          See my projects
        </TransitionLink>
        <TransitionLink href="/contact" className="btn btn-secondary">
          Write to me
        </TransitionLink>
      </div>
    </>
  );
}
