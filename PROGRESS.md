# Continue the progress

You're taking over a portfolio site that works but isn't finished. This file is the brief, the state and the list. Read `AGENTS.md` for where things are and the traps, and `README.md` for how to run it. Last updated 1 January 2027, on the branch `feat/forest-portfolio`. The old portfolio is on `master`.

Start with `npm install`, `npm run typecheck`, `npm test` and `npm run build`. All of them passed when this was written.

## The brief

A personal portfolio for Umang Sailor: several pages, all standing in one rainforest. One three.js canvas sits behind every page and never stops. Following a link flies the camera through the trees while the words change. **The one thing to get right: the forest is continuous.** No reload, blank frame, second loader, cut in the music, or animal that vanishes because the address changed.

| Page | Place |
| --- | --- |
| `/` | 52 m up, dawn |
| `/about` | 38 to 30 m, a seed pod for each skill group |
| `/work` | 24 to 3 m, a rolled leaf for each project |
| `/work/[project]` | the leaf fills the view and uncurls, then the full story and the next project |
| `/experience` | 1.5 m, the rings of a fallen giant are the years |
| `/contact` | 50 m, night, a flower for each project, fireflies, the form |
| not found | thick mist, the guide beside a way home |

**Four key moments**
1. The flight between pages: 1.2 to 2.5 s, one smooth curve.
2. The uncurling leaf: the screenshot ends flat, sharp and undistorted, with nothing over it. Opening a project flies to the very leaf that was clicked.
3. The rings: one a year, from real dates. Light travels outwards with the scroll and each job wakes at its ring.
4. The ending: flowers of visited projects are open. After a message is really sent, one firefly climbs and becomes a star. Not if sending fails.

**Has to hold**
- Every page ends with a real link to the next place. With Scroll jump on, a new push after the last stop has settled follows it, and a push up from the first stop goes back. The tail of a trackpad swipe never does.
- The hummingbird leads flights, never covers words, shows on phones only in flights, and sleeps at `/contact`. Animals stay on the side away from the words.
- Settings: Music (starts at the first click or key, never restarts), Motion, Scroll jump (hidden on touch), Field notes (an ink drawing with species names, off at each visit).
- Works with Motion off, no WebGL, no JavaScript, keyboard only, and at 320 px. Contrast 4.5:1, or 3:1 for large headings.
- 60 fps on an ordinary laptop with built-in graphics, at least 30 on a mid-range phone. Memory levels off. Nothing passes through anything.
- Looks: observed, like gouache. Strong colour only for living things and the one main button. No wood planks, vine borders, glass cards, gradient text or glowing outlines.
- Words: first person, short, plain, sentence case, no buzzwords, no jungle puns in headings.

**Limits the owner set**
- Facts come only from `src/content`. Never invent a job, number, client, quote, date or skill.
- TypeScript everywhere. No new runtime dependency without asking.
- Don't deploy, and don't merge to `master`, unless the owner asks.
- No `Co-Authored-By` line in commit messages.
- Home shows Vibe Message, RelayFlow, EJS Viewer and Keyboard Tester. The other projects are on `/work`.

## Done and checked

In Edge on an i7-8700 with Intel UHD 630, production build, 1440×900 unless it says otherwise.
- Every page, the four moments, the animals, music, settings, contact form, sitemap, still pictures and link previews are built.
- 64 tests pass, including the one that nothing solid stands in the camera's shaft.
- `npm run walk`: every page through its links, back, forward, and two links in one flight. Same canvas, no reload, no second loader, no errors.
- One push of the wheel at a time reaches every stop from Home to Contact, and a push up goes back.
- Every address opens alone and after a refresh. 320 px fits. The keyboard reaches everything with a visible focus.
- Motion off changes place in about 0.1 to 0.5 s. No WebGL and no JavaScript both show the words and a picture.
- Contrast passes on all the main pages and Vibe Message, at 1440 and 390 px. The other project pages weren't measured.

## Left, in this order

1. **Speed isn't good enough, and the numbers don't agree.** At rest, Home and Work once measured 100 fps, Experience and Contact 50, and About 33. In the last runs, with no change meant to slow it, Home, About and Experience were all at 33 with the picture at 60% density. First loads went from 2 to 5 s up to 7 to 14 s. Find out first whether the computer was hot or busy, or whether the last changes did it: measure this commit and `df79d97` in turn, a few times each, with nothing else running (`scripts/speed.ts`). The suspects are in `src/forest/scene.ts`:
   - `rehearse()` now compiles one piece at a time in the background and waits while the camera flies. Pieces someone is waiting for go together.
   - `see()` sets `renderOrder` so the nearest is painted first. It helped About by about 5 ms, but timings on this chip wander by as much.
2. **About is the heaviest page.** Of about 26 ms a frame, 12 go on corners before any pixel is painted (345,000 triangles). Fewer triangles in the far trees is the likeliest gain. `scripts/cost.ts` times each part, against the development server.
3. **Flights draw at 18 to 39 fps**, with single gaps up to 0.4 s in the first ones while the rest of the forest still grows. Run `npm run walk` again first: it passed before the last edit to `rehearse()` and the calm, and hasn't been run since.
4. **The calm behind the words washes over the lower edge of the screenshot on short phones** (390×690). Exempting the picture everywhere was tried and taken back, because on a project's second stop the bright picture then stands behind the words. It should be exempt only at the stop that shows the picture.
5. Look at the field notes again. Species names, years and flower names got a paper backing, which nobody has looked at since.
6. Never tried: a real phone, Firefox and Safari, a message really sent through SMTP and the star after it, the music by ear, memory over many visits, a lost WebGL context, a hidden tab.
7. Looks that could be better: the round tree crowns resemble clipped hedges, and the guide's branch shows a cut end at the lower right of Home.
8. Ants were cut. The brief allowed it.

## Ask the owner

- Which years were the studies, when was each project made, and what exactly was the owner's part in each?
- Is "I built" right for the SailorLabs projects (Vibe Message, RelayFlow, EJS Viewer)?
- Is the RelayFlow screenshot fine to show? It's a real group chat, and a picture inside it shows the name of a work project.
- Does the LinkedIn link open the right profile? It was never tested.
- Left out because nothing backed them up: "15+ projects", "3+ years" and "24 hours". The phone number was left out too. Should any come back?
- `blogforge.umangsailor.com` and `spiritedscore.umangsailor.com` didn't resolve, so the site links to `blogforge.in` and `spiritedscore.vercel.app`. Is that right?
- The old admin pages and database code aren't on this branch. Are they still needed?
