# Umang Sailor's portfolio

Several pages standing in one rainforest. A single three.js scene runs behind every page and never stops: following a link flies the camera through the trees while the words change. The work, the story and the contact form are ordinary HTML on top, so the site also reads without WebGL and without JavaScript.

Next.js (App Router), React, TypeScript, three.js, plain CSS and Vitest.

## Run it

Needs Node 24 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

```bash
npm run build && npm start
npm run typecheck
npm test
```

## Contact form

Copy `.env.example` to `.env.local` and fill in an SMTP account.

| Name | What it is |
| --- | --- |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | The mail account that sends. Port 587, or 465 for TLS from the start. |
| `CONTACT_FROM` | Who messages come from. `SMTP_USER` if left out. |
| `CONTACT_TO` | Where they land. The address in `src/content/me.ts` if left out. |
| `SITE_URL` | The site's public address, for link previews and the sitemap. |

Until `SMTP_HOST` is set, the form offers the visitor's own mail app instead.

## Change the words

Everything that's written on the site is in `src/content`: `me.ts`, `jobs.ts`, `projects.ts` and `pages.ts`. A new project there gets its own leaf, page and flower.

After a change to how a page looks, make its still pictures and link previews again, with the site running:

```bash
SITE=http://localhost:3000 npm run stills
```

## Check it in a browser

These drive the Chrome or Edge that's already installed. Set `SITE` to where the site runs.

```bash
npm run walk                                   # every link, back and forward: same canvas, no reload
node scripts/modes.ts <folder> direct still    # refresh, Motion off and more; the file lists every part
node scripts/speed.ts 1440x900 . about work    # frame rates at rest
```
