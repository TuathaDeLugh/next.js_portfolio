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
- Settings: Music (starts at the first click or key, never restarts), Motion, Scroll jump (hidden on touch), Field notes (an ink drawing with species names). All of them are kept in local storage. There's no music button in the header, because the owner didn't want one.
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
- 143 tests pass, including the ones that nothing solid stands in the camera's shaft or in the way of an opening leaf.
- `npm run walk`: every page through its links, back, forward, and two links in one flight. Same canvas, no reload, no second loader, no errors.
- One push of the wheel at a time reaches every stop from Home to Contact, and a push up goes back.
- Every address opens alone and after a refresh. 320 px fits. The keyboard reaches everything with a visible focus.
- Motion off changes place in about 0.1 to 0.5 s. No WebGL and no JavaScript both show the words and a picture.
- Contrast passes on all the main pages and Vibe Message, at 1440 and 390 px. The other project pages weren't measured.

## Left, in this order

On 1 January 2027 the owner asked for a **high-detail, over-engineered 3D world**. All of it is merged and committed, one part at a time. Only the last of those commits is meant to build by itself, because the parts lean on each other. The work moved that day to an i7-14700 with an RTX 3060 and a UHD 770. `GPU=low` makes every check draw with the built-in chip.

`src/forest/quality.ts` picks `plain` (built-in graphics, phones) or `rich` (a real graphics card) once at the start, and everything made with `air` can read `air.quality`. `?detail=rich` or `?detail=plain` asks for one.

1. **First loads**, on 2 January 2027: on the RTX with nothing cached, Home is up in 1.7 s (was 4.4), About in 3.6 (5.7) and Work in 4.5 (8.4). The UHD 770 was measured shortly before the end: Home 2.3 (4.0) and Work 3.7 (6.3). The page still stands still for up to 1 s in there, where it was 1.5 to 1.8. Measured with `node scripts/load.ts 3 . about work`. What's left is mostly growing the plants in the page itself, which could move to a worker too.
2. First flights have single gaps of 139, 222 and 354 ms while the rest grows. Before, the worst was 174.
3. A thin trunk shows a cut top at the lower right of the first stop of About.
4. Experience is the heaviest page on built-in graphics, at 72 fps with 257,000 triangles. Plain About fell from 350,000 to 215,000.
5. Not looked at since the merge: every later stop, field notes, and phones (except the opening). Contrast on phones was measured before the merge only.
6. The finishing pass has no shadow map, only shade between near things. The far macaws are as they were.
7. Never tried: a real phone, Firefox and Safari, a real mail account, the music by ear.

### The admin page
Added on 1 January 2027, when the owner asked for it back. README.md says how to use it. MongoDB and an inbox were the owner's choice, and `mongodb` is the only new package.
- `scripts/admin.ts` passes: sign-in, all parts at 320 px, adding a project with a picture, a new name, a refused address, the forest with six leaves, a visitor from before the save, the inbox, going back, and saving while signed out. It ran on a local database made for it.
- The owner found the first version too bland. It now has an overview, icons, the still pictures of the forest behind the menu, titles and sign-in page, and thumbnails in the lists. Anything that deletes or replaces something asks first, in a popup (`src/admin/Sure.tsx`).
- Projects and earlier projects are on one part of it, and each can be moved to the other list (`src/admin/move.ts`). An earlier project carries its whole self along in `was`, for the way back. `latest()` takes that off, so visitors never get it.
- The shaft stays clear with 1, 2, 5 and 8 projects. Only six were looked at in pictures.
- With the database down, pages that were already made stay up. `/admin` and uploads answer 500. With the bucket down, a picture nobody kept a copy of answers 502.
- **The bucket.** The owner asked for uploads and the built-in pictures to be in their own bucket, bucket.umangsailor.com. Both are, in `portfolio/forest`, and `/files/<id>` reads them from there. The old site's files are in `portfolio/projects`. The still pictures, link previews and icons stay with the code, because `npm run stills` makes them for each build.
- One upload from before is in the bucket and also still in the database, for a deployment with the older code. Its `bytes` can go once the new code is live.
- **The bucket is open**: anyone can list, replace and delete files. It needs a key on its server. Then set `BUCKET_KEY` here and on the host.
- The owner still has to run `npm run password`, and add `MONGO_URI` and `ADMIN_PASSWORD_HASH` to the host. The owner's real database has saved versions since 1 January 2027.
- A project added there uses the still picture and link preview of `/work`, because `npm run stills` only makes them for what the code knows.
- Links to other sites open in a new tab where there's a mouse, and in the same tab on phones.

### Leaves open every time
On 2 January 2027 the owner asked for the leaf to open at each visit, not once a tab, and for it to stop going through the tree behind it.
- A leaf rolls up behind whoever moves on, and opens again when they come back. From `/work` into the same project it stays open. The end of a project page opens the next project's leaf, which stays open on the way there. With Motion off it's simply open.
- The tree through the first leaf was the jaguar's, 31 m tall. It now leans out of the shaft. A tree fern, the frogs' stalks and two branches had the same fault at other leaves.
- Tested with 1, 2, 5, 6 and 8 projects, and looked at with 5 at 1440 px on the dev server. From 6 projects the animals in the corners move up. New stills weren't made after this.

### The garden
- The owner asked for a visitor garden with approval on `/admin`, and a forest that grows from their GitHub and SailorLabs'. The commits are on `/garden`, between Experience and Contact. Its button opens `/garden/plant`, with the form and the notes. Scrolling on from either goes to Contact. `walk()` in `live.ts` puts the garden in the order, because `WAY` is saved on `/admin` and doesn't know it. On the vine its knot is on the way up from Experience to Contact.
- All of `sailorlabs-in` counts, because the owner says it's all theirs. On 2 January 2027 it had 1621 commits, and `TuathaDeLugh` had 510 in their own repositories. Show totals and links to repositories only: no other account's name, and no link to a single commit. The organisation `SailorLabs` is a different, empty one.
- The owner found 1621 hot lips too many. Every hundred small ones are now one of medium size (`BUNCH` in `src/content/garden.ts`).
- Each plant's spot comes from its number, so a new commit moves none of the others. More than 3000 ferns aren't drawn.
- GitHub sometimes marks an answer as incomplete. Those are thrown away, and it's asked once more.
- Tested on a throwaway MongoDB: sending, waiting, planting, taking down, links and other sites refused, three flowers per visitor in ten minutes. Looked at 1440 and 320 px.
- Its words can't be changed on `/admin` yet.
- The branch of night flowers on Contact grows out of its bough as night falls and draws back at dawn (`grow()` in `flowers.ts`). It used to pop in and out.
- Music: checked as a slow laptop and a tablet over the network, with a browser that blocks sound until a gesture. It starts 1 to 2.5 s after a click or tap. Scrolling alone never starts it, and no browser allows that.

### How it loads
- Shaders are compiled while the next zone is still growing, and everything for the first place is asked for at once.
- Leaves and bark are painted in three workers (`painter.ts`, `timber/painting.ts`).
- The sky starts with the part its place can show. The whole of it follows in the background (`complete()` in `sky.ts`).
- High up on `/work` nobody waits for the floor. Somebody who races down right after loading sees mist for about 0.3 s.
- The rest of the forest is grown after about 22 s on Home, in small steps. A flight hurries what it needs.
- After this: 145 fps on Home and Work, memory level over 25 flights, and `npm run walk` passes with 167 ms as its longest frame.

### Birds on the first screen
The owner asked for more of them, close by. `createCloseBy()` in `macaws.ts` makes two flocks: blue-and-yellow macaws that wheel over the kapok, and cobalt-winged parakeets that cross above and rise over any macaw in their way. On a phone both fly in the sky above the name. Two more toucans sit on the limb. The flocks stay away at night. Measured with them, at rest: 143 to 145 fps on the RTX (1440 and 390 px wide), 72 on the UHD 770 for Home and Contact, as before.

### Branches
The owner calls `develop` the deployment branch, but Vercel only makes a preview of it. umangsailor.com is built from `master`, which still has the old site (8439c4b, May 2026). On 1 January 2027 this branch was merged into the local `develop`, with this branch's files only and the old history kept. The owner then said yes to adding the birds and pushing it. Ask again before the next push. The host needs `MONGO_URI` and `ADMIN_PASSWORD_HASH`.

### The opening
`Loader.tsx` shows a tree that grows with the real loading steps (`lib/loading.ts`), then opens onto the forest. `lib/sprout.ts` draws it, in a worker (`lib/sprouter.ts`) where there can be one. Skip, Escape or Tab ends it, and after 15 s it ends by itself. If no script ever runs, CSS takes it away after 7 s. Its class is `sprouting`, because `/work` already has an `opening`.

### Measured after the merge, 1440x900
RTX 3060, rich: 143 to 145 fps on Home, About and Work, with 1.6 to 2.4 million triangles. UHD 770, plain: Work 143, Home, About and Experience 72. All at density 1.

### Settled on 1 January 2027
- **Speed.** `20c70db` and `df79d97` measured the same on the UHD 770, three rounds each in turn: Home, Work and Contact 141 to 145 fps, About and Experience 72, all at density 1, up in 0.4 to 1.6 s. So the last changes did not slow it. The old computer being hot or busy is the likely cause, but that can't be checked from here.
- **Walk** passes, with 56 ms as the longest frame in most first flights and 174 ms into the first project page, on the RTX.
- **The calm** spares the screenshot only at the stop that shows it (`uSpare`).
- **Field notes** were looked at on About and Experience. Names and years read well on their paper.
- `scripts/hardy.ts`: a lost WebGL context comes back with the same picture, a hidden tab finishes its flight, memory levels off at 17.5 MB over 25 flights, and a message really goes through SMTP (to a mail server inside the check), with its star.
- Contrast passes on all the main pages, Vibe Message and Blog Forge at 1440 px, after the merge.

## Ask the owner

- Which years were the studies, when was each project made, and what exactly was the owner's part in each?
- Is "I built" right for the SailorLabs projects (Vibe Message, RelayFlow, EJS Viewer)?
- Is the RelayFlow screenshot fine to show? It's a real group chat, and a picture inside it shows the name of a work project.
- Does the LinkedIn link open the right profile? It was never tested.
- Left out because nothing backed them up: "15+ projects", "3+ years" and "24 hours". The phone number was left out too. Should any come back?
- `blogforge.umangsailor.com` and `spiritedscore.umangsailor.com` didn't resolve, so the site links to `blogforge.in` and `spiritedscore.vercel.app`. Is that right?
- The old site's collections are still in the database. Can they go once this site is live?
