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

Every message is also kept in the inbox on the admin page, once there's a database. Without `SMTP_HOST` it's only kept there. With neither, the form offers the visitor's own mail app instead.

## The admin page

`/admin` changes every word, project, job, link and picture without touching the code. Saving shows on the site at once, and the forest grows a leaf and a flower for each project. It also has the inbox, and the last 40 versions to go back to.

```bash
npm run password   # asks for a password and puts its hash in .env.local
```

It needs `MONGO_URI` and `ADMIN_PASSWORD_HASH` in `.env.local`, and the same two in the host's environment variables. What it keeps is in the collections `forest_versions`, `forest_uploads`, `forest_letters`, `forest_flowers` and `forest_growth`.

## The garden

`/garden` plants a small hot lips for each public commit in `sailorlabs-in` on GitHub, turns every hundred of them into a medium one, and plants a fern for each one by `TuathaDeLugh` in their own repositories. The accounts are in `src/content/garden.ts`. It counts about once an hour, and keeps the last count for when GitHub doesn't answer. It needs no key. If the host shares its address with busy neighbours, put a `GITHUB_TOKEN` without any permissions in its environment variables.

Visitors can plant a flower with a note at `/garden/plant`. Nobody sees it until you press "Plant it" on `/admin/garden`.

## Pictures

Pictures and PDFs are in the bucket at `bucket.umangsailor.com`, in `portfolio/forest`. The site hands them out itself, at `/files/` and a name made from what's in the file, and refuses one that was changed in the bucket. `forest_uploads` notes where each upload is.

| Name | What it is |
| --- | --- |
| `BUCKET_URL` | Another bucket with the same API. `https://bucket.umangsailor.com` if left out. |
| `BUCKET_KEY` | Sent as `Authorization: Bearer ...`. The bucket doesn't ask for one yet. |

The pictures the site starts with have their originals in `src/content/images`. This sends the ones that are missing or were changed in the bucket:

```bash
npm run pictures
```

## Change the words in the code

The words the site starts with are in `src/content`: `me.ts`, `jobs.ts`, `projects.ts` and `pages.ts`. Once something was saved on the admin page, the saved words are shown instead, and changes to these files only show after "Go back to this" under "What the code says" in Earlier versions.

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
node scripts/load.ts 3 . about work            # how long a first visit takes, with nothing cached
PASSWORD=... node scripts/admin.ts <folder>    # the whole admin page, on an empty database and a bucket of its own
```
