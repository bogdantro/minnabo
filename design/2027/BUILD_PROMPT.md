You are rebuilding the MinNabo app (this repo, React Native / Expo, expo-router, Supabase) to match the finished
**MinNabo design 2027** 1:1 – look, copy and behaviour – without losing a single existing function.

## 0. Read first (do not write code before this)
1. `design/2027/README.md`, then everything in `design/2027/docs/`:
   `CHANGES_FROM_2026.md`, `DESIGN_SYSTEM.md`, `FUNCTIONS_KEEP.md`, `SCREENS_2027.md`.
2. `CLAUDE.md`, `docs/SCREENS.md`, `docs/COMPONENTS.md`, `BACKEND.md` – how the app is built today, product rules,
   API gaps and the route map. These rules still apply.
3. Skim `app/` (routes), `src/screens/`, `src/components/ui/`, `src/theme/`, `src/i18n/nb`.

The source of truth for the new design is `design/2027/screens/<Name>.dc.html` (+ `screens/mn27.css`).
The old `design/screens/` (2026) is only a reference for functions. When the 2027 file and an old doc disagree on
look or copy, **the 2027 file wins**. When they disagree on a *function*, keep the function (see `FUNCTIONS_KEEP.md`).

## 1. Make a plan and check function parity
- Create branch `redesign-2027`.
- Write `design/2027/PLAN.md`: one checklist line per screen in `SCREENS_2027.md` (route, component, status) plus the
  foundation tasks below. Keep it updated as you go.
- Go through `FUNCTIONS_KEEP.md` line by line and confirm each function in the current code (file + function name).
  Add a «Parity» table to `PLAN.md`. If something exists in the code but is in neither the 2027 files nor
  `FUNCTIONS_KEEP.md`, add it to the table as «Keep (not drawn)» and decide where it lives in the 2027 layout
  (a `…` sheet, a «Mer» row or an ⓘ sheet, max two taps away). Never delete business logic to match a drawing.
- Show me the plan and the parity table before you start phase 2.

## 2. Foundation
1. **Tokens:** merge `design/2027/code/theme-2027.ts` into `src/theme` (keep the existing export shape so the app keeps
   compiling). No hard-coded colour, size, radius, font or shadow in screens.
2. **Fonts:** Bricolage Grotesque 500/600/700 + Figtree 400/500/600/700 (`@expo-google-fonts/*`).
3. **Icons:** make an `Icon` component from `design/2027/icons/*.svg` with `react-native-svg` (props: name, size, color).
   These replace the old icon set wherever the shapes differ, so icons match 1:1.
4. **UI components** in `src/components/ui/` per `DESIGN_SYSTEM.md` §7: Button (ink/white/fill/vipps/danger/ghost, lg/sm,
   disabled-but-tappable), IconButton, Card, ListGroup + Row, ListingRow, Tile, Avatar + VerifiedBadge, StatusTag, Pill, Chip,
   Segmented, Tabs, SearchField, NavBar, LargeHeader, ActionBar, Sheet (@gorhom/bottom-sheet, floating, radius 32), Toast
   (with Angre), Switch, Radio, Checkbox, TextField (+ error), PaymentNote, SectionHeader, EmptyState, skeletons,
   StoryPager, Stage panel, PartnerCard / HeroCard / SupporterRow, PhotoSlot (photo or category tile fallback).
   Update `src/components/ui/States.tsx` / `ScreenState` / `OfflineBanner` to `Tilstander.dc.html`.
5. **Navigation:** floating capsule TabBar with **Hjem · Fellesskap · [+] · Meldinger · Meg** (+ opens the
   «Hva vil du legge ut?» sheet = `LeggUtValg`). Rename the Innboks tab label to «Meldinger» (same route).
   Turn the Meny sheet into a **Meg** tab screen (`Meg.dc.html`) with every row and switch the sheet had.
   Youth tab bar: Oppdrag · Fellesskap · [+ Tilby hjelp] · Meldinger · Meg. Keep every redirect/guard in
   `app/_layout.tsx`, `app/(tabs)/_layout.tsx` and `app/ung.tsx` (Samtykke gate, youth gate, error/retry states).
6. Motion with `react-native-reanimated` as in `DESIGN_SYSTEM.md` §5; honour reduced motion.

## 3. Screens (one screen per step, in canvas order)
Order: Kom i gang → Hjem og utforsk → Oppføringer → Tilbud og avtale → Etter jobben → Meldinger → Legg ut → Meg →
Fellesskap (incl. the new Partnere) → Tillit og trygghet → Innstillinger og hjelp → Ungdom.
For each screen:
1. Read the whole `.dc.html` (markup, helmet styles, script) and its `SCREENS_2027.md` section; open its screenshots
   (`screenshots/<Name>.png`, `full/<Name>.png`, `states/<Name>-*.png`).
2. Build it on top of the existing route, data hooks and API. Use real data, never the sample people.
   Every interaction in the script must work: tabs, sheets, validation messages, toasts with Angre, empty/loading/error/
   offline states, and every tweak state listed in `SCREENS_2027.md`.
3. Copy text exactly (norsk bokmål). Keep the payment note wherever prices, offers or agreements show.
4. Photos: where the design shows a «Bilde» slot, show the listing/profile/chat image; with no image, show the category
   tile (never an empty grey box).
5. Check: `npx tsc --noEmit`, lint, tests (keep all existing tests passing; add tests for new logic). Compare with the
   screenshots side by side on a 390 × 844 device (iPhone 14/15) and on Android. Tick the screen in `PLAN.md`.

Specific changes beyond the re-skin (details in `CHANGES_FROM_2026.md`):
- **Velkommen** (`Main`): 3-page swipe story (auto 6.5 s, pause button, tap left/right, drag), Vipps button + «Under 18?
  Ungdomskonto» + legal line always visible.
- **Logg inn**: stage with the MinNabo ↔ Vipps hand-off and three live steps; identity card on success; all result states.
- **Samtykke + Oppsett** → one 5-step flow (`Oppsett`): consent (stores terms/privacy/age with timestamp in
  `consent_records`, sheets for the short versions), område + rekkevidde (locate, kommune chips, search, waitlist),
  formål, interesser, varsler + optional tips consent, then Velkommen with profile card, count, visningsnavn and photo.
- **Fellesskap**: partner section near the top + «Partnere» shortcut. **New `Partnere` screen** (route `/partnere`):
  all partners by tier (Hovedpartner max 4 in Innlandet, Lokale helter, Lokale støttespillere), category filter,
  business sheet with «Takk», «Bli partner» box with the three packages (5 000 / 1 700 / 600 kr per mnd eks. mva.,
  opens minnaboapp.no). Use the existing partner data and thanks; partners are never shown in search.
- **New screens:** `Kart` (approximate areas only, never pins), `EnkelVisning` (when «Enkel visning» is on), `Meg`.
- **Meldinger/Chat**: Messenger style as drawn; keep reactions, pin, time proposals, offer cards, read status, attach
  tiles (incl. «Send tilbud» for the helper and «Del sted» only after an agreement).
- **Legg ut**: live preview card on every step; keep `/legg-ut/forhandsvisning` as the last step in the new look.

## 4. Rules (never break)
Vipps-only login · no payment UI ever · youth limits enforced on the backend · approximate area only · two listing types
(oppdrag / «Tilbyr hjelp») · no gradients · bokmål only · 44 px touch targets and labels on icon-only buttons ·
contrast as designed · partners never get paid placement in search · feature flags (e.g. `businessRegistration`) still apply.
Don't add UI libraries beyond those in `CLAUDE.md` without asking. Don't change the database unless a screen truly needs
data that isn't there – then ask me first and add a migration + a check in `supabase/tests/new_features_checks.sql`.

## 5. Finish
- Go through `FUNCTIONS_KEEP.md` and the parity table again and prove every function works in the new UI.
- Update `CLAUDE.md` (source of truth → `design/2027/`), `docs/SCREENS.md` and `docs/COMPONENTS.md` for 2027.
- Run the full test suite and check that the app bundles for iOS, Android and web (`npx expo export` or the project's build script).
- Give me a short report: what's done per screen, any API gaps you hid, anything you need me to decide.

Work in small, reviewable commits (one screen or component group each). Ask me when something is unclear instead of guessing.
