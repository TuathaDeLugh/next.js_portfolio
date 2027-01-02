# Working on this site

## Rules
- Facts come only from `src/content` and what the owner saved on `/admin`. Never invent a job, number, client, quote, date or skill. Leave a missing one out.
- TypeScript only. No new runtime package without asking.
- Secrets live in `.env.local`. Never log a message from the contact form.
- The forest is continuous: one root layout, one canvas, never rebuilt. Use `Go` from `src/components/forest.tsx` for links between pages.
- Every page has to work with Motion off, without WebGL, without JavaScript, by keyboard alone and at 320 px.
- Words: first person, short, plain, sentence case. Contrast 4.5:1, or 3:1 for large headings.

## Where things are
- `src/forest` is the scene, with no React in it.
  - `places.ts` is the map: camera poses, leaves, animal homes.
  - `journey.ts` and `flight.ts` are the camera's maths. `grow.ts` plants everything, zone by zone. `scene.ts` draws it.
  - `kit.ts` holds the light, mist and ink that every shader ends with.
  - `sculptor.ts` is a worker that models the sloth and the jaguar.
- `src/lib/pilot.ts` joins pages, scene, scroll and history. `ticks.ts` turns a push of the wheel into one stop.
- `src/content/live.ts` is what the site says now: the files, or what was saved on `/admin`. Import words, projects and jobs from there. They change while the server runs, so read them while drawing, or inside `whenRead`. Every page first awaits `latest()` from `src/server/site.ts`.
- `src/content/garden.ts` has the words of `/garden` and what the forest knows of it. `src/server/garden.ts` counts my commits on GitHub and reads the visitors' flowers, and `src/forest/plants/garden.ts` plants both. A visitor's note stays unseen until the owner says yes on `/admin/garden`, and is never logged. Of GitHub it only shows totals and links to repositories, never another account's name or a single commit.
- `src/admin/fields.ts` describes every field the owner can change. The form and its checks both come from it. `src/server` has the database, the sign-in and the bucket.
- `src/components/Frame.tsx` puts the saved words in place and leaves the forest out of `/admin`.
- `src/components/Shell.tsx` holds the canvas, header, map, settings and music.
- `scripts` are browser checks. `browser.ts` is the driver.

## Traps
- **The shaft.** The camera stays within 6.6 m of x = z = 0, and nothing solid may enter. `grow.test.ts` checks it.
- **Room for the leaves.** A project's leaf swings back and up while it opens. `sweeps()` in `leaf.ts` knows the space it needs. Anything solid planted near one goes through `aside()`, `lifted()` or `holding()` in `grow.ts`. `grow.test.ts` checks it.
- **Shader branches.** On Windows, a slope (`dFdx`, `fwidth`) or a texture lookup inside an `if` makes every pixel run both sides. It halved the frame rate once. Keep them outside, as `air()` does.
- **Draw order.** three.js sorts solid things by material before distance. `see()` in `scene.ts` sets `renderOrder` so the nearest is painted first.
- **Server actions** can be called by anyone. Each one in `src/admin/actions.ts` asks `isOwner()` first.
- **The database** is shared with the old site. Only touch collections that start with `forest_`.
- **The bucket** lets anyone write to it. Read from it only through `get()` in `src/server/bucket.ts`, which checks the file. Only touch `portfolio/forest`.
- **Workers.** The file that starts a worker must not be imported by that worker, or the build never ends. What a worker needs from the kit is in `numbers.ts`, without three.js.
- **Big shaders.** Windows unrolls every loop, so one large shader can hold up the first picture on its own. Split it with `defines`, as `sky.ts` does.
- **New objects** have to be compiled before they show, or the first flight stutters. `grow.ts` and `warm()` do that.
- **Words over the forest** need `data-words` on their box, which calms the picture behind them. At most two boxes a stop.
- **Two checks at once** share the graphics chip. Measure frame rates with nothing else running.
- In Git Bash an argument that starts with `/` is rewritten, so the scripts take pages without it, and home is a dot.
- Run the tests from PowerShell. From Git Bash, Vitest sometimes fails to start with `reading 'config'`, and every file looks broken.
