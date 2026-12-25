export const site = {
  name: "Umang Sailor",
  email: "contact@umangsailor.com",
  city: "Surat, India",
  resume:
    "https://drive.google.com/drive/folders/1qsVPxNmWiNyVK3dzueTsLeo6QP1UfzEt?usp=drive_link",
} as const;

export const social = [
  {
    label: "GitHub",
    handle: "TuathaDeLugh",
    href: "https://github.com/TuathaDeLugh",
  },
  {
    label: "LinkedIn",
    handle: "umangsailor",
    href: "https://www.linkedin.com/in/umangsailor/",
  },
  {
    label: "WhatsApp",
    handle: "+91 99985 58554",
    href: "https://api.whatsapp.com/send?phone=919998558554",
  },
] as const;

/** Each page flies one flag: in the menu and across the page transition. */
export const nav = [
  { label: "Home", href: "/", flag: "U" },
  { label: "Projects", href: "/project", flag: "P" },
  { label: "About", href: "/about", flag: "A" },
  { label: "Contact", href: "/contact", flag: "K" },
] as const;
