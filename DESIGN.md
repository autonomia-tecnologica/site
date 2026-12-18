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
(`--color-link`) and, in the reading block, by weight (600). Every link stays purple, visited
or not (decision of 2026-12-18): a muted visited link no longer looks clickable. Hover uses `--color-link-hover`. Titles that are links look like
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

- The page (`graph.css`, `graph-map.css`) selects only by `data-*` attributes and elements: no
  class, as in the rest of the site.
- **How to read it, first:** two plain sentences right under the title, above the map
  (`graph.intro`): a block is a topic, an arrow runs from what you study first to the topic it
  supports, and linked topics sit close together. The legend and the data line stay under the map.
- **The graph floats in space (item 587).** No floor, grid, ground diamond or shadow, on the map or
  on the mini-map. `graph_layout.py` and `graph_space.py` compute x, y and z at build time, all
  three from connectivity: each connected component gets a 3D multilevel force layout (coarsen by
  matching neighbours, lay out the coarsest graph, refine level by level with grid-limited
  repulsion), is turned so its widest spread runs across the screen and its thinnest toward the
  camera, and is scaled so a typical edge is 5 cube edges long. Components are packed in rows and
  then moved apart until none overlaps another in any of the four quarter views. Deterministic (fixed
  seed); 5,000 topics take about 3.4 s of pure Python.
- **Room to breathe.** With the largest cube edge `SIDE` = 0.8 world units: no two topics closer
  than 3.5 `SIDE` in space (a collision pass, exact, tested on every layout), and, for graphs up to
  400 topics, no two closer than 6 `SIDE` on screen in any quarter view, and no edge passing closer
  than 1.2 `SIDE` to a topic it does not touch (a node-edge repulsion pass on screen). A large graph
  keeps the 3D minimum only; it is read by zooming in.
- **Size is relevance, with a floor.** A cube's edge grows on a log scale with how many topics depend
  on it (directly or not), how many it depends on and how many references it has. The smallest
  keeps 68% of the edge of the largest, so even with the 10% depth shrink it stays above 60% on
  screen (tested). Every topic is labelled and fully opaque at the default and near zoom of a small
  graph; only a focus fades the others. The legend says a small block is not a lesser topic.
- **Depth cues instead of a floor:** cubes and edges are painted back to front (painter's
  algorithm), so a nearer cube hides the part of a farther line behind it; far cubes are up to 10%
  smaller and their faces fade a little toward `--color-bg` (four depth bands, the far one at 70%
  of the token); near edges are slightly thicker. Labels never fade with depth.
- **Projection:** `graph-projection.js`, pure functions tested from Python with Node
  (`tests/build/test_graph_projection.py`, which also checks that `graph_space.py` measures the same
  screen). At the first view world +x runs to the lower right, +y to the lower left, +z straight up:
  the horizontal mirror of the right-handed view of item 585, which Rafael read as running from
  south-east to north-west. "Girar" (and R) turns the picture 90 degrees counter-clockwise on screen,
  seen from above; four turns come back to the start. Shift and drag turns it freely about the
  vertical axis, and "Girar" then goes to the next quarter view. Cubes are upright glyphs (a regular
  hexagon with three faces), the same at any angle; labels are never mirrored. On first load the map
  opens on the quarter view where the whole graph shows largest in its box (a wide desktop box and
  a tall phone may get different sides of the same graph).
- **Edges:** a strong edge is solid, a weak one dashed (`--color-dep-strong`, `--color-dep-weak`);
  the arrow runs from the prerequisite to the topic it supports. Up close each edge stops 2 px
  short of both cube outlines, ends in an arrow head of a fixed size (10 px, 13 px on the focused
  topic, whatever the zoom) with a notch and a 2 px outline in `--color-bg`, and has a halo in
  `--color-bg` 3 px wider than the line, so it reads over lines and cubes behind it. Edges are
  straight. Level of detail: an edge that only passes through the view (both ends off screen) is a
  faint thin line behind everything; with more than 160 edges ending on screen the plain ones fade
  (down to 40%), and above 300 they lose the halo and the weak ones are solid, thinner and lighter
  instead of dashed (dashes cost the most to raster). Highlighted edges keep everything.
- **Labels** (`graph-labels.js`): the title on up to three lines (150 px wide, 13 px; 118 px and
  12 px below 560 px), with a `--color-bg` halo, placed beside its cube at the first free of eight
  positions in three rings (right first), plus slid and nudged variants when few topics are on
  screen. A label avoids other labels, other cubes (and a margin around them), the mini-map, and,
  less strongly, the lines. Up to 120 topics on screen, every one gets a label (the least covered
  place if none is free) and up to 40 are refined by a local search; further out the focused topic,
  its neighbours and the larger cubes come first and a label that does not fit is left out. A click
  on a label opens its topic. A pan reuses the last placement.
- **Drawing:** plain Canvas 2D, no library. Colors come from the tokens, read at run time and again
  when the scheme changes. A cube has its top in `--color-surface-elevated`, its sides in
  `--color-surface` and `--color-border`, and an outline in `--color-border-strong`; a topic with
  no refs has a dashed outline. With up to 120 topics on screen a cube is at least 10 px. Below
  3.5 px of cube edge topics are dots, below 6 px flat glyphs in one path.
- **Faded topics are opaque.** When a topic is focused the others fade, by colours mixed with
  `--color-bg` (30% of the token), not by transparency, so an edge under a faded block never shows
  through it.
- **Focus:** a click or tap, Enter, a search result or a link opens a topic. Its block turns
  `--color-accent` with a `--color-text` outline; its prerequisites get their top in the dependency
  color (strong or weak), the topics it supports in `--color-link`, and every other block fades.
  The open topic's study trail is numbered on the blocks in `--color-accent` badges.
- **Navigation:** drag pans, the wheel and two fingers zoom around the point under them, a double
  click zooms in. The tool row above the map has the title search (accents ignored, up to eight
  results), zoom in and out, "Girar" (90 degree steps), "Ver tudo" and "Ver vizinhança" (the
  focused topic with its neighbours). On the focused canvas: the arrows move to the neighbour that
  lies that way (or the nearest topic that way), Enter opens, Esc closes the topic and then clears
  the focus, + and − zoom, R turns. A polite live region says the focused topic and how many
  prerequisites it has and how many topics it supports. Moves fly over about half a second; under
  `prefers-reduced-motion` they jump.
- **Mini-map:** top right of the map, every topic as a dot and the part on screen as an
  `--color-accent` frame. A click or drag on it moves the map there. It is hidden while every topic
  is on screen (it would only cover a corner), and a fit of part of the graph keeps its column free.
- Below the map: one line with the keys, then the legend (strong and weak arrows, block size, and
  the dashed outline only when some topic has no refs), then one line linking `grafo.json` and the
  CC BY 4.0 license.
- Each topic's text carries a muted label: "gerado por IA, aguardando avaliação" while `reviewed`
  is false, "gerado por IA e avaliado por Rafael Correia" when it is true. The refs come right
  after the label, then the direct prerequisites (each marked required or recommended), then the
  study trail, then "Apoia o estudo de" (the topics that depend on this one).
- **References** are grouped by type, each group under its own heading from `graph.ref_types`
  (the type is folded to lower case without accents: `vídeo` reads `video`): "Vídeos próprios",
  "Artigos próprios", "Verbetes próprios", "Podcasts próprios", "Páginas do site", "Fontes
  externas", in that order. The link text is the ref's own `title` (the video's title), never the
  bare type word. A type with no heading stops the build.
- The trail is computed by the script from the map data (it mirrors `compute_trail`), because
  writing every trail into the page grows with the square of the graph.
- The panel has a "Fechar" link (44 px target); Esc does the same. From 780 px it sits beside the
  map; below 780 px it is a bottom sheet over half of the screen, the page scrolls the map to the
  top and the map keeps the topic above the sheet.
- A topic opens by `data-current`, which `graph.js` sets, with `pushState` for the URL. Without
  script the fragment decides, through `:target` alone, the map is hidden and the list of topics is
  shown as a readable index. With script the list stays for screen readers only.
- The trail filter is a radio group at the top of the panel: "only required" shows the strong
  steps, "all" shows every step (the default). Hidden steps leave the list and lose their badge,
  and the numbers follow the steps shown. The filter keeps no state in the browser storage and is
  shown only when the open topic has a trail.
- Scale: `scripts/graph_perf.py` drives the map with a synthetic graph of 5,000 topics
  (`tests/build/synthetic_graph.py`) in headless Chromium and reports frame times.
  `tests/visual/test_graph_spacing.py` builds the real graph and checks, on "Ver tudo" at 1280 x 800
  and 390 x 844, light and dark, that every topic is labelled and that no two labels, no two cubes
  and no label and another cube overlap on screen.
- **Research behind item 587** (what was adopted, and why):
  - Multilevel spring-electrical layout (Walshaw 2000; Hu 2005), here in 3D with a uniform grid in
    place of the octree: fast and deterministic in pure Python.
  - A collision pass after the forces for a hard minimum distance (as d3-force's forceCollide), and
    overlap removal after layout rather than inflating the whole drawing (Gansner and Hu, PRISM).
  - Node-edge repulsion on screen so lines do not cross unrelated cubes (Bertault's PrEd).
  - Greedy point-feature label placement with candidate positions (Christensen, Marks and Shieber
    1995), the slider model (van Kreveld, Strijk and Wolff 1999) and local search for small sets.
  - Labels need room planned in the layout, not added afterwards (Hu, "Visualizing graphs with node
    and edge labels", 2009): the screen separation is sized for a label beside each cube.
  - Arrow heads clutter when they overlap (Holten and van Wijk 2009); they are small, fixed in size,
    at the cube outline, and drawn only for edges that end on screen. Tapered edges read slightly
    better in that study but cost more per edge on a canvas, and the arrow is what Rafael asked for:
    skipped.
  - A halo (casing) under lines and text, as cartography and graph tools do (for example Ogma's edge
    halos), so arrows read on light and dark schemes.
  - Motion is the strongest depth cue on a flat screen (Ware and Franck 1996; Ware and Mitchell
    2005, 2008): animated quarter turns and a free turn with Shift and drag. Static cues (size,
    atmospheric fade) are weak, so they stay mild and never touch labels.
  - Edge bundling was skipped: it bends paths and hides which edge goes where (Nguyen, Eades and Hong
    on faithfulness; Dwyer and others on confluent drawings); fading by count and length is used.
  - Not only colour: strong and weak differ by dash, the focus by an outline; the list of topics
    stays for screen readers, with keyboard navigation on the canvas.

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
