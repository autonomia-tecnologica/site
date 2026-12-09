# Design

Short notes on why the site looks the way it does. Tokens live in `src/styles/tokens.css`;
`scripts/check_contrast.py` checks them.

## Colors are tokens

Colors and font families are written only in `src/styles/tokens.css`. Everything else uses
`var(--token)`. Tokens are semantic (`--color-text`, `--color-link`), not named by hue, so a
scheme change touches one file.

## Two schemes

- Dark is the default and the reference. Values are on `:root`.
- Light applies when the system asks for it (`prefers-color-scheme: light`), unless the visitor
  forced dark.
- `data-theme="light"` or `data-theme="dark"` on `:root` lets the visitor force a scheme.
- The light values are written twice in `tokens.css` (media query and forced attribute).
  `check_contrast.py` fails if the two copies differ.
- The light scheme keeps the same flat purple identity: a very light lilac page (`#f7f3ff`), the
  same purple `#7c3aed` for accents and links, and a soft lilac surface. Both schemes pass the
  contrast checks.

## Background and identity colors

- The page is flat: `--color-bg` is one solid color in each scheme (`#14101f` dark, `#f7f3ff`
  light). There is no radial gradient, no glow, no `background-attachment`, no texture and no
  shadow. Depth comes from the thin borders, the surfaces (`#1f1730` dark, `#f3edff` light) and
  the low-alpha vortex on the cover pages.
- The purple of the mark is `#7c3aed` (`--color-accent`, `--color-button`). Text on the button is
  white (`--color-on-accent`, 5.7:1). On dark, the accent has 3.3:1 on `--color-bg`: graphics and
  large text only. Links and small accent text use `--color-accent-text` and `--color-link`
  (`#a78bfa` on dark, about 6.9:1; `#7c3aed` on light).
- The header and the footer are transparent, so the page background shows behind them on every
  page.
- The home pill button is a muted surface (`--color-surface`) with a thin border, no gradient and
  no shadow. It is 46 px high and 16 px type, so it reads as a secondary action under the title.
  Hover moves only the border to the accent.

## Vortex background

A light canvas animation behind the cover pages, drawn by `src/scripts/vortex.js` (2D canvas, no
library). It replaces the old water shader.

- **Where:** only on the presentation pages, Home and About (`data-cover` on `<body>`). Articles,
  the article page, the manifesto, the projects page and the knowledge graph keep the flat
  background, so nothing moves behind the reading. The canvas is part of the page's vortex block,
  outside `<main>`, so the router swaps the content without reloading it.
- **What it does:** three soft Archimedean spiral arms in two low-alpha layers, 0.13 and 0.06, in
  `--color-accent`, with the stroke fading at the center and at the outer edge. One turn takes about
  3.5 minutes. The center drifts at most 4.5% of the short side toward the pointer, eased over about
  two seconds, and a click sends one slow ring from the pointer that fades over four seconds. No
  flash, no snap, no line thickening; no text moves.
- **Performance:** DPR capped at 1.5, `requestAnimationFrame`, paused while `document.hidden`.
  Under `prefers-reduced-motion` it draws one still frame and stops. Below 780 px it draws one
  still frame at the size of the window. A canvas with `data-vortex-static` always gets the still
  frame.
- **Screensaver:** the hidden `/screensaver/` page runs the same `vortex.js` in full screen
  (`data-screensaver` on `<html>`), with the symbol centered at 62vmin. `screensaver.js` asks for
  full screen on load and on the first gesture. Reduced motion is ignored there because the page
  is recorded.
- **Text stays still.** The canvas sits behind the content with `z-index: -1` and
  `pointer-events: none`; it never covers text or buttons.

## Home hero

- The hero is one screen, not a scrolling cover: the title, the project definition and the three
  channel buttons fit the first viewport. The lead is the definition, not a slogan, because it says
  what the project does; the manifesto keeps the longer explanation.
- The lead is `clamp(20px, 1.7vw, 24px)` with a 1.32 line height; at 1280 x 650 it is five lines and
  the buttons end at 618 px. The 47% column keeps the text left of the symbol, which is absolute
  inside the hero and scrolls away with the cover.
- Below 780 px the top padding is `8vh` so the definition and the buttons stay above the fold on a
  360 x 740 screen; the symbol sits behind the buttons, never behind the paragraph.

## Header and footer

- **Header:** scrolls with the page. It has no fill of its own: the flat page background is behind
  it on every page, so the bar and the page are the same surface. Because it is see-through, it
  cannot stay pinned: the text would pass under it, so the whole page moves and nothing scrolls
  behind the bar. The links sit close to the logotype, with the same small gap
  between all of them (no `auto` margin before the first link), and the theme button keeps the far
  right.
- **Phone menu:** below 780 px the panel is a full-width sheet attached under the header row, not
  a floating card: it takes the `--color-bg` fill, one thin rule on top, no radius. A click anywhere
  outside it, a link in it, a page change, Esc or a wider window closes it.
- **Footer:** the credits centered under a thin rule, with a small vertical padding, and no feed
  link. It is transparent, so the page background shows through it, and sits at the end of the
  page, in the normal flow, on every page: every page scrolls normally, cover or text. The
  slide-up-over-the-page behavior was removed on 2026-11-08.

## Contrast

- Text: 4.5:1 (WCAG 2.x AA). Graphics and large elements: 3:1. Borders are decorative and exempt.
- On dark, the accent (`--color-accent`) sits only on `--color-bg`. On a dark surface, use
  `--color-accent-text` instead (accent on the dark surface is about 3.0:1, at the edge of the
  graphic minimum). The accent on dark is for graphics or large text only (24 px, or 18.66 px in
  bold).
- On light, the accent may also sit on `--color-surface`.
- On dark, `--color-accent` on `--color-bg` is 3.3:1: graphics and large text only, as above.
- Brand surface (`--color-surface-brand`) takes `--color-on-brand` text only (white in both schemes).

## Dependency colors

The two dependency colors (strong and weak) must stay distinguishable for people with
protanopia, deuteranopia and tritanopia. The check simulates each deficiency (Machado et al.
2009, severity 1.0) and requires CIE76 ΔE ≥ 20 and ΔL* ≥ 15 between the two colors.
A second signal besides color (solid line for strong, dashed for weak) belongs to the graph
item, not to the tokens.

## Links

Links have no underline, anywhere (Rafael's decision). They are told apart by color
(`--color-link`) and, in the reading block, by weight (600). Visited links use
`--color-text-muted`, never red. Hover uses `--color-link-hover`. Titles that are links look like
plain titles.

## Classes

- Only the classes in `src/styles/class-vocabulary` exist: `button`, `card`, `site-header`,
  `site-footer`, `prose`. A new name needs Rafael's approval; the lint checks the list.
- Citation (`blockquote`), code (`pre`, `code`) and table (`table`) are styled by element
  selectors in `elements.css`, with no class.
- The reading block (`prose`) is 66 characters wide, inside the 60 to 70 range.
- Each component has its own stylesheet, under 300 lines.

## Components

- Focus: one ring for every interactive element, `--color-focus`, set in `base.css`.
- Touch: links and buttons in the header and footer, and buttons, are at least 44 px high and
  wide.
- Motion: one duration for the whole page transition, `--duration-page` (0.25 s, `tokens.css`).
  The content crossfade and the vortex fade start together and last the same; the router and
  `vortex.js` read that token, so the two can never fade on different clocks. The header has no
  background of its own, so there is nothing in the bar to switch or fade. Under
  `prefers-reduced-motion` the transition is off.
- Motion: the button's only transition is turned off under `prefers-reduced-motion`.
- Button hover changes the border to `--color-text`, not the fill. A dark brand fill has
  too little contrast with the dark page to show a change alone. The home pill is a muted surface
  and its hover moves only the border to `--color-accent-text`.
- Button error (`aria-invalid="true"`) is a dashed border, not red. The message text comes
  from i18n, next to the control.

## Projects page

- The page lists only the Redemoinho. Its repository is private for now, so the card is a plain
  block with the image and the text and no link; `project.href` is absent.
- The image is `content/projects/redemoinho.png`, a 1200 x 500 white canvas with the blue
  Redemoinho logotype centered, generated from `brand/identity/redemoinho/`.
- The page is enabled by `PROJECTS_PAGE_ENABLED` in `src/build/config.py`; `PROJECTS_PRIVATE` holds
  the names whose card has no link. The mechanism (`PROJECTS`, `PROJECTS_DIR`, `find_images`, the
  template and the styles) stays in place for the next public repository.

## Knowledge graph

- The page (`graph.css`) selects only by `data-*` attributes and elements: no class, as in the
  rest of the site.
- Dependencies: a strong edge is solid, a weak one is dashed (`--color-dep-strong`,
  `--color-dep-weak`). The shape carries the difference too, not only the color.
- A topic with no refs has a thin dashed border. A topic with refs has a solid one.
- Below 780 px the canvas is shown at its natural size, so the labels keep their size, and it
  scrolls sideways in its own box while the page scrolls down. From 780 px the canvas is the
  main view, and the open topic sits in a panel beside it. The read is one topic at a time, in
  the panel, so no list of all topics is shown: the list of links stays for screen readers only,
  and it holds every topic, the independent ones too, with no levels.
- With script, on a touch screen one finger pans the canvas and two fingers zoom it (from 1x to
  3x, around the point between the fingers). `touch-action: none` is set only then, so the
  browser does not pan or zoom under the finger. Without script the canvas scrolls natively and
  does not zoom.
- Below 780 px the open topic is a bottom sheet over the page. Script scrolls the topic's node
  into the space above the sheet, so the sheet never covers the node the reader chose.
- A topic opens by `data-current`, which `graph.js` sets, with `pushState` for the URL. Without
  script the fragment decides, through `:target` alone (the fallback). Below 780 px it is a bottom
  sheet.
- The trail filter is a radio group at the top of the panel: "only required" shows the strong
  steps, "all" shows every step (the default, and what the page shows without script). Hidden
  steps leave the list and get no mark on the canvas, and the numbers follow the steps shown.
  A trail with no required step is hidden in "only required". The filter keeps no state in
  the browser storage and is shown only when the open topic has a trail.
- Transitions run only under `prefers-reduced-motion: no-preference`.

## Logo, symbol and favicon

- The canonical source of the brand is `brand/identity/autonomia/` in the Redemoinho repository.
  The files in `src/assets/logo/` are consumption copies: `logo-on-light.svg` and
  `logo-on-dark.svg` come from `svg/logo-horizontal.svg` and `svg/logo-horizontal-dark.svg`;
  `symbol.svg` and `favicon.svg` come from the same folder.
- The mark is flat: a purple `#7c3aed` disc with a white ribbon that draws the A and the T. There is
  no gradient, no shadow and no outline. On dark, only the wordmark changes to `#c4b5fd`; the disc
  stays purple. On light, both the disc and the wordmark are purple.
- The header shows one logotype per scheme, with no script. The viewBox is `1041.46 x 294.696`;
  the width and height attributes are `1041` and `295`.
- `favicon-32.png` is rendered from `symbol.svg`. The SVG favicon is `favicon.svg`.
- The hero symbol on the Home page and the centered symbol of the screensaver are the same flat
  disc, inlined in `templates/symbol.html`. On the Home page it is a watermark: 45% opacity on
  desktop and 34% on phones, behind the title and the buttons.
- The colors inside these SVG files are the art's own. They are the exception to the token rule
  above: they are not written in the stylesheets or templates.
- License: the logo, the symbol, the visual identity and the name "Autonomia Tecnológica" are all
  rights reserved (see `CLAUDE.md`). They are not covered by the MIT code license or the CC BY 4.0
  content license. The canonical source lives outside this repository.

## Fonts

- Quicksand for titles (provisional). Nunito Sans for text.
- Both are variable fonts from Google Fonts under the SIL Open Font License 1.1. The license
  text is next to the files in `src/assets/fonts/`.
- Titles change by editing `--font-title` in `tokens.css`.
