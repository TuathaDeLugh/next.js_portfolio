# Umang Sailor's portfolio

A portfolio with its own admin, built with Next.js 16, React 19, Tailwind CSS and
MongoDB. Colours, type, motion and wording rules are in
[docs/design.md](docs/design.md).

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
    layout/        header and footer
    ui/            fields, theme toggle, toasts
    home/ projects/ about/ contact/ admin/    one folder per area
  server/          server only: database, models, queries, mail, auth
  lib/             shared helpers: skills, dates, text, validation
  types/
scripts/           one-off scripts
docs/              design guide
```

Public pages refresh from the database at most once a minute.
