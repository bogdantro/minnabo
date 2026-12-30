# Build prompt – MinNabo app (paste everything below the line into Claude Code, opened in the `minnabo` folder)

---

You are working **alone and unattended overnight** in this repo (the MinNabo React Native / Expo app). Your job: make the app match the final 2027 design **1:1**, implement **every** item in the design change log, and finish completely. **Do not stop, pause, ask for confirmation, or wait for me at any point** until everything below is 100 % done and the final report is written.

## How to handle anything unclear (no pauses)
- Never ask me a question during the run. When something is unclear, choose the most reasonable option that keeps the design 1:1 and the product rules intact, **write it down** in `design/final-2027/QUESTIONS.md` (one numbered entry: the question, what you chose, where in the code), and keep going.
- If a command fails, read the error, fix the cause and continue. If something truly cannot be done (missing credential, external service), build everything around it, leave a clear `TODO(MinNabo):` comment and add it to `QUESTIONS.md`. Never stop the run for it.
- This overrides the line in `CLAUDE.md` that says "When unsure, ask instead of guessing" — for this run only: log it, decide, continue.

## Long run: keep going after a reset
This run is long. If your context gets compacted or the session restarts, re-read `design/final-2027/PROGRESS.md`, `QUESTIONS.md` and the last commits, then continue from the first unchecked item. Never start over, never redo finished work, never stop early.

## Source of truth
Everything is in `design/final-2027/`:
- `README.md` — how the pack is organised. Read first.
- `SCREENS.md` — every screen and state (107 boards) with the route/file it maps to.
- `screens/<board>.png` (phone viewport 390×844 @2×) and `screens/<board>.full.jpg` (whole scrolled screen). This is what each screen must look like.
- `source/<board>.html` — readable source of each base screen: markup + inline styles = exact values and copy; the `<script>` block = state, every handler, validation, empty/error states, confirm sheets, toasts. `source/built/<board>.dc.html` = the exact rendered file of every board, variants included. `source/mnx.css` + `source/mnx-icons.css` = shared styles and the icon set.
- `DESIGN_SYSTEM.md` — tokens, type scale, radius, components, global rules.
- `DESIGN_CHANGES_LOG.md` — every rule/flow/state/count/copy change, as ☐ checkboxes. **Every ☐ item must be implemented.** Tick each one (☐ → ☑) in this file when it is done and verified, with the file(s) changed.

Precedence: look, copy, layout, states and interactions → the design files win. Business rules, data model, security → `CLAUDE.md` product rules and the existing backend win. Older design folders (`design/screens/`, `design/screenshots/`, `design/2027/screens/`, `design/2027/screenshots/`) are **superseded** — don't use them; don't delete them. Update `CLAUDE.md` so its "Source of truth" section points to `design/final-2027/`.

## Product rules (never break — also in CLAUDE.md)
Vipps-only login (no other login, Vipps never used for payment) · no payment UI anywhere, keep the payment note · under-18 youth accounts with the limits in CLAUDE.md, enforced on the backend · approximate location only · no gradients · norsk bokmål, copy exactly as in the design · keep existing data layer, auth and navigation unless the design requires a change · mock names in the design are sample data — show real data, and the designed empty state when there is none.

## Logos and brand assets (strict)
Never draw, recreate, recolour or approximate any logo, mark, store badge or brand button — not Vipps, Apple, Google, or anyone else's. The design shows dashed **official-asset slots** («Offisiell Vipps-knapp», «Offisielt merke») where they go. `design/final-2027/assets/official/README.md` lists exactly which official file belongs in each slot and the official source. Use the real logo files already in this repo (below) and the files in `assets/official/`, unchanged. Only if a logo is in neither place, download it from the official source listed (Vipps MobilePay brand book / button generator). If you can't get it, build the component so the official file drops in later, show the slot, add a `TODO(MinNabo):` and a `QUESTIONS.md` entry — never a home-made version. The Vipps login button: official «Fortsett med Vipps» / «Logg inn med Vipps», 44 pt high, unchanged; «Åpne Vipps igjen» is a normal app button. Always use MinNabo's own logo files from the repo.

**This repo already uses the real logos — always use them wherever a logo is needed:**
- Vipps: `src/components/VippsLogo.tsx` → `VippsIcon` (real round Vipps icon, from `assets/vipps…svg`), `VippsSmile`, `VippsWordmark` (`assets/Vipps_rgb_orange_pos.svg.webp` orange word for light backgrounds, `assets/vipps-rgb-oransje-neg.webp` white word on Vipps orange), colour token `colors.vipps`.
- MinNabo: `src/components/BrandMark.tsx`, `assets/logo-icon.png`, `assets/logo.png`.
Use these in every place the design shows a logo slot or a Vipps reference: the «Offisiell Vipps-knapp» slot (Start, Logg inn, Logg inn – feil, Komponenter), the Logg inn waiting tile, «Bekreftet med Vipps» pills where a mark is shown, and every MinNabo logo. The Vipps login button follows Vipps' button rules: orange (`colors.vipps`), white text «Fortsett med Vipps», 44 pt high, the real Vipps icon/wordmark from the files above, no hover/stroke/transparency, never smaller than other buttons. If Vipps MobilePay's official button file is placed in `design/final-2027/assets/official/`, use that file instead. Only for a logo that is neither in the repo nor in `assets/official/`, download the official file from the source listed in `assets/official/README.md`.

## Order of work
Work on a new git branch `design-2027-final`. Commit after every step with a clear message. Keep `design/final-2027/PROGRESS.md` updated (checklist of every screen and every step) so the state of the run is always visible.

1. **Read and plan.** Read `README.md`, `DESIGN_SYSTEM.md`, `SCREENS.md`, the whole `DESIGN_CHANGES_LOG.md`, `CLAUDE.md`, `docs/SCREENS.md`, `docs/COMPONENTS.md`, `src/theme/*`, `app/` routes and `src/screens/`. Write the full plan into `PROGRESS.md`: every board → file to change/create, every change-log item → where it will be done.
2. **Tokens and assets.** Port all values from `DESIGN_SYSTEM.md` / `source/mnx.css` into `src/theme` (colours, type scale, radius, spacing, shadows, easing). Fonts: Bricolage Grotesque + Figtree. Icons: map every `.i-NAME` used in the design to a Lucide icon in `theme.icons` (same meaning everywhere — see the icon rule in the change log; add the «T» text icon for Tekststørrelse).
3. **Components.** Build/update every component in `src/components/ui/` from `Ny-Komponenter`, `Ny-Tilstander` and `DESIGN_SYSTEM.md`: buttons, icon buttons, chips, pills, inputs, search field (one ✕, no system clear button), underline tabs (scrollable when they don't fit), segmented toggle, tab bar with the raised «+», bottom sheet (✕ only on information sheets), option rows, toasts (with Angre / Se lagrede actions and the positioning rules), notes, empty states, skeletons, confirm sheet, top bar, avatars (photo or initials), cards, list rows.
4. **Screens.** Implement every screen in `SCREENS.md`, group by group in this order: Kom i gang → App · Hovedskjermer (tabs) → Hjem og utforsk → Oppføringer og profiler → Tilbud og avtale → Etter jobben → Meldinger og chat → Legg ut → Meg – undersider → Fellesskap – undersider → Trygghet → Innstillinger og hjelp → Ungdom. For each screen:
   - Read `source/<board>.html` completely (markup **and** script) and look at both screenshots of the base board and of every variant.
   - Implement layout and copy 1:1, every state (loading skeleton, empty, error, offline, success, every variant board), every handler in the script (each `onClick`, `onChange`, `setState`, `setTimeout` = a real async call with the designed loading state), every validation message, confirm sheet, toast and undo.
   - Wire it to real data through the existing hooks/API. If the design needs data the backend lacks (e.g. saved posts on Lagrede, finished-project status, counts), add it properly (see step 5).
   - Typecheck + lint + tests must pass before moving on. Tick the screen in `PROGRESS.md`.
5. **Backend changes the design needs.** Use the existing Supabase setup. New tables/columns/views/RPCs go in new migration files with matching checks in `supabase/tests/new_features_checks.sql`, and must pass `bash scripts/test-migrations.sh`. Regenerate types if the repo's flow does that locally. **Do not apply migrations to the production database and do not deploy or publish anything** — list every migration in the final report so I can apply it.
6. **Change log pass.** Go through `DESIGN_CHANGES_LOG.md` from top to bottom. For every ☐ item, verify it in the code, fix what is missing, and tick it ☑ with the file(s). Nothing may stay unticked unless it's impossible; those go to `QUESTIONS.md` with the reason.
7. **Accessibility and robustness.** One `accessibilityRole="header"` per screen; `accessibilityLabel` on every icon-only control; 44 pt targets with `hitSlop` (chips max 3 pt so neighbours don't overlap); large text supported everywhere (min-height instead of fixed heights; caps only where the change log says); narrow phones (360 pt) and long names/titles don't break layouts; plurals correct (1 kommentar / 2 kommentarer …).

## 4 stress-test rounds at the end (mandatory)
When everything above is done, run **four full rounds** of test → fix. Each round covers the **whole app**, not just what changed:
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:backend` (if it runs locally without production secrets), `bash scripts/test-migrations.sh` — all green.
- Render every screen and every state at 390×844 (e.g. Expo web + Playwright screenshots, or the simulator if available) and compare side by side with `screens/<board>.png` and `.full.jpg`. Fix every difference in spacing, size, colour, radius, font, icon, copy, alignment and state. Also check 360 pt width and 130 % text size.
- Walk the main journeys end to end: log in (Vipps flow up to the callback), post a task (both wizards), give an offer, compare and accept offers, avtale → jobbdag → confirm → review, chat, save/unsave (listings, posts, searches, helpers), Fellesskap posts/events/loans/projects, settings, youth account limits, guardian. Every button must do what the design shows.
- Re-check every ☑ item in `DESIGN_CHANGES_LOG.md` still holds.
Log each round in `design/final-2027/STRESS_TESTS.md` (what you checked, what you found, what you fixed). Round 4 must end with zero known differences, or with each remaining one explained in `QUESTIONS.md`.

## Final report (last step)
Write `design/final-2027/REPORT.md`: what was built (screen by screen), every change-log item and its status, components created, migrations written (not applied), tests and their results, the 4 stress-test rounds summary, anything that is placeholder, and how to run and check the app. End the report with the full list from `QUESTIONS.md`. Commit everything on the branch (don't push unless the repo is already set up to push this branch and it's safe). Then stop.

Never print or commit secrets (`.env`, keys). Don't delete existing business logic to make the UI match.
