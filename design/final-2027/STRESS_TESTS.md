# Stress tests – final design 2027

Four rounds over the whole app. Each round: `npm run typecheck`, `npm run lint`, `npm test` (full jest),
`bash scripts/test-migrations.sh`, screenshots of every group's boards and states at 390 pt, 360 pt and a 130 % text
stand-in, the main journeys (the screenshot scripts walk them: log in, Hjem → oppdrag → gi tilbud, Legg ut, chat,
avtale → jobbdag → fullføring → vurdering, Fellesskap, Meg, Trygghet, the youth account), and a re-check of the ☑ rows.

How the screenshots are made: `npm run test-login` (web preview with demo data) and one Playwright script per group,
run by a round script, for the adult and the youth account. The scripts also log nested buttons and the level-1 headers
of every screen.
- **130 % text:** React Native web text ignores the browser's text size. A 300 pt wide viewport (390 / 1.3) gives the
  same layout pressure, and `tests/a11y/styleRules.test.ts` checks that text-holding rows use minHeight (QUESTIONS 341).
- **`npm run test:backend`** is not run: it checks the live hosted project with the production secrets in `.env`,
  which the build prompt rules out (QUESTIONS 340). The migrations are checked locally by `scripts/test-migrations.sh`.

## Round 1 – 2026-12-30

Code: `design-2027-final` after step 6 (e493503). Screenshots: 239 at 390 pt, 239 at 360 pt, 240 at 300 pt.

| Check | Result |
|---|---|
| typecheck | 0 errors |
| lint | 0 errors. The one warning (unreachable code in `HomeTabBar.tsx`) was a real bug, fixed |
| jest | 1195 / 1197. Two `avtale.test.tsx` checks ran one render early under load; they now wait (76519ac) |
| test-migrations | ALL MIGRATIONS LOADED · ALL CHECKS PASSED (0120–0185) |
| nested buttons | none |
| screenshots vs boards | layouts, copy and states match. Differences come from real demo data, not the build (e.g. no recent searches for a new user) |

Found and fixed:
1. **Fellesskap sub-pages lit up the Hjem tab.** A merge had left two return lines in `HomeTabBar.tsx`. Fixed (8cb037a),
   with a test that fails on the old code.
2. **Ny samtale could end on «Noe gikk galt».** It followed a conversation from the saved query cache that no longer
   existed. It now waits for the list fetched on this visit (8b5c7a3), with a test that fails on the old code.
3. **Preview data:** the offer page showed «12 vurderinger · 0 jobber» after the one-source change. Demo job counts
   are now on the profiles (895f14a, preview only).
4. **Screenshot scripts** (not the app): G12's arguments were rewritten by Git Bash; G4 and G7 reloaded the page and
   lost the demo ids; Bedrift sits behind a feature flag that is off. The preview now has `__previewIds` and
   `?previewFlags=` (787d984). Youth passes were added to the round script.

Known and explained:
- The Vipps wordmark file has its own #FF6633 background on the #FF5B24 button, so a faint box shows behind «vipps»
  (QUESTIONS 339; needs Vipps' official button file).
- The preview server ran with file watching off (`CI=1`), so fixes 1–3 show in the screenshots from round 2.

Change-log rows re-checked: 133 ☑. The 6 ☐ rows are website work in `minnaboweb` (QUESTIONS 2).

## Round 2 – 2026-12-30

Code: after steps 7 and the round 1 fixes (094efe0), on a fresh preview server. Screenshots: 382 at each width
(adult and youth).

| Check | Result |
|---|---|
| typecheck | 0 errors |
| lint | 0 problems |
| jest | 1300 / 1300 (183 suites, incl. the a11y sweep over every route) |
| test-migrations | ALL CHECKS PASSED |
| nested buttons | none |
| level-1 headers | one per screen (the scripts now count level 1 only; level 2/3 are the change-log section headings) |
| youth screens | match Ny-Oppdrag-Ungdom, Ny-Ung* and the youth limits (no oppdrag wizard, «Kun for voksne» on offers) |

Found and fixed:
1. **Ny samtale still followed a gone conversation.** The round 1 fix used «fetched after mount», but the saved cache is
   restored after mount and counts as that. It now compares the list's time with when the screen opened (5a29753);
   checked in the preview, where it now opens the real conversation.
2. **Screenshot scripts:** youth Legg ut correctly goes to «Tilbyr hjelp», so the youth pass walks only that wizard;
   the helper Jobbdag is opened inside the app (`__previewNavigate`, d6f7393) instead of by a reloading URL; G6 uses an
   offer without a demo booking.

Known and explained: the Vipps wordmark background (QUESTIONS 339). Script waits for placeholder text («Skriv en
melding …») and for the wordmark text («Fortsett med Vipps») don't match on purpose; those screens render correctly.

## Round 3 – 2026-12-30

Code: after round 2 (289f7c6 and d6f7393), on a fresh preview server. Screenshots: 412 at each width
(adult and youth, plus the Bedrift screens behind their flag).

| Check | Result |
|---|---|
| typecheck | 0 errors |
| lint | 0 problems |
| jest | 1297 / 1300 (183 suites); the 3 timing failures are fixed, see below |
| test-migrations | ALL CHECKS PASSED |
| nested buttons | none |
| level-1 headers | one per screen |
| Ny samtale | opens «Si hei til Emma» with the offer card and the quick replies, no error |
| Bedrift | «For bedrifter» with the org-number field, as in the design |

Found and fixed:
1. **Three tests checked the first render.** Run next to the busy preview server, the offer wizard still showed its
   loading state under the «Rediger tilbudet» header, and the event chat its skeleton. The tests now wait for the
   loaded screen (f43737b); both files pass.
2. **Screenshot script:** the Verktøy sheet stayed open over the helper Jobbdag shot; the script now closes it first.
   The helper Jobbdag itself is right («Jobb hos Andreas», Avtalt, Sjekkliste).

Not an app fault: from about 16:13 the computer briefly reported no network, so Chromium set `navigator.onLine` to
false and every shot from then on (the last adult G14 shots and the youth passes) shows the «Uten nett» strip, as
the app should. A fresh browser reports online again and shows no strip. Round 4 takes these screens again.

## Round 4 – 2026-12-30

Code: after round 3 (4cf9720), on a fresh preview server, then again after each fix below. Screenshots: 412 at each
width (adult and youth); the groups touched by a fix were taken again on a restarted server.

| Check | Result |
|---|---|
| typecheck | 0 errors |
| lint | 0 problems |
| jest | 1308 / 1308 (186 suites), final run after the last fix |
| test-migrations | ALL CHECKS PASSED |
| nested buttons | none |
| level-1 headers | one per screen |
| offline strip | only on the three shots that switch the network off on purpose |
| youth screens | match the boards again (round 3's strip came from the test computer) |

Found and fixed (each with a test that fails on the old code):
1. **The every-screen sweep failed 98 runs.** It ran while the preview server built its first bundle; the first route
   pulls in most of the app, its require took longer than one test's 20 s, and that render carried on into the next
   tests. Routes now load once before the first test (a11y sweep commit). On a quiet machine the file passes in 65 s.
2. **Back with a sheet open left the screen.** Back (and Escape on web) now closes the top sheet only (7268c8d,
   QUESTIONS 342); checked in the preview on Jobbdag › Verktøy.
3. **300 pt (130 % text):** Jobbdag's person row cut the name and broke «Oppdragsgiver» (f75bcf0); category tiles broke
   «Flytting/bæring»; the partner packages broke «Hovedpartner»; Året ditt cut «2026» to «2…»; the household and youth
   code boxes ran past the card (18d7e59, 5767a86). Checked again in the preview at 300 and 390 pt: fixed, and nothing
   moves at 390 pt.

Known and explained, nothing else open:
- The Vipps wordmark background (QUESTIONS 339).
- Labels that end in «…» at 300 pt in the web preview only, or by the design's one-line rule (QUESTIONS 343).
- Screenshot-script waits for placeholder and wordmark text («Skriv en melding …», «Fortsett med Vipps») don't match
  on purpose; those screens render correctly.

Change-log rows re-checked: 133 ☑; the 6 ☐ rows are website work in `minnaboweb` (QUESTIONS 2).
