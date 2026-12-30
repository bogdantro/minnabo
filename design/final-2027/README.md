# MinNabo app – final design 2027 (handoff pack)

This folder is the **only** source of truth for the app's look and behaviour. It replaces the older design folders
(`design/screens/`, `design/screenshots/`, `design/2027/screens/`, `design/2027/screenshots/`).

| Path | What it is |
|---|---|
| `assets/official/` | Put the official brand files here (Vipps button, store badges). `README.md` inside says which files and where to get them. Never redraw logos. |
| `PROMPT.md` | The one prompt that builds everything (paste into Claude Code in the repo root). |
| `SCREENS.md` | All 107 boards (screens + states) grouped as on the canvas, with the app route/file each maps to. |
| `DESIGN_SYSTEM.md` | Colours, type scale, radius, spacing, components and global rules. |
| `DESIGN_CHANGES_LOG.md` | Every rule/flow/state/count/copy change as ☐ checkboxes (tick ☑ when done). |
| `screens/<board>.png` | Phone viewport, 390×844 at 2×. |
| `screens/<board>.full.jpg` | The whole scrolled screen at 2×. |
| `source/<board>.html` | Readable source of each base screen: markup, inline styles, copy, and a `<script>` with state + handlers. |
| `source/built/<board>.dc.html` | The exact rendered file of every board, including variants. |
| `source/mnx.css`, `source/mnx-icons.css` | Shared styles and the icon set (mask icons, `.i-NAME`). |
| `source/_data.js` | Shared sample data (helpers) used by several screens. |

How to read a source file:
- `{{name}}` = a value computed in `renderVals()`; `<sc-if value="{{x}}">` = shown when x is true; `<sc-for list="{{xs}}" as="r">` = list.
- `this.setState(...)` = state change; `setTimeout(...)` = stands for a real async call (show the designed loading state).
- `@p:name` / `@a:name` = sample photos; real users' photos come from the backend.
- `<!--@TAB:x-->` = the bottom tab bar with tab x active; `<!--@BACK:File|Title-->` = top bar with back button and title; `<!--@SB-->` = status bar.
- Boards named `Ny-X-Variant` are states of screen X (built from the same source with another initial state).

Sample names (Mari Haugen, Kari Holm, Jonas Lie …), numbers and photos are sample data. «Today» in the design is Friday 25 December 2026.
