# MinNabo app – design system (design 2027, final)

Source of every value: `source/mnx.css` (shared styles) + the `<style>` block at the top of each `source/<board>.html`.
Port these values into `src/theme/tokens.ts` / `theme.ts` **unchanged**. Never hard-code a value in a screen.
The `Ny-Komponenter` and `Ny-Tilstander` boards show every component and state in one place.

## Colours
| Token | Value | Use |
|---|---|---|
| ink | `#0A1740` | primary text, primary buttons, active tab, toasts |
| ink2 | `#3A4262` | secondary text |
| mute | `#61667A` | meta text, captions (never lighter for text) |
| lime | `#B8EE3C` | brand accent: «+» icon, lime buttons, active highlights on navy; **never text on white** |
| lime-d | `#4A7406` | lime used as text/icon on white |
| lime-t | `#F1FAD9` | lime tint backgrounds |
| bg | `#FFFFFF` | screen background |
| warm | `#FBF7F0` | icon tiles, soft cards |
| sand | `#F4EDE1` · sand2 `#EADFCC` | avatars without photo, pills, empty-state icon circles |
| line | `#EBEAE6` · line2 `#F2F1EE` | borders / dividers · filled fields, soft buttons |
| ok | `#187A42` · ok-t `#E6F4EC` | verified, success |
| warn | `#8F5400` · warn-t `#FFF3DC` | waiting / attention |
| danger | `#C8302A` · danger-t `#FCECEA` | destructive, errors, unread badge |
| blue | `#1F5FA8` · blue-t `#E8F0FA` | official MinNabo account, proposals to the municipality |
| tab label | `#5F6476` | inactive tab-bar labels |

Shadows: `sh` = `0 1px 2px rgba(10,23,64,.05), 0 6px 20px rgba(10,23,64,.07)`; `sh2` = `0 10px 40px rgba(10,23,64,.16)` (Android: elevation).
Motion easing: `cubic-bezier(.2,.8,.2,1)`. **No gradients anywhere.**

## Type
Display: **Bricolage Grotesque** (700). Body: **Figtree** (400/500/600/700).
| Role | Size / line-height | Font |
|---|---|---|
| Tab-root page title (Hjem, Fellesskap, Meldinger, Meg) | 30 / 1.08, letter-spacing −0.035em | Bricolage 700 |
| Flow and detail titles | 26 | Bricolage 700 |
| Hero card titles | 24 | Bricolage 700 |
| Section headings | 21 / 1.15 | Bricolage 700 |
| Sheet titles | 20 / 1.2 | Bricolage 700 |
| Card titles | 19 | Bricolage 700 |
| Top-bar title | 17 / 1.2 | Figtree 700 |
| List titles | 15.5 / 1.25 | Figtree 600 |
| Body | 15–16 | Figtree 400 |
| Meta | 13.5 / 1.4 | Figtree 400, colour mute |
| Notes | 13 | Figtree 400 |
| Labels / pills | 11–12 | Figtree 600 |

Wrapping: headings balanced, paragraphs «pretty» (no single word alone on the last line). Buttons, pills, chips, tabs and one-line previews **never wrap** (previews end in «…», `numberOfLines={1}`).

## Radius
12 buttons and inputs (Vipps button too) · 16 small notes, alerts, inline panels · 20 cards and 2-column tiles · 24 hero/feature cards · 26 bottom sheets (top corners) · full radius for pills, chips, search fields, segmented toggles.

## Spacing
Screen side padding 20. Section gap 24–28. List row vertical padding 14–16. Grid gaps 8–12. Tap targets ≥ 44 × 44 (small links get invisible `hitSlop`; chips at most 3 pt per side so neighbours never overlap).

## Core components (CSS class → build in `src/components/ui/`)
| Class | Spec |
|---|---|
| `.xbtn` | height 50, padding 0 22, radius 12, Figtree 600 16, ink background / white text. Variants: `.lime`, `.ghost` (white + 1 px ink ring), `.soft` (line2), `.danger`, `.sm` (height 40, 14.5, radius 10), `.block` (full width). Icon 18. Never wraps. |
| `.xib` | 40 × 40 round icon button, white, 1 px ring `#DCDDE3`, icon 20; optional red dot. |
| `.xchip` | height 38, radius 19, 1 px ring `#CFD1D8`, Figtree 500 14; selected = ink fill, white text; optional count `.n`. |
| `.xpill` | height 24, radius 12, Figtree 600 12, icon 13; colour variants (lime, green/ok, warn, danger, sand, ink, blue, white). |
| `.xin` | input height 52, radius 12, 1 px ring `#C3C6CF`, Figtree 16; error state with red ring + message below. |
| Search field | grey filled (line2), full radius, height 46–48, search icon 18; while focused 1.5 pt ink ring; one thin ✕ «Tøm søket» (14 icon, 32 hit) when there is text; no system clear button. |
| `.xtabs` | underline tabs, height 46, Figtree 600 15, mute → ink when selected, 2.5 pt ink underline; count badge. Four tabs: content-width and horizontally scrollable when they don't fit. |
| `.xtab` | bottom tab bar, 5 slots: Hjem · Fellesskap · **+** (56 round ink button with lime +, raised 29) · Meldinger (unread badge = unread conversations) · Meg (avatar). Labels 11, inactive `#5F6476`. |
| `.xsheet` | bottom sheet: radius 26 top, padding 10 20 34, grabber 38×5, max height 88 %. Menus/pickers/confirms: no ✕. Information/content sheets: ✕ in the header. |
| `.xopt` | sheet option row: 40 icon tile (warm, radius 12), title 15.5/600, sub 13.5 mute, divider; radio/switch at the right. |
| `.xtoast` | ink toast, radius 14, lime icon, optional action «Angre» / «Se lagrede» in lime. Above the tab bar; above fixed action bars; at the top while a sheet is open. |
| `.xnote` | info note with icon (e.g. the payment note). |
| `.xempty` | empty state: 64 icon circle (sand), title 16/600, one line of help, one button. |
| `.xtop` | top bar: back button, centred title 17/700, actions right. |

## Official logos and buttons
Dashed slots marked «Offisiell Vipps-knapp» / «Offisielt merke» stand for the brand owner's official file (see `assets/official/README.md`). The Vipps login button is Vipps MobilePay's own «Fortsett med Vipps» button, 44 pt high, unchanged. Build it with the real Vipps files already in the repo (`src/components/VippsLogo.tsx`, `assets/vipps…`) or the official button file if one is added. MinNabo logo: `BrandMark.tsx` / `assets/logo-icon.png`. Never draw a new Vipps mark or a home-made look-alike.

## Rules that apply on every screen
- Payment note wherever prices/offers appear: «Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.»
- Destructive actions always confirm (sheet with «Avbryt» + red button) **or** act at once with «Angre» in the toast.
- Counts come from one source (see change log §3). A filter shows exactly the items its number counts.
- One screen title per screen (`accessibilityRole="header"`).
- Large text: follow the system text size; cap only tab labels, segmented toggles, badges on photos and the «Året ditt» numbers at 1.2×.
- Approximate location only, never an exact address in public views.
