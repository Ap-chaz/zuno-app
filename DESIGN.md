# ZUNO marketing site: design rules

> **Current direction (31 December 2026):** the site follows the homepage in
> `src/components/site/home-b/`. Where this file disagrees with it, the homepage
> wins: headings are weight 600, everything is Plus Jakarta Sans, and there are no
> mono labels. The other public pages are built from `src/components/site/page/`
> (page parts, policy layout, sign-in frame). Rules there: one gold button beside
> one underlined link, thin rules instead of boxed cards, real photographs, and at
> most one blurred-photo panel per page.

White page, navy ink, one gold spark. Large quiet type does the talking; real
photographs and the movement of money do the persuading.

Applies to the marketing homepage, header and footer. The app (`/app`, `/seller`,
`/admin`) keeps its own look. Inspired by the restraint of Mollie's site, but the
palette, type, imagery and motion here are ZUNO's own.

The tokens live in `src/styles.css` under `.zuno-site`. Put that class on a
wrapper to opt a marketing page in.

## Colour

| Name  | Value                   | Use                                                 |
| ----- | ----------------------- | --------------------------------------------------- |
| Paper | `oklch(1 0 0)`          | Page background                                     |
| Sand  | `oklch(0.968 0.008 80)` | Cards and quiet panels. The only card fill on Paper |
| Navy  | `oklch(0.16 0.035 265)` | Text, buttons on light, full-width dark sections    |
| Slate | `oklch(0.45 0.025 265)` | Supporting text                                     |
| Line  | `oklch(0.9 0.01 80)`    | 1px dividers                                        |
| Gold  | `oklch(0.82 0.16 78)`   | The money. See below                                |

**Gold means money or the one action that moves it.** Use it for the coin, the
progress line, the primary button on dark sections and the logo. Never for a
card background, a decorative gradient or small text on white. If small text on
white must be gold, use `--gold-text`, which passes contrast.

Violet belongs to the app. It does not appear on the marketing site.

## Type

Plus Jakarta Sans for everything people read. JetBrains Mono for labels only.

| Role          | Class               | Size           | Weight | Line height | Tracking |
| ------------- | ------------------- | -------------- | ------ | ----------- | -------- |
| Hero, closing | `text-editorial-xl` | 40 to 88px     | 400    | 1.0         | -0.04em  |
| Section title | `text-editorial-lg` | 36 to 64px     | 400    | 1.04        | -0.035em |
| Statement     | `text-editorial-md` | 26 to 38px     | 400    | 1.18        | -0.025em |
| Card title    | `text-editorial-sm` | 22px           | 500    | 1.25        | -0.015em |
| Body          | default             | 16 to 18px     | 400    | 1.6         | 0        |
| Label         | `label-mono`        | 12px uppercase | 500    | 1.4         | 0.04em   |

Authority comes from size, not weight. No headline goes above 400, no card title
above 500.

## Shape and space

- Cards and photos: 16px radius. Buttons, inputs and the header: full pill.
- No shadows. Separate things with Sand, a 1px Line or empty space.
- Content width 1240px. Sections get 96px above and below on phones, 160px on desktop.
- Card padding 28px on phones, 36px on desktop.
- Never put a card inside a card.

## Components

- **Primary button on light:** Navy fill, white label, 48px high.
- **Primary button on dark:** Gold fill, navy label. One per section.
- **Secondary:** underlined text link with an arrow.
- **Section label:** number and name in `label-mono`, above the title.
- **Header:** solid white pill, 1px Line. Never translucent, so it stays readable
  over the dark sections.
- **Photo card:** photo fills the frame; one small navy caption chip at most.

## Imagery

Real people in real trade: a market stall, a doorstep handover. Natural colour,
no filters. No stock 3D, no coloured icon badges, no posed group shots on white.
Line icons are single colour, 1.5px stroke.

Never show press logos, testimonials or user counts that aren't true.

## Motion

Motion explains where the money is. It is never decoration alone.

- **Reveal:** 16px rise and fade, 420ms, once.
- **Hero:** stays pinned while the page slides over it.
- **Facts strip:** two rows drifting in opposite directions.
- **Vault diagram:** 8s loop. Coin leaves the chat, is held, then is paid out.
- **Steps:** gold line filled by scroll position.
- **Accordion:** 500ms height change, one open at a time.
- With reduced motion on, everything rests in its finished state.

## Voice

Short, plain, specific. Say what happens to the money. No hype.
