# fix-B – decisions (change-log pass)

1. **Which headings are «level 2»?** The change-log row names a few examples; the design marks every section, card title,
   success title and sheet title as `<h2>`. · Chosen: every design `h2` is a level-2 heading in the app (`HEADING_2` =
   `accessibilityRole="header"` + `aria-level` 2), including sheet titles (`Sheet` component) and the big hero titles that the
   one-header row calls «secondary headings» (Avtale, Jobbdag, Tilbud «ca. 450 kr», Fullføring, Vurdering). The screen title
   stays the only level-1 header. Native iOS/Android have no heading levels, so there they are read as plain headers; the
   level only shows on the web build. · Where: `src/lib/a11yLevel.ts`, `src/components/ui/SectionHeader.tsx`,
   `src/components/ui/Sheet.tsx` and the files listed in DESIGN_CHANGES_LOG.md › Section headings.
2. **Tests that check «exactly one header».** They now count only level-1 headers. · Chosen: a shared helper
   `levelOneHeaders()` in `tests/testUtils.tsx` (leaves out `aria-level` 2), used by every one-header test. · Where:
   `tests/testUtils.tsx`, `tests/screens/*.test.tsx`.
3. **Section labels and cards with a list inside.** Audited every uppercase label and every design `:last-child` rule against
   the app; all already matched, so no code change. · Chosen: tick the two rows with the files checked. · Where:
   DESIGN_CHANGES_LOG.md › Section labels, Cards with a list inside.
