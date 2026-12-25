# Umang Sailor's portfolio

A portfolio with its own admin, built with Next.js 16, React 19, Tailwind CSS, GSAP
and MongoDB. The design is based on the signal flags ships use to spell words; see
[docs/design.md](docs/design.md) before changing how anything looks.

## Run it

You need Node.js 20.9 or later and a MongoDB database.

```bash
npm install
npm run dev
```

Create a `.env` file first:

| Variable | What it is for |
| --- | --- |
| `MONGO_URI` | MongoDB connection string. Without it the public pages show the copy in `src/server/queries/fallback.ts`. |
| `NEXTAUTH_SECRET` | Signs admin sessions. |
| `NEXTAUTH_URL` | The site's address, in production. |
| `MAILUSER`, `MAILPASS` | Zoho SMTP account that forwards contact messages. |

Other commands: `npm run build`, `npm start`, `npm run lint` and `npm run type-check`.

`scripts/seed.ts` fills the services and standards collections. **It deletes what is
in them first.** Run it with `npx tsx scripts/seed.ts`.

## Where things are

```
src/
  app/
    (site)/        public pages: home, project, about, contact
    (auth)/        login
    admin/         the admin: dashboard, project, content, contact
    api/           JSON endpoints used by the forms
  components/
    flags/         signal flags, still and waving
    motion/        page transition, link and picture reveal
    layout/        header and footer
    ui/            fields, theme toggle, toasts
    home/ projects/ about/ contact/ admin/    one folder per area
  server/          server only: database, models, queries, mail, auth
  lib/             shared helpers: flags, skills, dates, text, validation
  types/
scripts/           one-off scripts
docs/              design guide
```

Public pages refresh from the database at most once a minute.
