/** The facts about me. Everything the site says comes from this folder. */
export const ME = {
  name: 'Umang Sailor',
  url: 'https://umangsailor.com',
  job: 'Full-stack web developer',
  city: 'Surat, India',
  email: 'contact@umangsailor.com',
  github: 'https://github.com/TuathaDeLugh',
  linkedin: 'https://www.linkedin.com/in/umangsailor/',
  cv: 'https://drive.google.com/drive/folders/1qsVPxNmWiNyVK3dzueTsLeo6QP1UfzEt?usp=drive_link',
} as const;

/** Where else to find me. */
export const LINKS = [
  { name: 'GitHub', url: ME.github, says: 'TuathaDeLugh' },
  { name: 'LinkedIn', url: ME.linkedin, says: 'umangsailor' },
  { name: 'CV', url: ME.cv, says: 'On Google Drive' },
] as const;
