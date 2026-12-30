# fix-a11y (step 7 – accessibility and robustness pass)

1. **How short may a chip be?** The brief says «chips may be up to 3 pt short»; the change log caps a chip's `hitSlop` at 3 pt per
   side so neighbours 8 pt apart never share a tap. · Chosen: a chip (text + `hitSlop` ≤ `CHIP_HIT_SLOP` on every side) passes at
   38 pt with its hit area (44 − 3 − 3), so the 32 pt `sm` chips (category and filter rows) pass and their hit area was not grown
   into the neighbour. If `sm` chips should reach 41 pt, they need a 38 pt design size or more space between them. ·
   `tests/a11y/everyScreen.test.tsx` (`need`), `src/components/ui/Chip.tsx`.
2. **What counts as a pressable's size in the sweep?** · Chosen: only sizes the style fixes: `width`, and `height` or else
   `minHeight` (the design's buttons are their min height with one line). `minWidth`/`minHeight` 0 (the flex fix) and a 0–1 width
   (a photo page before onLayout has measured it) are ignored; a size that comes from flex or % can't be read in Jest and is not
   checked. · `tests/a11y/everyScreen.test.tsx` (`fixedSize`).
3. **Segmented segments (36 pt) were 8 pt short.** They sit in a 44 pt track with 4 pt padding. · Chosen: a vertical-only `hitSlop`
   (4 pt up and down, 2 pt on the 40 pt `fill` variant) that stays inside the track; nothing sideways, so neighbouring segments never
   overlap. · `src/components/ui/Segmented.tsx`, new token `sizes.segmentFill` in `src/theme/theme.ts`.
4. **Søk (both versions) had no level-1 header.** The boards have no visible title. · Chosen: a hidden header «Søk» like Hjem, Kart
   and Søk i Fellesskap already had; the four copies of the hidden-title style are now one component, `ScreenReaderTitle`. ·
   `src/components/ui/Text.tsx`, `SearchScreen.tsx`, `HomeSearchScreen.tsx`, `OppdragScreen.tsx`, `FellesSearchScreen.tsx`,
   `ListingsMap.tsx`.
5. **Fixed heights on text-holding pills, buttons and rows (90 styles).** · Chosen: all became `minHeight` with the same value, so
   nothing changes at normal text size and the label is never clipped at 130 %. Kept fixed, with the reason in the test: the official
   Vipps button (Vipps' rules: exactly 44 pt; its one line fits at 130 %), the time wheel's rows and selection band (the wheel snaps
   by a fixed row height), the portfolio camera tile and three spinner boxes (no text). · `tests/a11y/styleRules.test.ts`
   (`FIXED_HEIGHT_OK`).
6. **Fixed-width chat attachments on a 360 pt phone.** A file (230), shared listing (min 220), video (220) and voice message (210)
   could be wider than a bubble on a narrow phone. · Chosen: `maxWidth: '100%'` so they shrink to the bubble, and the file name can
   shrink (`minWidth: 0`). Not checked in a browser at 360 pt in this pass (no preview in this step). ·
   `src/components/chat/ChatPlus.tsx`, `src/components/chat/Voice.tsx`.
7. **Routes the sweep skips.** · `app/_layout.tsx` (root providers and the Stack, no screen) is skipped; `app/(tabs)/_layout.tsx`
   (the tab bar) is checked for labels and touch targets but not for a header (it has none of its own). `ungdomskonto`, `ung` and
   `fellesskap-ung` are youth-only (an adult is redirected); `bedrift` is rendered with `businessRegistration` switched on (it is off
   in the build, so the route sends people home). · `tests/a11y/everyScreen.test.tsx`.
8. **Only the first, loaded state of each route is swept.** Sheets, menus and later steps open on a tap and are covered by their own
   screen tests (several assert one header already); the sweep does not open them. · `tests/a11y/everyScreen.test.tsx`.
