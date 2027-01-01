# Working on this site

## Rules
- Facts come only from `src/content`. Never invent a job, number, client, quote, date or skill. Leave a missing one out.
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
- `src/components/Shell.tsx` holds the canvas, header, map, settings and music.
- `scripts` are browser checks. `browser.ts` is the driver.

## Traps
- **The shaft.** The camera stays within 6.6 m of x = z = 0, and nothing solid may enter. `grow.test.ts` checks it.
- **Shader branches.** On Windows, a slope (`dFdx`, `fwidth`) or a texture lookup inside an `if` makes every pixel run both sides. It halved the frame rate once. Keep them outside, as `air()` does.
- **Draw order.** three.js sorts solid things by material before distance. `see()` in `scene.ts` sets `renderOrder` so the nearest is painted first.
- **New objects** have to be compiled before they show, or the first flight stutters. `grow.ts` and `warm()` do that.
- **Words over the forest** need `data-words` on their box, which calms the picture behind them. At most two boxes a stop.
- **Two checks at once** share the graphics chip. Measure frame rates with nothing else running.
- In Git Bash an argument that starts with `/` is rewritten, so the scripts take pages without it, and home is a dot.
- Run the tests from PowerShell. From Git Bash, Vitest sometimes fails to start with `reading 'config'`, and every file looks broken.
