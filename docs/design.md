# Design guide

The site opens on the owner's studio portrait with his name set very large behind
him. That is the one bold moment. Everything after it is calm: plain ground, one
typeface, wide margins, and the project screenshots as the only other strong colour.
The green comes from his shirt and the greys from the studio wall.

## Colour

Defined in `src/app/globals.css` and `tailwind.config.ts`.

| Class | Light | Dark | Use |
| --- | --- | --- | --- |
| `ground` | cool off-white | green black | page background |
| `surface` | white | dark green grey | alternate sections, inputs, admin panels |
| `ink` / `soft` | near black / grey green | near white / pale green | text, secondary text |
| `line` | pale grey | dark grey green | dividers |
| `action` / `on-action` | bottle green / white | pale green / near black | buttons, focus |
| `danger` | red | pink | errors and destructive actions |
| `brand` / `brand-soft` | fixed | fixed | large green areas and the quieter text on them |

Text on `brand` is white or `brand-soft`. There is no second accent colour.

## Type

One family, Schibsted Grotesk. Headings add `.heading` (semibold). Sizes: `text-title`,
`text-heading`, `text-lead`, `text-body`, `text-small`. Nothing smaller than
`text-small`. Only the name in the hero is set larger than `text-title`.

## Layout

`.wrap` sets the gutter and maximum width. Left-aligned. Running text stays under
`max-w-text`. Vertical rhythm between sections: `py-20 lg:py-32`. Pictures have square
corners; buttons and inputs have a 4px radius. No shadows and no gradients.
`.rule` draws the line above a row.

## Motion

- Hero: the two words of the name come out from behind the portrait, once.
- Projects on the home page: pictures stack over each other as you scroll.
- `ProjectPicture`: a project's screenshot travels to its place on the next page.
  `PageFade` crossfades the rest. Both use the browser's view transitions.
- `.reveal` for pictures and `.rule` for lines are tied to the scroll position. Text
  never waits for an animation.
- All of it is CSS. Browsers without a feature show the finished state, and so does
  `prefers-reduced-motion`.
- The admin has no decorative motion.

## Portrait

`public/portrait.webp` is `public/photo.jpg` with the studio wall removed. A new photo
needs the same treatment: transparent background, trimmed to the person.

## Words

Plain, specific, first person on public pages, sentence case. A button says what it
does ("Send message") and the confirmation repeats it ("Message sent"). Errors say what
happened and what to do next. Never state a number, client, result or skill that is not
in the database or already on the site.

## Not allowed

- small labels or pills above headings, numbered markers, all-caps labels
- monospace type, `//` or `·` separators, `→` on links and buttons
- gradient or differently coloured words inside a heading
- grids of identical rounded cards, glows, glass, particles, custom cursors, sounds
- pulsing status dots, live clocks, invented metrics
- fade-and-slide-up on every section
