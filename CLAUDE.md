# MinNabo – instructions for Claude

<!-- Merge this into the repo's existing CLAUDE.md (keep anything already there about build, tests, backend). -->

## What we are doing
Re-skinning the existing MinNabo app (React Native / Expo) to match a finished design **1:1**.
Keep the existing data layer, API calls, auth plumbing and navigation structure unless a task says otherwise.
This is a visual + interaction redesign, plus two product changes (see "Product rules").

## Source of truth (read before touching any screen)
- `design/final-2027/` is the **only** design source (final 2027 design, 107 boards). Start with its `README.md`.
  Older folders (`design/screens/`, `design/screenshots/`, `design/2027/screens/`, `design/2027/screenshots/`) are superseded – don't use them.
  - `SCREENS.md` – every board and state → route/file. `DESIGN_SYSTEM.md` – tokens and components.
  - `DESIGN_CHANGES_LOG.md` – every rule/flow/state/count/copy change (☐/☑).
  - `source/<board>.html` – markup + inline styles = exact values and copy; the `<script>` = state, handlers, validation,
    states. `source/built/<board>.dc.html` = every rendered board incl. variants. Shared styles: `source/mnx.css`, `source/mnx-icons.css`.
  - `{{name}}` holes are values computed in `renderVals()`. `<sc-if>` = conditional, `<sc-for>` = list.
  - `setTimeout` "loading" in prototypes = a real async call in the app.
- `design/final-2027/screens/<board>.png` (390×844 @2×) and `.full.jpg` (whole screen) – compare side by side.
- Official logos and buttons: `design/final-2027/assets/official/README.md` – never redraw a logo.
- `src/theme/theme.ts` – all tokens. **Never hard-code a colour, size, radius, font or shadow in a screen.**
- `docs/COMPONENTS.md` – CSS class → RN component spec. Build/modify components in `src/components/ui/`.
- `docs/SCREENS.md` – per-screen checklist of what must work. Tick items as they are done.

When the design and these docs disagree, the `.dc.html` file wins. When unsure, ask instead of guessing.

## Product rules (never break)
1. **Two listing types** (changed 2026-10-31): **oppdrag** ("Trenger hjelp", TASK_REQUEST) and **«Tilbyr hjelp»** (SERVICE_OFFER) – a nabo posting what they can do. On an offer the *helper* (its owner) sends the tilbud in the chat; an avtale never closes the offer (0076). Oppdrag-only features (haste, «Ledig igjen», Oppdrag for meg) stay oppdrag-only.
2. **Legg ut** (raised centre tab button) asks «Hva vil du legge ut?» – «Jeg trenger hjelp» (oppdrag wizard) or «Jeg kan hjelpe» (offer wizard, /legg-ut/tilbyr). Other «Legg ut oppdrag» buttons go straight to the oppdrag wizard.
3. **Login is Vipps only.** No phone/e-mail/OTP/BankID login. Vipps is never used for payment.
4. **No payment UI ever.** Show the payment note near every price/offer:
   "Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling."
5. **Under-18 = youth account.** Can only: browse and search oppdrag (never other helpers), give/withdraw tilbud, post «Tilbyr hjelp» in every category, see Fellesskap, use Oppslagstavla (incl. selling on «Selges» and chatting with a buyer or seller about it, 0191, added 2027-01-01), save searches, borrow and lend out things (Utlån = «Lån ut» on Oppslagstavla, one thing since 0107, changed 2026-11-13), give and get reviews, chat inside conversations created by their tilbud or started by a nabo on their own offer, view profile, safety/privacy (changed 2026-11-07, 0094). Every review a youth gives or gets waits for a moderator (Admin › Vurderinger). Everything else is locked. Enforce on the **backend** (roles/permissions), the UI only reflects it. See `OppdragUng.dc.html`, `Ungdomskonto.dc.html`.
6. **Approximate location only** in public views – never an exact address or precise pin.
7. **No gradients anywhere.** Flat colours only.
8. **Norsk bokmål only**, copy exactly as in the design files.
9. Oppdrag is the home/default route. Avatar top-right on every main screen → profile.
10. Accessibility: 44px touch targets, `accessibilityLabel` on icon-only buttons, contrast as designed.

## Testing the database
`bash scripts/test-migrations.sh` loads every migration into a throwaway Postgres and runs `supabase/tests/new_features_checks.sql` as real signed-in users. Add a check with every migration.

## Tech choices
- Fonts: `@expo-google-fonts/bricolage-grotesque`, `@expo-google-fonts/figtree`
- Icons: `lucide-react-native` (name map in `theme.icons`)
- Animation: `react-native-reanimated` (entering/layout animations, springs); `react-native-svg` for drawn checks/rings
- Sheets: `@gorhom/bottom-sheet`; blur: `expo-blur`; gestures: `react-native-gesture-handler`
- Web CSS → RN: no CSS grid (use flex rows with gap), shadows via `theme.shadow` (Android = elevation),
  `backdrop-filter` → `expo-blur`, CSS keyframes → reanimated, `.i-*` mask icons → Lucide components.
- Don't add other UI libraries without asking.

## How to work
- One screen (or one component group) per task. Small, reviewable diffs.
- For each screen:
  1. Read its `.dc.html` fully and its section in `docs/SCREENS.md`.
  2. List the components it needs; build/extend missing ones in `src/components/ui/` first.
  3. Implement the screen on top of the existing data hooks/API. Keep existing tests passing.
  4. Implement every state: loading (skeleton), empty, error, offline, success.
  5. Run typecheck + lint + tests. Then describe what to compare visually, and tick the checklist.
- Never delete business logic to make the UI match; ask if the design needs data the API lacks.
- Mock data in the design (names like Mari Haugen, Kari Holm) is sample content – use real data.
