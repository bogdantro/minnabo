# What changes from the live app (design 2026) to design 2027

## Look
- New design system «Stille» (see `DESIGN_SYSTEM.md`): warm grey `#F6F6F3` canvas, white cards (radius 22), ink-navy
  text and buttons, lime only as an accent, thin 1.7-stroke icons, neutral grey tiles instead of coloured category art,
  Bricolage only for big titles/numbers, far less text per screen.
- Primary buttons are ink pills (was lime). The Vipps button stays orange.
- Floating capsule tab bar.

## Navigation
- Tabs: **Hjem · Fellesskap · [+] · Meldinger · Meg** (was Oppdrag · Fellesskap · Legg ut · Innboks · Meny-sheet).
  - «Innboks» is renamed «Meldinger» (same screen and route).
  - The Meny sheet becomes the **Meg** tab (a full screen with the same rows).
  - The + opens the sheet «Hva vil du legge ut?» (`LeggUtValg`), as before.
- Youth tab bar: Oppdrag · Fellesskap · [+ Tilby hjelp] · Meldinger · Meg.

## Screens that are new
| File | What |
|---|---|
| `Partnere` | Directory of all local partners (Hovedpartner / Lokale helter / Lokale støttespillere), category filter, business sheet with «Takk», «Bli partner» box with the three packages |
| `Meg` | Replaces the Meny sheet |
| `Kart` | Map of approximate areas with listing counts (circles, never pins) |
| `EnkelVisning` | Big-tile home for «Enkel visning» |
| `MinNabo` | Official MinNabo channel styled as a chat (route existed: `/minnabo`) |

## Screens that change structure (not only look)
- **Velkommen** (`Main`): 3-page swipe story with progress bars, auto-advance, pause, tap and drag; the Vipps button and
  «Under 18? Ungdomskonto» are always visible at the bottom (no «Kom i gang» step).
- **Logg inn**: stage panel showing the MinNabo ↔ Vipps hand-off with three live steps; identity card on success.
- **Samtykke + Oppsett** are one flow `Oppsett` with 5 steps: Før vi starter (consent) → Hvor bor du (område + rekkevidde)
  → Hva vil du bruke MinNabo til → Interesser → Varsler (+ tips consent) → Velkommen (profile card, count, visningsnavn and photo).
- **Fellesskap**: partner section near the top (Hovedpartner cards + helter/støttespillere row) and a «Partnere» shortcut.
- **Hjem**: listing cards show photos when the listing has them; «Oppdrag for meg» card.
- **Meldinger / Chat**: Messenger-style (contact stories row, filter chips, archive, photo/voice bubbles, reactions, pinned job card).
- **Legg ut**: live «Slik ser naboene det» preview card on top of every step, livelier category step.
- **Oppdragsdetaljer / Tjenestedetaljer**: photo gallery grid with counter; typographic header.
- **Profil**: Portefølje rail; reviews and reliability in sheets.
- **Suspendert**: case status timeline.

## Nothing removed
Every live function is mapped in `FUNCTIONS_KEEP.md`. Functions not drawn in a 2027 file keep their current logic with the new look.
