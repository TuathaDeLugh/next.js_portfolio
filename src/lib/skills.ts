import { ISkill } from "@/types";

const GROUPS = ["Interface", "Server", "Data", "Tools"] as const;
type Group = (typeof GROUPS)[number];

/** Admin entries are free text, so spellings vary. Keys ignore case and punctuation. */
const KNOWN: Record<string, [label: string, group: Group]> = {
  html: ["HTML", "Interface"],
  css: ["CSS", "Interface"],
  javascript: ["JavaScript", "Interface"],
  typescript: ["TypeScript", "Interface"],
  reactjs: ["React", "Interface"],
  react: ["React", "Interface"],
  nextjs: ["Next.js", "Interface"],
  sassscss: ["Sass", "Interface"],
  bootstrap: ["Bootstrap", "Interface"],
  tailwindcss: ["Tailwind CSS", "Interface"],
  mui: ["MUI", "Interface"],
  shadcnui: ["shadcn/ui", "Interface"],
  reduxreduxtoolkit: ["Redux Toolkit", "Interface"],
  rtkquery: ["RTK Query", "Interface"],
  framermotion: ["Framer Motion", "Interface"],
  motion: ["Motion", "Interface"],
  gsap: ["GSAP", "Interface"],
  reactquill: ["React Quill", "Interface"],
  nodejs: ["Node.js", "Server"],
  expressjs: ["Express", "Server"],
  nestjs: ["NestJS", "Server"],
  restapi: ["REST APIs", "Server"],
  microservices: ["Microservices", "Server"],
  nodemailer: ["Nodemailer", "Server"],
  mongo: ["MongoDB", "Data"],
  mongodb: ["MongoDB", "Data"],
  postgresql: ["PostgreSQL", "Data"],
  mysql: ["MySQL", "Data"],
  firebase: ["Firebase", "Data"],
  nxmonorepo: ["Nx monorepos", "Tools"],
  docker: ["Docker", "Tools"],
  kubernetesbasic: ["Kubernetes (basics)", "Tools"],
  reactstorybook: ["Storybook", "Tools"],
  packages: ["npm packages", "Tools"],
  postman: ["Postman", "Tools"],
  git: ["Git", "Tools"],
  github: ["GitHub", "Tools"],
  gitlab: ["GitLab", "Tools"],
};

const lookup = (name: string) =>
  KNOWN[name.toLowerCase().replace(/[^a-z0-9]/g, "")];

/** "TailwindCSS , Type Script" becomes ["Tailwind CSS", "TypeScript"]. */
export function parseTechnologies(list?: string): string[] {
  const names = (list ?? "")
    .split(/[,·+]/)
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => lookup(name)?.[0] ?? name);
  return [...new Set(names)];
}

export function groupSkills(
  skills: ISkill[]
): { group: Group; names: string[] }[] {
  const byGroup = new Map<Group, Set<string>>(
    GROUPS.map((group) => [group, new Set<string>()])
  );
  for (const { lang } of skills) {
    const [label, group] = lookup(lang) ?? [lang.trim(), "Tools" as Group];
    byGroup.get(group)!.add(label);
  }
  return GROUPS.map((group) => ({
    group,
    names: [...byGroup.get(group)!],
  })).filter(({ names }) => names.length > 0);
}
