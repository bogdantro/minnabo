# Group F (Foundation) – decisions taken without asking

Format: question · choice · code location.

1. Which icon set: Lucide or the design's own `.i-*` masks? · The design glyphs, regenerated from `source/mnx-icons.css` (126 icons, 5 new: bookmarkf, home-f, msg-f, type, users-f); Lucide only as a fallback for names the set lacks · `scripts/gen-icons-2027.py`, `src/components/ui/icons2027.ts`, `Icon.tsx`
2. `Button variant="white"` vs the design's `.ghost` · `.ghost` (white + 1 px ink ring) = new `outline`; `white` is an alias of it; `ghost` stays transparent because many screens use it for quiet «Avbryt» · `src/components/ui/Button.tsx`
3. Sheet with or without ✕ by default · Default `kind="info"` (has ✕) so no existing information sheet loses its close; menus, pickers and confirms pass `kind="menu"` · `Sheet.tsx`
4. Confirm dialogs · `Dialog` is now a confirm sheet (`.xconfirm`) on `Sheet kind="menu"`, «Avbryt» outline + red button; the icon is dropped; `ConfirmSheet` is an alias · `Dialog.tsx`
5. Card shadow · Cards use a 1 px inset ring (#E3E3E7) like mnx.css; `lift` gives the --sh shadow · `theme.ts` `shadow.card`, `Card.tsx`
6. Where the offline strip sits · Full width directly under the 52 pt top bar (`.ts-off` sits under `.xtop`) · `src/components/OfflineBanner.tsx`
7. Vipps button content · «Fortsett med» as text + the official negative `VippsWordmark` (never redrawn), 44 pt, radius 12, no press effect · `VippsButton.tsx`
8. Avatar default size · 44 (the `.xav` default) · `Avatar.tsx`
9. Underline tabs width · Equal widths by default; `scrollable` gives content width + horizontal scroll (Lagrede) · `Segmented.tsx` `Tabs`
10. The `blue` token · Changed to the final #1F5FA8 / #18467E / #E8F0FA in place (no parallel token) · `theme.ts`
11. Section titles and empty-state titles as headers · Neither has `accessibilityRole="header"` any more, so the top bar title is the one header per screen · `SectionHeader.tsx`, `States.tsx`
12. SectionHeader link chevron · Off by default (`.xsec a` is an underlined word, no arrow); `actionChevron` brings it back · `SectionHeader.tsx`
13. Two old tests had stale copy («Del sted» lock label/toast) from the Meldinger 2027 copy change · Updated to the current strings, same intent · `tests/components/moreFeatures.test.tsx`
