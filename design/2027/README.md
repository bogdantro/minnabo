# MinNabo design 2027 – handoff pack

Everything needed to rebuild the MinNabo app 1:1 to the 2027 design («Stille»), without losing any existing function.
Live canvas (owner only): https://claude.ai/artifact/APEVSmqAX2dqkmvNS4JV7p

> **Update 29 Dec 2026:** the main design on the canvas is now the new app (boards `Ny-*.dc.html`, styles `mnx.css`).
> The «Stille» files in this pack are archived on the canvas. Every rule, flow, state, count and copy change the code must
> make is listed in **`docs/DESIGN_CHANGES_LOG.md`** – read it first and tick items off as they are built.

## Start here (in this order)
1. `docs/CHANGES_FROM_2026.md` – what is new and what moves (tabs, Meg, Oppsett flow, Partnere …).
2. `docs/DESIGN_SYSTEM.md` – colours, type, spacing, shadows, motion, icons, components, photos, writing rules, states.
3. `docs/FUNCTIONS_KEEP.md` – every function of the live app mapped to its 2027 place. Nothing may be lost.
4. `docs/SCREENS_2027.md` – one section per screen: route, existing screen component, kind of change, tweak states,
   links, sheets and headings.
5. `screens/<Name>.dc.html` – the source of truth for layout, copy and behaviour (see «How to read a design file»).
6. `screenshots/` – what each screen must look like.

## Folder
```
design/2027/
├─ README.md                ← this file
├─ BUILD_PROMPT.md          ← the prompt for Claude Code (also pasted in chat)
├─ docs/
│  ├─ CHANGES_FROM_2026.md
│  ├─ DESIGN_SYSTEM.md
│  ├─ FUNCTIONS_KEEP.md
│  └─ SCREENS_2027.md
├─ code/theme-2027.ts       ← RN tokens (merge into src/theme)
├─ screens/                 ← 71 artboards (.dc.html) + mn27.css (design system CSS) + canvas.json (pages/order/titles)
├─ assets/minnabo-mark.png  ← app mark used in the files (256 × 256; use the real asset from /assets in the app)
├─ icons/                   ← all 121 icons as SVG (24 × 24, currentColor)
└─ screenshots/
   ├─ <Name>.png            ← first screen (390 × 844 @2x)
   ├─ full/<Name>.png       ← whole scrolling screen, for screens taller than the phone
   └─ states/*.png          ← key states: intro pages, login steps, every Oppsett step, sheets (Gi tilbud, Godta, attach, partner …)
```

## Pages on the canvas (`canvas.json`)
Kom i gang · Hjem og utforsk · Oppføringer · Tilbud og avtale · Etter jobben · Meldinger · Legg ut · Meg · Fellesskap ·
Tillit og trygghet · Innstillinger og hjelp · Ungdom · Designsystem. 71 boards in total.

## How to read a design file
- HTML + CSS for layout. Shared styles in `screens/mn27.css`; screen-specific styles in the file's `<helmet><style>`.
- `<script type="text/x-dc">` holds a small class: `state` = all UI state, handlers = every interaction,
  `renderVals()` = every computed value/label/validation. `{{name}}` in the markup = a value from `renderVals()`.
- `<sc-if value="{{x}}">` = conditional block, `<sc-for list="{{items}}" as="it">` = list.
- `data-props` on the script tag = **tweaks**: alternate states (e.g. `vippsResult: error`, `youth: true`, `tilstand: Tom`).
- `setTimeout` in a prototype = a real async call in the app. Sample people (Mari Haugen, Kari Holm, Jonas Lie …) = real data.
- `data-picture-slot` grey boxes labelled «Bilde» = where a real photo goes.
- Links `href="Name.dc.html"` = navigation to that screen (see the route map in `SCREENS_2027.md`).
- `<i class="i i-NAME">` = icon `icons/NAME.svg`.

## Quality bar used for the design
All 71 boards were rendered and checked automatically and by eye: 0 console errors, 0 empty values, 0 horizontal
overflow, 0 clipped text, 0 off-centre icons, every icon-only button labelled, touch targets ≥ 44 px (progress bars 24 px,
WCAG 2.2 AA), and 733 button clicks without a broken state. Build the app to the same bar.
