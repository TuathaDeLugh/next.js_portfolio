# Design guide

The owner's surname is Sailor and he works in Surat, an old port city. The site is
set in the **International Code of Signals**: the flags ships use to spell words and
send messages. Flags are the one loud element. Everything around them is quiet:
flat colour, one typeface, generous space.

## Colour

Defined in `src/app/globals.css` and `tailwind.config.ts`.

| Class | Light | Dark | Use |
| --- | --- | --- | --- |
| `ground` | sea mist | night navy | page background |
| `surface` | white | navy | inputs, admin panels |
| `ink` / `soft` | navy / slate blue | near white / pale blue | text, secondary text |
| `line` | grey blue | blue | dividers, only where rows need separating |
| `action` / `on-action` | flag blue / white | flag yellow / navy | buttons, link underlines, focus |
| `danger` | red | pink | errors and destructive actions |
| `flag-blue` `flag-yellow` `flag-red` `flag-navy` | fixed | fixed | large blocks of colour |

Text on `flag-yellow` is always `flag-navy`. Text on `flag-blue`, `flag-red` and
`flag-navy` is always white.

## Type

One family, Archivo. Headings add `.hull`, the wide heavy cut that looks like a name
painted on a ship. Sizes: `text-display` (one per site: the home page), `text-title`,
`text-heading`, `text-lead`, `text-body`, `text-small`. Nothing smaller than `text-small`.

## Layout

`.wrap` sets the gutter and maximum width. Left-aligned. Running text stays under
`max-w-text`. Vertical rhythm between sections: `py-20 lg:py-32`. Big colour blocks run
edge to edge. Square corners everywhere; the only shaped element is the swallowtail
button. No shadows and no gradients.

## Flags

- `Flag`: one still flag. `Hoist`: a word. `WavingFlag`: ripples like cloth.
- A flag must mean something. It spells a letter, or carries its official meaning
  (`FLAGS[letter].meaning` in `src/lib/flags.ts`), and nearby text says which.
- A project flies the flag of its initial: `flagFor(project.title)`.

## Motion

- `TransitionLink` for every link between public pages.
- `Unfurl` for pictures as they scroll into view. Text never waits for an animation.
- Hover and press feedback under 300ms, `ease-out`, transform or clip-path only.
- `prefers-reduced-motion` always gets the finished state.
- The admin has no decorative motion.

## Words

Plain, specific, first person on public pages, sentence case. A button says what it
does ("Send message") and the confirmation repeats it ("Message sent"). Errors say what
happened and what to do next. Never state a number, client, result or skill that is not
in the database or already on the site.

## Not allowed

These are what made the previous version look machine-made:

- small labels or pills above headings, numbered markers, all-caps labels
- monospace type, `//` or `·` separators, `→` on links and buttons
- gradient or differently coloured words inside a heading
- grids of identical rounded cards, glows, glass, particles, custom cursors, sounds
- pulsing status dots, live clocks, invented metrics
- words such as architect, artifact, telemetry, transmission, craft, cinematic, seamless
- fade-and-slide-up on every section
