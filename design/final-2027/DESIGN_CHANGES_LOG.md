# Design changes the app code must implement

Last updated: 29 Dec 2026 (round 2) · Canvas: https://claude.ai/artifact/APEVSmqAX2dqkmvNS4JV7p (owner only)

This file lists every change made in the design that affects **how the app behaves**:

- product rules and validation
- what users see in different roles and states
- new screens and entry points
- navigation
- counts that must come from the same source
- copy standards
- design-system rules for the theme

Pure visual polish is not listed. For that, the canvas is the source of truth. Newest entries come first inside each section.

> **Important – the handoff pack in this folder is out of date.** `design/2027/README.md`, `docs/*.md`, `screens/` and
> `screenshots/` describe the earlier «Stille» direction (71 boards). On the canvas, that direction is now archived
> («Arkiv · tidligere app-design»). The **main design** is the new app (107 boards, pages «App · Hovedskjermer» to «Designsystem»).
> Its files are named `Ny-<Name>.dc.html` and use `mnx.css` / `mnx-icons.css`. Build from the new boards, and use this file
> for the rules.

Screen names below are canvas board names. The likely code screen is in brackets (from `src/screens`). Check before you change anything.

Status column: ☐ = not done in code yet. Tick it when it's built.

---

## 1. Product rules and validation

| | Where | Change | Old → new |
|---|---|---|---|
| ☑ | Legg ut, step «Beskriv» (`LeggUt/LeggUtWizard`, also `OfferWizard` for «Tilbyr hjelp») | Minimum length of the description | **20 → 10 characters.** Error: «Skriv minst 10 tegn. Du har {n}.» The title minimum stays at 5 («Tittelen trenger minst 5 tegn.»). The «Tittel og beskrivelse» summary row counts as complete at title ≥ 5 and description ≥ 10. ☑ (G10) both wizards: `stepErrors` / `offerErrors` and the Se over rows (`needRows`, `offerRows`) use title ≥ 5 and description ≥ 10, `nb.xLeggUt.wz.errDesc`; server edit rule lowered in migration 0166 (`src/screens/LeggUt/wizardModel.ts`, `offerModel.ts`, `needText.ts`) |
| ☑ | Prosjekter → «Start et prosjekt» (`felles/Projects`) | Minimum length of the project description | **20 → 10 characters.** Error: «Skriv en tittel og minst 10 tegn.» ☑ (G12) `src/screens/felles/ProjectsScreen.tsx` (title 5, description 10, error after the first try), `nb.xFelles2.projects.error`; test in `tests/screens/fellesPages.test.tsx` |
| ☑ | Hjem → Filtre sheet (`Search`/filters) | «Nullstill» button | **Disabled (dimmed)** when every filter is already at its default. Before, it looked active but did nothing. (src/components/oppdrag/HomeSheets.tsx (HomeFilterSheet), tests/screens/oppdrag.test.tsx) |
| ☑ | Legg ut wizard (all steps) | Validation on «Neste» | When a step has errors, **scroll to and focus the first field with an error**. ☑ (G10) «Neste» scrolls to the first wrong field (96 pt below the bar) and focuses title/description/amount (`LeggUtWizard.tsx`, `OfferWizard.tsx`, tests in `tests/screens/leggUt.test.tsx`, `offer.test.tsx`) |
| ☑ | Legg ut, step «Når» | Date chips | The list **starts at today** (no past days). ☑ (G10) the day strip starts today (`dayCells` in `src/screens/LeggUt/needText.ts`) |

## 2. Behaviour by role and state

### Oppdrag detail (`TaskDetail` / `Oppdrag`)
| | State | What the user sees |
|---|---|---|
| ☑ | **Own listing** (the viewer is the owner) | <ul><li>The ⋯ menu shows «Rediger oppdraget» and «Sett på pause eller avslutt». There is **no «Rapporter»**.</li><li>The save heart is **hidden**.</li><li>The owner card (avatar, name, rating) is **hidden**.</li><li>Copy speaks to the owner:<ul><li>«Du kan være fleksibel med tiden»</li><li>«To personer – du hjelper til selv»</li><li>«3 tilbud så langt»</li><li>price line «Ditt budsjett: ca. {x} kr»</li><li>bottom bar sub-line «Ditt budsjett»</li></ul></li><li>A banner «Dette er oppdraget ditt» shows «{n} tilbud venter på deg · {n} har sett det», with the buttons «Se tilbud» and «Rediger».</li><li>The main button is «Se tilbud ({n})».</li></ul> ☑ `src/screens/TaskDetailScreen.tsx`, `src/components/listing/Detail27.tsx` |
| ☑ | **Helper is paused** (the no-show rule) | Warm banner: «Pause fra å gi tilbud til {dato}», sub-line «Du kan fortsatt lese oppdrag og lagre dem.» The bottom button is **«Om pausen»** instead of «Gi tilbud». ☑ `src/screens/TaskDetailScreen.tsx`, `src/components/listing/Detail27.tsx` |
| ☑ | **Offer sent** | Green banner: «Du har gitt tilbud · ca. {x} kr», «Sendt {når} · venter på svar fra {navn}». Buttons «Endre» and «Trekk tilbud». Link **«Alle tilbud du har sendt»** opens the new screen below. Bottom bar: «Ditt tilbud: ca. {x} kr» + «Se samtale». ☑ `src/screens/TaskDetailScreen.tsx`, `src/components/listing/Detail27.tsx`, `src/components/GiTilbudSheet.tsx` |
| ☑ | **Free again** (the agreement was cancelled) | Banner «Ledig igjen – Avtalen ble avlyst, og Kari trenger hjelp i dag.» ☑ `src/screens/TaskDetailScreen.tsx`, `src/components/listing/Detail27.tsx` |
| ☑ | **Taken** | Banner «Oppdraget er tatt – Det tar ikke imot flere tilbud.» No «Gi tilbud». ☑ `src/screens/TaskDetailScreen.tsx`, `src/components/listing/Detail27.tsx` |
| ☑ | **Youth viewer** | Blue banner «Ungdomskonto – Med ungdomskonto kan du sende melding etter at du har gitt et tilbud.» ☑ `src/screens/TaskDetailScreen.tsx`, `src/components/listing/Detail27.tsx` |
| ☑ | All states | The bottom-bar sub-line («Budsjett · Kari H.») is **not underlined**. It is not a link. ☑ `DetailBar` in `src/components/listing/Detail27.tsx` (plain Text, no role) |

### New screen: «Tilbud du har sendt» (adult)
| | |
|---|---|
| ☑ | A list of offers the adult has sent on other people's oppdrag. Filters: Alle · Venter · Godtatt · Avsluttet (with counts). Each row shows the title, the owner, the price, a status pill, the offer message, and actions: **Chat**, **Trekk tilbudet** (with a confirm sheet «Trekke tilbudet? Du kan ikke angre …»), or **Se avtalen** when the offer was accepted. Info button «Slik fungerer tilbud». ☑ `src/screens/MineTilbudScreen.tsx`, `app/tilbud-sendt.tsx`, test `tests/screens/mineTilbud.test.tsx` |
| ☑ | Entry points: a row on **Meg** under the four tiles («Tilbud du har sendt», sub-line «{n} venter på svar», or «Ingen ennå» when empty), and the link in the «Offer sent» banner on Oppdrag. Youth keep their own `UngMineTilbud`. (Meg row → /tilbud-sendt: src/screens/MegScreen.tsx (the Oppdrag banner link is G3)) G3 part ☑: the banner link opens `/tilbud-sendt` (`TaskDetailScreen.tsx`, testID `all-sent`); the Meg row (G2) should link to `/tilbud-sendt` |

### Other screens
| | Where | Change |
|---|---|---|
| ☑ | Verifisering (`Verifiseringssenter`) → «Profilen din» checklist | A step that isn't done is an **empty circle**. Only done steps show a tick. The card title is «Profilen din» (it was «Bygg tillit», the same as the section heading). Stars are ink, not yellow. The verified badge is green. ☑ G13: `src/screens/VerifiseringssenterScreen.tsx` (empty ring / tick, «Profilen din», ink Stars, green outline badge), tests/screens/admin-verify.test.tsx |
| ☑ | Lag og foreninger (`felles/Organisations`), Partner/club detail | «Følg» = **primary** (filled navy). «Følger» = **secondary** (soft grey). Before, it was the other way round. G6 part ☑: Partner page «Følg» fill navy / «Følger» soft grey (`FollowPartnerButton` in `src/components/community/PartnerExtras.tsx`, test in `tests/screens/website.test.tsx`) ☑ (G12) Lag og foreninger rows and lag sheet: ink «Følg» / soft «Følger» in `src/screens/felles/OrganisationsScreen.tsx`; following is stored (migration 0175, `follow_organisation`); tests in `tests/screens/fellesPages.test.tsx` |
| ☑ | Events everywhere: feed card, Oppslagstavla, event detail, event chat, search, composer | Reply options are **«Kommer» / «Kanskje» / «Kan ikke»**, replacing «Skal» / «Interessert». Counts read «{n} kommer · {n} kanskje». Composer help text: «Dugnad, fest eller tur – naboer svarer «Kommer»». The group chat is created for people who answer «Kommer» or «Kanskje». ☑ (G4) Fellesskap feed card `src/components/community/FeedPost.tsx`, event page `src/screens/EventScreen.tsx` (Kommer / Kanskje / Kan ikke + party size), composer help text `src/components/community/FeedComposer.tsx`, «Kan ikke» sent as NOT_GOING in `src/screens/EventChatScreen.tsx`, stored in `supabase/migrations/0135_event_replies.sql`; counts «{n} kommer · {n} kanskje» from `nb.xFelles.counts`; chat for GOING+MAYBE (`inEventChat` in `src/domain/types.ts`). Oppslagstavla and search use the same API (their groups) |
| ☑ | Innstillinger (`Settings`) | The «Enkel visning» switch **opens the Enkel visning home** (`SeniorHome`). ☑ G13: switching it on saves `senior`, shows a toast and opens `/` (SeniorHome), `src/screens/SettingsScreen.tsx`, tests/screens/settings.test.tsx |
| ☑ | Profil (`Profile`) | «Se alle {n}» next to Vurderinger opens a **sheet with all reviews** (tabs «Som hjelper» / «Som oppdragsgiver»). ☑ `AllReviewsSheet` in `src/components/profile/ProfileReviews.tsx`, tabs/cards in `src/components/profile/Profile27.tsx`, opened from `src/screens/ProfileScreen.tsx` (tests in `tests/screens/profile.test.tsx`) |
| ☑ | Ungdom → profile photo sheet (`youth/YouthPhoto`) | Two options, like adults: **«Ta bilde»** and **«Velg fra bilder»**. (G14 ☑: src/screens/youth/YouthPhoto.tsx, «Fjern bildet» added when a photo is set; tests/screens/youthApp.test.tsx) |
| ☑ | Avtale → «Del trygt» sheet (`AvtaleSammendrag`) | The list is the user's **saved trusted contacts** (the same list as Trygghetssenter → Trygge kontakter), plus «Legg til trygg kontakt». ☑ (G7) `ShareSheet` in `src/components/avtale/AvtaleSheets.tsx` reads `useTrustedContacts` (the Trygge kontakter list) + «Legg til trygg kontakt» → `/trygge-kontakter`; test in `tests/screens/avtale.test.tsx` |
| ☑ | Avtale, action tiles | The tile labels are «Kalender», **«Del trygt»** (was «Trygg kontakt»), «Ny tid», «Gjør fast». Jobbdagen row sub-line: **«Se når Jonas er på vei og framme»**. The helper row has the «Chat» button on the right. ☑ (G7) tiles Kalender / Del trygt / Ny tid / Gjør fast, Jobbdagen sub «Se når {navn} er på vei og framme», host row with «Chat» on the right: `src/screens/AvtaleSammendragScreen.tsx`, `nbXAvtale.ts` `ag` |
| ☑ | Prosjekter | The user's own projects show a **«Ditt»** badge. ☑ (G12) «Ditt» ink pill in `src/screens/felles/ProjectsScreen.tsx` (testID `project-mine-<id>`), test in `tests/screens/fellesPages.test.tsx` |
| ☑ | Logg inn (`Onboarding/Login`) | While it waits for Vipps, the screen shows «Åpne Vipps igjen» + «Avbryt». The extra hint line «Fikk du ikke opp Vipps? Åpne appen igjen.» is **removed** (it repeated the button). The header title uses the normal title style. ☑ (`src/screens/Onboarding/LoginScreen.tsx`, `LoginView.tsx` – SubHeader title, no hint line) |
| ☑ | Foresatt (`Guardian`) | The «På Trygg tur» status is two lines: «På «Trygg tur» til kl. {tid}» / «Sjekket inn kl. {tid}». (G14 ☑: src/screens/GuardianScreen.tsx `tripLines`; late and done states also two lines; tests/screens/guardian.test.tsx) |
| ☑ | Lag og foreninger, «Mangler et lag?» box | Sub-line: «Si ifra, så legger vi det til.» ☑ (G12) `.fo-tip` in `src/screens/felles/OrganisationsScreen.tsx` (`nb.xFelles2.orgs.tipSub`) |
| ☑ | Ukas bilde (`felles/AreaPhotos`) | The «more» button reads **«Vis {rest} til»**, the number of photos not shown yet. It said «Vis alle 6» under the heading «7 bilder». ☑ (G12) `src/screens/felles/AreaPhotosScreen.tsx` («Vis {rest} til» / «Vis færre»), test in `tests/screens/areaPhotos.test.tsx` |

### Round 11 fixes
| | Where | Change |
|---|---|---|
| ☑ | Buttons, pills, chips, tabs (all screens) | **Never wrap onto two lines.** On small phones (360 pt) side-by-side buttons such as «Send melding» / «Legg til fast» (Profil) and «Skriv oppslag» / «Medlem» (Nabolag) stay on one line. ☑ (component) never wrap: `src/components/ui/Button.tsx`, `Pill.tsx`, `Chip.tsx`, `Segmented.tsx` (numberOfLines 1, adjustsFontSizeToFit on buttons); side-by-side screen buttons are the screen groups' G6 ☑: Profil «Send melding» / «Legg til fast» checked at 360 pt (`src/screens/ProfileScreen.tsx`, Button numberOfLines 1) |
| ☑ | Meldinger list | The message preview is **one line with «…»** (`numberOfLines={1}`). (src/components/inbox/MessageRow.tsx) |
| ☑ | Fellesskap header «Nordre Ål nabolag · 142 naboer» | One line; on narrow phones it ends with «…» before the chevron (it wrapped into a centred two-line block). The same pin icon as Oppslagstavla's switcher (that one used a different pin). ☑ (G4) one line, numberOfLines 1 + «…» before the chevron, `mappin` 14 pt: `src/screens/FellesskapScreen.tsx` |
| ☑ | Rediger profil → Område, Legg ut → Velg område | The list shows **all areas** at once (it was a small scroll box that cut off after 7, so Follebu and Segalstad bru were easy to miss). (src/screens/EditProfileScreen.tsx – the Område sheet lists every area as radio rows, no inner scroll box; tests/screens/profile.test.tsx) G10: Legg ut part done – «Velg område» is a sheet with every area of the kommune plus «Hele <kommune>», no scroll box: `src/screens/LeggUt/AreaSheet.tsx`) |
| ☑ | Rediger profil, «Lagret» state of the save button | Text colour = mute `#61667A` (was too pale to read). (src/screens/EditProfileScreen.tsx – «Lagret» pill text colors.mute on line2) |
| ☑ | Kart, water/place labels | Colour `#46647A` (was below 4.5 : 1 contrast). ☑ (G5) token `colors.mapLabel` `#46647A`; the app's Kart is a real tile map whose water and place names are drawn by the tiles, so the board's drawn water/place labels have no RN counterpart; the app's own text on the map (area names, counts, privacy pill) is ink/ink2 on white: `src/components/ListingsMap.tsx` |
| ☑ | Meg for a new user (no completed jobs) | «Året ditt» is a **neutral, locked tile** (not the dark highlight, not tappable) with «Klar etter første jobb». It opens once the first job is completed. (src/screens/MegScreen.tsx (MegTile locked), tests/screens/meg.test.tsx) |
| ☐ | Plurals | «1 kommentar» / «{n} kommentarer» (Fellesskap, Oppslagstavla). Avtalt sum: «1 fullført jobb» / «{n} fullførte jobber», «1 oppdragsgiver» / «{n} oppdragsgivere». (G4: Fellesskap «1 kommentar / {n} kommentarer» done in `nb.xFelles.comments`, `src/components/community/FeedComments.tsx`) (G8 part done: Avtalt sum `nb.xEtter.as.heroSub` in `src/i18n/nbXEtter.ts`, `src/screens/AgreedSumScreen.tsx`, tests/screens/newFeatures.test.tsx) (G12 part done: Oppslagstavla «1 kommentar / {n} kommentarer» via `nb.xFelles2.board.comments` in `src/i18n/nbXFelles2.ts`, `src/components/noticeboard/PostCard.tsx`; Nabolag «1 medlem / {n} medlemmer» in `nb.neighbourhood.membersAria`) |

### Official logos, badges and the Vipps button — round 14
| | Where | Change |
|---|---|---|
| ☐ | Everywhere | **Never draw or approximate a logo, mark, store badge or brand button.** The design shows dashed «official-asset slots»; the build uses the brand owner's own files, unchanged (list and sources in `design/final-2027/assets/official/README.md`). |
| ☑ | Start, Logg inn, Komponenter | The Vipps button is Vipps MobilePay's **official** «Fortsett med Vipps» button (or «Logg inn med Vipps»), orange Vipps version for Norway, **44 pt high**, full width, unchanged (their rules forbid home-made buttons or changing font, colour, radius or padding). The old design drew an orange 56 pt button with a white «V» square — don't build that. ☑ (component) `VippsButton` in `src/components/ui/VippsButton.tsx` (44 pt, radius 12, `VippsWordmark`); Start / Logg inn use it in their groups |
| ☑ | Logg inn (waiting) | «Åpne Vipps igjen» is a **normal app button** (ink), not a Vipps button (not an approved Vipps button text). The waiting tile uses the **real Vipps icon** from the repo (`VippsIcon` / `VippsSmile` in `src/components/VippsLogo.tsx`), never a drawn «V». (The design shows a neutral phone icon as a stand-in.) ☑ (`LoginView.tsx` – ink `Button` «Åpne Vipps igjen», `VippsIcon` in the tile) |
| ☑ | Logg inn – feil | The retry button is the official «Fortsett med Vipps» button (it restarts the Vipps flow). ☑ (`LoginView.tsx` – `VippsButton` on «Det gikk ikke» and «Innlogging avbrutt») |
| ☐ | Website download sections, hero, footer (`minnaboweb`) | The store slots use the site's existing `store_buttons.html` partial with the real Apple and Google Play logos from `static/img/stores/`. The old design drew its own logo shapes. The unused `.b-vipps` style is removed. |
| ☐ | Real logo files already in the repos (use them) | **App:** `src/components/VippsLogo.tsx` (`VippsIcon`, `VippsSmile`, `VippsWordmark`), `assets/Vipps_rgb_orange_pos.svg.webp`, `assets/vipps-rgb-oransje-neg.webp`, `assets/vipps…svg`, `colors.vipps`; MinNabo `src/components/BrandMark.tsx`, `assets/logo-icon.png`. **Website:** `templates/partials/store_buttons.html` with `static/img/stores/apple-white.png`, `apple-black.png`, `google-play.png` (keeps «Kommer snart til»); MinNabo `static/img/brand/`. Use these wherever a logo is needed; fetch official files only for logos not in the repo. |

### Appointments and dates — round 14
All 69 weekday–date pairs in the design were checked against the calendar (all correct). «Today» in the design is **Friday 25 December 2026**.

| | Where | Change |
|---|---|---|
| ☑ | Mine avtaler → Kommende | Lists **every** upcoming appointment, in date order: lør 26 (Kari, 10:00, «I morgen»), **søn 27 Måke innkjørsel – Jonas hjelper deg · 09:00**, **søn 27 Bære juletreet ut – Erik hjelper deg · 12:00**, man 28 (Grete), lør 2 (Jonas, IKEA-skap), plus undated ones. The two Sunday appointments were missing although Avtale and Varsler show them. Each row opens **its own** avtale. (G8: `src/screens/MineAvtalerScreen.tsx` – open avtaler sorted by date, undated last, each row → `/avtale/{id}`; tests/screens/mineAvtaler.test.tsx) |
| ☑ | Mine avtaler → kalender-sheet | «Legg til alle kommende · {n} avtaler» counts the dated upcoming appointments (was a fixed «3»). (G8: `calCount(dated.length)` in `src/screens/MineAvtalerScreen.tsx`; tests/screens/mineAvtaler.test.tsx) |
| ☑ | Jobbdag (customer) | Is the live view of **today's** job: header «Jobbdag · i dag», «Måke garasjetaket · kl. 09:00», checklist for that job (Flytte bilen ut av garasjen, Sperre av under takkanten, Måke taket, Rydde snøen foran garasjen, Strø med sand). Back → Mine avtaler. Mine avtaler «Pågår» → Jobbdag → Bekreft jobben → Gi vurdering is one job. ☑ (G7) `src/screens/JobbdagScreen.tsx`: «Jobbdag · i dag» on the job day, job line «{oppdrag} · kl. HH:MM», the job's own checklist (`useJobWorkspace`), back → `/avtaler`, «Marker som ferdig» → Fullfør → Gi vurdering; tests in `tests/screens/jobbdag.test.tsx` (G8 part done, Mine avtaler and Bekreft jobben side: «Pågår» live card → `/jobbdag/{id}`, Bekreft jobben back → Jobbdag, done → «Gi {first} en vurdering» → `/vurder/{id}` – `src/screens/MineAvtalerScreen.tsx`, `src/screens/CompletionScreen.tsx`; the Jobbdag screen itself is G7's) |
| ☑ | Jobbdag (helper) | Shows the helper's own job: «Måke innkjørsel hos Kari · kl. 10:00», the driveway checklist, timeline times for that job. ☑ (G7) same screen from the helper side: «{oppdrag} hos {navn} · kl. HH:MM», the helper hero («Klar for jobben?» …), timeline times from the avtale, the button Jeg kommer → Jeg er på vei → Jeg er framme → Jobben er ferdig: `JobbdagScreen.tsx`, test «helper: the button moves the day on» |
| ☑ | Avtale → «Jobbdagen» row | Before the job day it is **not a link**: «Åpner søndag morgen – da ser du når Jonas er på vei og framme.» It becomes the live Jobbdag link on the day. ☑ (G7) not a link before the day («Åpner {ukedag} morgen – da ser du når {navn} er på vei og framme.»), the live link on the day: `AvtaleSammendragScreen.tsx`; test in `tests/screens/avtale.test.tsx` |
| ☐ | Prices | One price per job everywhere: «Bære sofa til 3. etasje» = ca. 600 kr (Lagrede said ca. 350 kr). G3 part ☑: every price on Oppdrag, Gi tilbud, Tjenestedetaljer and «Tilbud du har sendt» reads the one listing price (`listingPrice`) or the one tilbud price (`formatProposalPrice`); the sample-data mismatch is not in the app (G11 part ☑: Lagrede rows read the listing's own price via homePrice, src/screens/SavedScreen.tsx) |

### Tab and filter states — round 13
Every tab, filter chip and segment on every screen was tapped and checked.

| | Where | Change |
|---|---|---|
| ☑ | Hjem, category filter (e.g. «Snømåking») | If «Haster nå» has matches but «Nye i nærheten» has none, don't show the big «Ingen … akkurat nå» empty state (it contradicted the card right above). Show a compact note instead: «Flere oppdrag i nærheten ligger i andre kategorier.» + «Alle kategorier». Sub-line: «Ingen andre akkurat nå». The big empty state is only for when the category has nothing at all. (src/screens/OppdragScreen.tsx, src/components/oppdrag/Home27.tsx (NoneNote)) |
| ☑ | Hjem, empty-state button | «Vis alle» → **«Alle kategorier»** (it sat next to the header link «Se alle», which opens a different screen). (src/screens/OppdragScreen.tsx) |
| ☑ | Søk i Fellesskap, no hits in one tab | «Ingen treff på «{søk}» i {fane}» (the search word was missing). ☑ (G12) `src/screens/felles/FellesSearchScreen.tsx` (`nb.xFelles2.search.noneTab`), test in `tests/screens/fellesPages.test.tsx` |
| ☑ | Prosjekter → Avsluttet | A finished project shows a **«Ferdig» badge**, not a «Støtt» button. In its detail sheet: «Prosjektet er ferdig. Takk til alle {n} som støttet!» instead of the support button. ☑ (G12) sand «Ferdig» pill and no «Støtt» on Avsluttet cards; the sheet footer shows «Prosjektet er ferdig. Takk til alle {n} som støttet!» (`src/screens/felles/ProjectsScreen.tsx`); tests in `tests/screens/fellesPages.test.tsx` |
| ☑ | Mine avtaler tabs | «Fullført» shows its count too («Fullført 3»), like every other tab row. (G8: `Tabs` counts on every tab, `src/screens/MineAvtalerScreen.tsx`; tests/screens/mineAvtaler.test.tsx) |
| ☑ | Meldinger → «Uleste» | The MinNabo official row shows only under «Alle». Under «Uleste» it made 4 rows while the chip said 3. Rule: a filter shows exactly the items its number counts. (src/screens/InnboksScreen.tsx, tests/screens/meldingerFinal.test.tsx) |

### One source of truth for people and items (data in the design was inconsistent)
| | Entity | Values to use everywhere |
|---|---|---|
| ☐ | Jonas Lie (helper) | 4,9 ★ · 23 jobber · 18 vurderinger · Søre Ål · «Snømåking og strøing» (the helper list said 38 jobber). G6 ☑: Profil reads rating, review count, job count and place from the one profile record (`src/screens/ProfileScreen.tsx`, `XdStats` in `src/components/profile/Profile27.tsx`); the numbers are sample data |
| ☐ | Thea Lund (helper) | 4,8 ★ · 12 jobber · Nordre Ål · «Plenklipp og hekkeklipp» (the helper list said 4,9 / 52; Lagrede said «Leksehjelp og barnevakt · Søre Ål»). |
| ☐ | Sander Berg (helper) | «Hjelp med PC og mobil» · Sentrum · 5,0 ★ · 12 jobber. Hjem and Lagrede called this helper «Magnus R.» with Sander's photo. |
| ☐ | Nora Sand (helper) | 4,7 ★ · 21 jobber · Vingrom · «Hundelufting og kattepass» (Lagrede said 4,8 · Søre Ål). |
| ☐ | Trailer «Tilhenger 750 kg» | Owner **Arne Bakken, Nordre Ål**, on Fellesskap, Oppslagstavla, Utlån and Lagrede (Oppslagstavla said Ola Bakken, Utlån said Kari). (G12 part done: Utlån and Oppslagstavla read one title «Tilhenger 750 kg» from the lend item (demo data `dev/test-login/client.ts`); the owner shown is the real owner of the item – see `design/final-2027/questions/G12.md`) |
| ☐ | In code | Helper cards, lists, map, saved, chat headers and profiles all read the same user record; never store name/rating/job count per screen. G6 part ☑: Profil and Ny samtale read name/rating/jobs from the profile/owner record, nothing stored per screen (`src/screens/ProfileScreen.tsx`, `src/screens/StartChatScreen.tsx`) (G2: Hjem helper cards/rows read useProfile (src/components/oppdrag/Home27.tsx)) (G11 part ☑: Lagrede helper rows read name/photo/rating/jobs from useProfile, nothing stored per screen, src/screens/SavedScreen.tsx (FollowedRow)) G9 part ☑: the chat header line reads rating, reviews and jobs from `useProfile(counterpart)` (`ChatTopBar` in `src/components/chat/ChatTop.tsx`, test «the line under the name comes from the same profile record as Profil») |

### Larger text (iOS Dynamic Type / Android font scale) — round 12
Tested with all text at 130 %. The app must follow the phone's text size **and** the in-app «Tekststørrelse» setting.

| | Where | Rule / change |
|---|---|---|
| ☑ | All text containers | Use **min-height**, never a fixed height, for anything that holds text (fields, rows, buttons with two lines), so text grows instead of spilling out. Example fixed: Alle oppdrag area field («Lillehammer + nabokommuner / Øyer, Gausdal og Ringsaker»). ☑ (G5) Alle oppdrag area field `minHeight` 52 with a test: `src/screens/SeeAllScreen.tsx`, `tests/screens/seeAll.test.tsx`. ☑ (component) minHeight in `Button.tsx`, `Chip.tsx`, `Pill.tsx`, `Field.tsx`, `SearchField.tsx`, `Segmented.tsx`, `Layout.tsx` SubHeader, `List.tsx` |
| ☑ | Lagrede tabs | When the four tabs don't fit (large text or a narrow phone), the tab row **scrolls sideways**; the cut-off tab at the edge shows there is more. ☑ (component) `Tabs scrollable` in `src/components/ui/Segmented.tsx` |
| ☑ | Hjem «Trenger hjelp / Tilbyr hjelp» toggle | Labels **never wrap**. Cap the label at `maxFontSizeMultiplier={1.2}` so both fit. ☑ (component) `Segmented` caps labels at 1.2 in `src/components/ui/Segmented.tsx` |
| ☑ | Caps for fixed UI chrome | `maxFontSizeMultiplier`: tab bar labels 1.2, segmented toggles 1.2, small badges/pills on photos 1.2, the big «Året ditt» numbers 1.2. Body text, titles, list rows and buttons are **not** capped. ☑ (component) tab bar `src/components/BottomNav.tsx`, `Segmented.tsx`, `Pill onPhoto` in `Pill.tsx`; «Året ditt» numbers: `BIG_MAX_SCALE` 1.2 in `src/screens/YearRecapScreen.tsx` (G8) |
| ☑ | Hjem «Månedens hjelper» badge on helper photos | Never wider than the card; ends in «…» if it ever must. (src/components/oppdrag/Home27.tsx (HelperCard)) |
| ☑ | Value rows (Partner «Adresse», Tjenestedetaljer prices, Jobbdag) | The value on the right may wrap onto two lines (right-aligned) instead of running off the screen; the label on the left never shrinks. ☑ (component) `KeyValueRow` in `src/components/ui/List.tsx` (value wraps right-aligned, label never shrinks) G6 ☑: Partner «Adresse», prices and opening hours use an `.xd-price` row with the same rule (`PriceRow` in `src/screens/PartnerScreen.tsx`) |
| ☑ | Innstillinger → Tekststørrelse | The row icon is a **«T» text icon** (it was the pencil, which means «edit» everywhere else). ☑ (component) `type` glyph + `theme.meaningIcons.textSize` in `src/theme/theme.ts`, `icons2027.ts`, `iconMap.ts` |

### Tap areas must not overlap
| | Where | Rule |
|---|---|---|
| ☑ | Chips in a group (Vurdering «Hva var bra?», filters) | Chips sit 8 pt apart, so each chip's extra hit area (`hitSlop`) is at most **3 pt** per side; neighbours' tap areas never overlap (a tap just next to «Punktlig» selected «Grundig»). ☑ (component) `Chip` hitSlop `CHIP_HIT_SLOP` (3) in `src/components/ui/Chip.tsx`, `src/theme/theme.ts` |
| ☑ | Tall rows (≥ 48 pt, e.g. Uteblitt «Hva skjedde?» options) | No extra hit area; the row itself is the target. ☑ (component) `OptionRow` / `ListRow` / `OptionCard` have no hitSlop: `Option.tsx`, `List.tsx`, `Controls.tsx` |

### Saved posts (new — the gap also exists in the live app)
Posts can be saved from Fellesskap, Oppslagstavla and an event (⋯ → «Lagre»), but there was **no place to see them**.
In the code: `FellesskapScreen` / `NoticeboardScreen` save with `useToggleSavedNotice`, and `SavedScreen` only has the tabs
`list | search | helpers`.

| | Where | Change |
|---|---|---|
| ☑ | Lagrede (`SavedScreen`) | **New tab «Innlegg»**, second in the row: «Oppføringer · Innlegg · Søk · Hjelpere». Data: `useSavedNoticeIds()`. Each row: type icon, title, «{type} · {forfatter} · {sted/dato}», and a **filled bookmark** button on the right that removes it (toast «Fjernet fra Lagrede» + «Angre»). Tapping the row opens the post / event / loan. (src/screens/SavedScreen.tsx (SavedPostRow), tests/screens/saved-search.test.tsx) |
| ☑ | Lagrede, tab row | With four tabs, each tab is as wide as its label (not equal widths), 14.5 px text. All four fit at 375 pt with normal text; when they don't (large text, narrow phone) the row scrolls sideways (round 12). (src/screens/SavedScreen.tsx – Tabs scrollable small) |
| ☑ | Lagrede, «Innlegg» empty state | Bookmark icon · «Ingen lagrede innlegg» · «Trykk ⋯ på et innlegg i Fellesskap og velg «Lagre innlegget».» · button **«Gå til Fellesskap»**. (src/screens/SavedScreen.tsx, src/i18n/nbXMeg.ts) |
| ☑ | Lagrede, all tabs | The one-line intro above a list («Vi sier fra når …», «Du får beskjed når …») is **hidden when the list is empty** (the empty state explains it). The «Pris og betaling …» note shows **only on «Oppføringer»**. Empty-state button: Oppføringer/Søk → «Utforsk» (Se alle), Hjelpere → «Utforsk» (Hjem). (src/screens/SavedScreen.tsx, tests/screens/saved-search.test.tsx) |
| ☑ | Fellesskap, Oppslagstavla, Arrangement → ⋯ → Lagre | One behaviour everywhere: the option toggles **«Lagre innlegget» / «Fjern fra lagrede»** (Oppslagstavla and Arrangement: «Lagre» / «Fjern fra lagrede»). Saving shows the toast **«Lagret»** with the link **«Se lagrede»** (opens Lagrede). Removing shows «Fjernet fra lagrede». Before, Fellesskap said «Innlegget er lagret» and could not be undone. ☑ (G4) Fellesskap ⋯ «Lagre innlegget» / «Fjern fra lagrede» `src/components/community/FeedPostMenu.tsx`, Arrangement ⋯ «Lagre» / «Fjern fra lagrede» `src/screens/EventScreen.tsx`; toast «Lagret» with action «Se lagrede» → /lagrede, «Fjernet fra lagrede» (`FellesskapScreen.tsx`, `EventScreen.tsx`). Oppslagstavla is its group's |

### Sheets: how they close
| | Kind of sheet | Close |
|---|---|---|
| ☑ | Menus (⋯ options), pickers (Sorter, Kalender) and confirm sheets | No ✕. Tapping outside, dragging down or «Avbryt» closes them; picking an option closes them. ☑ (component) `Sheet kind="menu"` (no ✕) in `src/components/ui/Sheet.tsx`; `ConfirmSheet` uses it (`Dialog.tsx`) |
| ☑ | Information and content sheets | **✕ in the header** (right side), plus tap outside / drag down. Added to: «Om tallene» (Avtalt sum), «Pålitelighet», «Merker og takk», «Bekreftet informasjon» (Profil), «Historikk» (Tilbud), «Slik fungerer tilbud» (Mottatte tilbud), «Slik teller det» (Uteblitt), «Trygt for begge» (Oppdrag and Tjenestedetaljer). ☑ (component) `Sheet kind="info"` (default, ✕ right in the header) in `src/components/ui/Sheet.tsx` G6 ☑: «Pålitelighet», «Merker og takk», «Bekreftet informasjon» use `Sheet` (info, ✕) in `src/screens/ProfileScreen.tsx` |

### Toasts: never cover a control
| | Where | Rule |
|---|---|---|
| ☑ | Default | Above the tab bar (bottom 124 pt incl. home indicator). ☑ (component) `src/components/ToastHost.tsx` (tab routes: navHeight + 38 + home indicator) |
| ☑ | Screens with a fixed action bar or quick replies | The toast sits **above** them: Chat (above the quick-reply chips, bottom 132), For meg (above «Hopp over» / «Se og gi tilbud», bottom 208), MinNabo (above the input). ☑ (component) `useToastOffset(bottom)` in `src/lib/toast.ts`, read by `ToastHost.tsx`; each screen passes its own offset. ☑ (G5) For meg `useToastOffset(208)` in `src/screens/ForMegScreen.tsx`; `ToastHost.tsx` now reads the offset with `useSyncExternalStore`, so a screen opened by a deep link is not missed (`tests/components/toastHost.test.tsx`) |
| ☑ | While a sheet is open | The toast shows at the **top** of the screen, over the status bar, so it never covers the sheet's buttons. ☑ (component) `src/lib/sheetState.ts` + `ToastHost.tsx` (top while a `Sheet` is open) |

### Destructive actions: always confirm or offer undo
Rule: an action that removes a link, blocks someone or deletes something **asks first** (a sheet with «Avbryt» + a red
button), **or** carries out the action at once and shows a toast with **«Angre»**. Never silently.

| | Where | Change |
|---|---|---|
| ☑ | Ungdom jeg følger (`Guardian`) → ⋯ → «Slutte å følge {navn}» | **New confirm sheet:** «Slutte å følge {fornavn}?» / «Du får ikke lenger se avtalene eller «Trygg tur». Hen får beskjed om at koblingen er fjernet.» / «Avbryt» · **«Slutt å følge»** (red). Before, it removed the link at once. (G14 ☑: src/screens/GuardianScreen.tsx, ConfirmSheet; migration 0185 tells the youth; tests/screens/guardian.test.tsx) |
| ☑ | Innstillinger → Foresatt → «Fjern kobling» (`Settings`) | **New confirm sheet:** «Fjerne koblingen til {fornavn}?» / «Du får ikke lenger beskjed når {fornavn} får en avtale. {fornavn} får vite at koblingen er fjernet.» / «Avbryt» · **«Fjern»**. ☑ G13: `src/components/GuardianSheet.tsx` (ConfirmSheet), copy in `src/i18n/nbXTrygg.ts` `gd`, tests/components/moreFeatures.test.tsx |
| ☑ | Youth profile → Foresatt → «Fjern koblingen» (`YouthApp` / youth Meg) | **New confirm sheet:** «Fjerne koblingen til foresatt?» / «{foresatt} får ikke lenger beskjed om avtalene dine. Hun/han får vite at koblingen er fjernet.» / «Avbryt» · **«Fjern»**. ☑ G13: same `GuardianSheet` (youth mode, used by YouthApp); «Hun/han» is the foresatt's name since the gender is unknown, `src/i18n/nbXTrygg.ts` `gd.removeTitleYouth/removeBodyYouth` (G14 ☑: src/screens/youth/YouthMeg.tsx; gender is not stored, so «Hen får vite …» – questions/G14.md; migration 0185 tells the foresatt; tests/screens/youthApp.test.tsx) |
| ☑ | Profil → ⋯ → «Blokker {navn}» (`Profile`) | **New confirm sheet**, the same as in Chat: «Blokkere {fornavn}?» / «Dere kan ikke sende meldinger til hverandre. {fornavn} får ikke beskjed.» / «Avbryt» · **«Blokker»**. When already blocked: «Oppheve blokkeringen?» / «… kan se profilen din og skrive til deg igjen.» / «Opphev». Before, it blocked at once. ☑ `ConfirmSheet` block/unblock in `src/screens/ProfileScreen.tsx`, copy in `src/i18n/nbXProfil.ts` (test «block and unblock ask first» in `tests/screens/profile.test.tsx`) |
| ☑ | Nabolag → Medlem → «Forlat {nabolag}» (`Neighbourhood`) | Leaves at once, then shows the toast «Du har forlatt {nabolag}» with **«Angre»**, which rejoins. Before, there was no undo. ☑ (G12) `src/screens/NeighbourhoodScreen.tsx` (Medlemskap sheet → «Forlat {nabolag}», toast with «Angre» rejoins), test in `tests/screens/neighbourhood.test.tsx` |
| ☑ | Already correct (keep) | Slett oppføring (confirm), Trekk tilbudet (confirm), Avlys avtalen (confirm), Avslå tilbud (confirm), Logg ut (confirm), Oppheve blokkering (confirm), Fjern trygg kontakt (confirm), Skjul oppdrag/oppslag/kategori (undo), Avslutt oppføring (undo). ☑ fix-B checked, all still there: delete confirm + Avslutt «Angre» `src/screens/MyListingsScreen.tsx`; Trekk tilbudet confirm in `TaskDetailScreen.tsx`, `TilbudDetaljScreen.tsx` (Dialog), `MineTilbudScreen.tsx`, `youth/YouthOffers.tsx`; Avlys avtalen sheet with reason `AvtaleSammendragScreen.tsx`; Avslå confirm `ChatScreen.tsx`, `TilbudDetaljScreen.tsx` (AvslaSheet + «Angre»); Logg ut `SettingsScreen.tsx`, `MegScreen.tsx`; Oppheve blokkering `BlockedListScreen.tsx`, `ChatScreen.tsx`, `ProfileScreen.tsx`; Fjern trygg kontakt `TrustedContactsScreen.tsx`; Skjul oppdrag/kategori with «Angre» `OppdragScreen.tsx`, `SeeAllScreen.tsx`, Skjul oppslag `FellesskapScreen.tsx`, `NoticeboardScreen.tsx` |

### Text fields: keyboard, label and limits
| | Field (screen) | Attributes / behaviour |
|---|---|---|
| ☑ | Every search field (Hjem, Søk i Fellesskap, Hjelp, Meldinger, Legg ut «Søk etter kategori») | Search field with a **«Søk» key** on the keyboard (RN: `returnKeyType="search"`). ☑ (component) `SearchField` sets `returnKeyType="search"` in `src/components/ui/SearchField.tsx` |
| ☑ | Every chat/comment field (Chat, event chat, MinNabo, Ny samtale, question to a helper, comment on a post) | **«Send» key** (RN: `returnKeyType="send"`). (G4: Fellesskap comment field `returnKeyType="send"` in `src/components/community/FeedComments.tsx`) G3 part ☑: question to a helper (`src/components/ListingQuestions.tsx`, test in `tests/screens/newFeatures.test.tsx`) G6 part ☑: Ny samtale `returnKeyType="send"` + `submitBehavior="submit"` (`src/screens/StartChatScreen.tsx`, test in `tests/screens/startChat.test.tsx`) G9 part ☑: Chat, event chat and MinNabo share `ChatInput` (`returnKeyType="send"`, `submitBehavior="submit"`, `enterKeyHint="send"`) in `src/components/chat/ChatParts.tsx`; tests in `tests/screens/chat.test.tsx`, `arrangementChat27.test.tsx`, `minnabo.test.tsx` |
| ☑ | Jobbdag «Legg til noe på lista» | «Ferdig» key (`returnKeyType="done"`). ☑ (G7) `returnKeyType="done"`, button off under two letters: `JobbdagScreen.tsx`, test «the field has the «Ferdig» key» |
| ☑ | Trygge kontakter → Navn / Mobilnummer | Name: `textContentType="name"`, `autoCapitalize="words"`. Phone: **phone keypad** (`keyboardType="phone-pad"`, `textContentType="telephoneNumber"`). ☑ G13: `src/screens/TrustedContactsScreen.tsx` |
| ☑ | Husstand code, Foresatt code | **All caps** (`autoCapitalize="characters"`), no autocorrect or spellcheck. (G11 part ☑: Husstand join field autoCapitalize characters, autoCorrect/spellCheck off, src/screens/HouseholdScreen.tsx, tests/screens/household.test.tsx) (G14 part ☑: Foresatt code fields in src/screens/GuardianScreen.tsx and src/components/GuardianSheet.tsx – characters, autoCorrect/spellCheck off, autoComplete off; tests/screens/guardian.test.tsx) |
| ☑ | Bedrift → Organisasjonsnummer | Number keypad, max 11 characters (9 digits + spaces), no autocomplete. ☑ G13: `keyboardType="number-pad"`, `maxLength={11}`, `autoComplete="off"`, `src/screens/BedriftRegistreringScreen.tsx`, tests/screens/admin-verify.test.tsx |
| ☑ | Oppsett → Kommune | Autofill as a city/municipality (`textContentType="addressCity"`). ☑ (`src/screens/Onboarding/SetupScreen.tsx` – `textContentType="addressCity"`) |
| ☑ | Rediger profil → Om meg | **Max 400 characters enforced** (`maxLength={400}`). The counter «n / 400» existed, but the field didn't stop at 400. (src/screens/EditProfileScreen.tsx maxLength 400; tests/screens/profile.test.tsx) |
| ☑ | Varslinger → Stille timer «Stille fra / Stille til» | A **time picker**, not a free text field. ☑ G13: two `TimeField`s in the Stille timer sheet, `src/screens/NotificationPrefsScreen.tsx` |
| ☐ | All fields | Every field has an accessible name that equals its visible label (`accessibilityLabel`), for example «Adresse», «Beskjed (valgfritt)», «Navn på laget», «Tittel», «Beskrivelse», «Viktig å vite», «Presenter deg», «Hva vil du få til?», «Hjemmenotater», «Hva gjorde du?», «Hva låner du ut?», «Hvor og når kan den hentes?», «Kort grunn (valgfritt)». (G12 part done: «Navn på laget» `src/screens/felles/OrganisationsScreen.tsx`, «Hva vil du få til?» / «Fortell litt mer» `src/screens/felles/ProjectsScreen.tsx`, «Hva låner du ut?» / «Hvor og når kan den hentes?» `src/components/lend/LendItemForm.tsx`, «Presenter deg» `src/screens/felles/NabolagInfoScreen.tsx`, «Tittel» `src/screens/felles/AreaPhotosScreen.tsx` – each Field label equals the input's accessibilityLabel) 1 part ☑: «Hjemmenotater», «Hva gjorde du?», «Om meg», «Kode» fields named by their label: src/screens/EditProfileScreen.tsx, src/components/profile/PortfolioManager.tsx, src/screens/HouseholdScreen.tsx) 0: Legg ut fields «Tittel», «Beskrivelse», «Viktig å vite», «Søk etter kategori», amount fields: `src/screens/LeggUt/NeedSteps.tsx`, `wzKit.tsx`) |

### Search fields: one pattern everywhere
| | Where | Rule |
|---|---|---|
| ☑ | All search fields (Hjem, Søk i Fellesskap, Meldinger, Hjelp) | Grey filled field with full radius. While focused: 1.5 pt ink outline. **One** clear button: a thin ✕ (14 pt icon, 32 pt hit area, label «Tøm søket») that appears when there is text. **No system clear button**: RN `clearButtonMode="never"` on iOS; nothing extra on Android. (In the design, the browser added its own blue ✕ next to ours, so two ✕ showed.) ☑ (component) `src/components/ui/SearchField.tsx` (grey, full radius, 1.5 ink focus ring, one ✕ «Tøm søket» 14/32, `clearButtonMode="never"`) |
| ☑ | Hjelp search | Now has the same «Tøm søket» ✕. The «Søkeresultat» label is hidden when there are no hits. ☑ G13: `SearchField` clear «Tøm søket», heading only with hits, `src/screens/HelpScreen.tsx`, tests/screens/newFeatures.test.tsx |
| ☐ | No results, all searches | Title **«Ingen treff på «{søk}»»** everywhere (Hjelp said «Fant ikke noe svar», Meldinger «Ingen treff»). Keep each screen's own help line and button. (G2: Hjem search (src/screens/HomeSearchScreen.tsx) and Meldinger (src/screens/InnboksScreen.tsx) done) (G13: Hjelp «Ingen treff på «{søk}»» + «Skriv til oss, så hjelper vi deg.», `src/screens/HelpScreen.tsx`) |
| ☑ | Meldinger search | The line «0 treff for «…»» is not shown when there are no hits (it repeated the empty state). With hits: «{n} treff for «{søk}»». (src/screens/InnboksScreen.tsx, tests/screens/meldingerFinal.test.tsx) |

### Accessibility: one screen title per screen
| | Where | Rule |
|---|---|---|
| ☑ | Every screen | Exactly **one** element has `accessibilityRole="header"` as the screen title. Where there is a top bar title, that is the header. Big titles in the content below it (Avtale «Jonas hjelper deg …», Jobbdag «Jonas er på vei», Tilbud «ca. 450 kr», Bekreft jobben, Gi vurdering) are secondary headings. ☑ (component) `SectionHeader` and `StateView` titles are no longer headers; `SubHeader titleIsHeader` (`SectionHeader.tsx`, `States.tsx`, `Layout.tsx`); per-screen checks are the screen groups' |
| ☑ | Profil | The empty top bar title is not a header. The name («Jonas Lie») is the screen header. ☑ `SubHeader titleIsHeader={false}`, name is the header (`src/screens/ProfileScreen.tsx`, test «exactly one header» in `tests/screens/profile.test.tsx`) |
| ☑ | Chat, event chat, MinNabo chat, Året ditt | The name in the header bar is the screen header. (G8 part done, Året ditt: «Året ditt» in the brand row is the only header, `src/screens/YearRecapScreen.tsx`; tests/screens/newFeatures.test.tsx) G9 part ☑: `ChatHead` in `src/components/chat/ChatParts.tsx` (name has `accessibilityRole="header"`), used by `ChatScreen` (via `ChatTopBar`), `EventChatScreen`, `MinNaboScreen`; one-header tests in the three suites |
| ☑ | Hjem, Kart, Søk i Fellesskap | These have no visible title, so give the screen a hidden header label: «Hjem», «Kart», «Søk i Fellesskap». ☑ fix-B checked: hidden `accessibilityRole="header"` in `src/screens/OppdragScreen.tsx`, `src/components/ListingsMap.tsx`, `src/screens/felles/FellesSearchScreen.tsx` (youth Hjem has a visible title); one-header tests in `tests/screens/oppdrag.test.tsx`, `kart.test.tsx`, `fellesPages.test.tsx` |
| ☑ | Section headings | Sections directly under the screen title are level 2 (Vurdering «Hva var bra?», Uteblitt «Hva skjedde?», Vilkår sections, Prosjekter and Oppslagstavla card titles, Søk-sections). ☑ fix-B: every design `h2` is a level-2 heading (`HEADING_2` from `src/lib/a11yLevel.ts`, `Sec2 heading`): components `SectionHeader`, `Sheet` title, `Sec` (avtale/Xa), `XdSection` (Profile27), `DetailSection`/`SecTitle` (listing), `ProfileSheets`, `InboxExtras`, `LeggUtChooser`, `StillAvailableCard`, `RescuePanel`, `SeasonalRow`, `FeedPostMenu`, `FeedComposer`, `PartnerCards`, `FellesPartners`, `EventsCalendar`, `LendItemSheet`, `GiTilbudSheet`, `TilbudSheets`, `HomeSheets`, `Detail27`; screens Meg (`mg-h`, Feriemodus), Søk, Fellesskap alert, TaskDetail «Lignende», Fullføring, Vurdering («Hvordan gikk det?», Kommentar, Bilde), Uteblitt «Dette skjer nå», Avtalt sum, Varsler «Nye/Tidligere», Mottatte tilbud «Avsluttede», Bedrift, Verifisering, Partnere, For meg, Ny samtale, Tilbud/Avtale/Jobbdag hero titles. Tests count level-1 headers with `levelOneHeaders()` (`tests/testUtils.tsx`); level-2 checks in `oppdrag`, `notifications`, `detail` tests |

### Navigation: back targets (for a deep link with no history)
| | Screen | Back goes to |
|---|---|---|
| ☑ | Mottatte tilbud | Mine oppføringer ☑ (G7) `MottatteTilbudScreen.tsx` (`canGoBack ? back : replace('/mine')`), test in `tests/screens/tilbud.test.tsx` |
| ☑ | Uteblitt | Avtale ☑ `src/screens/UteblittScreen.tsx` (`canGoBack ? back : replace('/avtale/{id}')`), tests/screens/etter2027.test.tsx |
| ☑ | Tjenestedetaljer («Tilbyr hjelp» detail) | Hjem (was «Alle oppdrag») ☑ `app/oppdrag/[id].tsx` (`canGoBack ? back : replace('/')`), test in `tests/screens/offer.test.tsx` |

## 3. Counts that must come from one source

These numbers didn't match between screens in the design. In code, each one must come from **one query/selector**, not separate hard-coded values.

| | Number | Shown on | Rule |
|---|---|---|---|
| ☑ | Saved items | Meg «Lagrede» tile, Lagrede tabs | Meg = **total** of Oppføringer + **Innlegg** + Søk + Hjelpere (design: 6 + 3 + 3 + 3 = «15 lagret»). (src/screens/MegScreen.tsx, tests/screens/meg.test.tsx) |
| ☑ | My listings | Meg «Mine oppføringer» tile | The sub-line = number of **active** listings («7 aktive»). The red «{n} nye» pill = **new offers**. Don't show the same number twice. (src/screens/MegScreen.tsx) |
| ☑ | Unread notifications | Enkel visning «Varsler» badge, Varsler «Uleste · n», bell dot | The same unread count everywhere. ☑ (G5) all three read the one `notifications` query: bell dot `useUnreadNotificationCount`, Varsler «Uleste · n» counts unread rows of `useNotifications` (same query key), Enkel «Varsler» uses `useUnreadNotificationCount`: `src/api/queries.ts`, `src/screens/NotificationsScreen.tsx`, `src/screens/SeniorHomeScreen.tsx` |
| ☑ | Unread conversations | Meldinger tab badge, «Uleste» chip, Enkel visning «Meldinger» | The same count (threads, not messages). The design's tab badge was a fixed «3», also for a new user with 1 unread. (src/api/queries.ts (useUnreadConversationCount), src/screens/InnboksScreen.tsx, src/components/PushBridge.tsx) G5: Enkel visning «Meldinger» uses `useUnreadConversationCount`, the same hook as the tab badge in `src/components/BottomNav.tsx`: `src/screens/SeniorHomeScreen.tsx`; the «Uleste» chip is Meldinger's group) |
| ☑ | Members of a neighbourhood | Fellesskap header, Nabolag, Nabolagsinfo, «Bytt nabolag» sheet | The same count. ☑ (G4) Fellesskap header and «Vis innlegg fra» sheet both read `NabolagSummary.memberCount` of the same row: `src/screens/FellesskapScreen.tsx`; Nabolag / Nabolagsinfo are their groups' |
| ☑ | A user's rating, review count, job count | Profile, offer cards, Sammenlign, chat header, Hjem helper cards | The same values everywhere. «Vurderinger» = number of reviews. «jobber» = completed jobs. ☑ (G7 part) offer cards, Tilbud, Sammenlign, Avtale and Jobbdag read rating, review count and completed jobs from the same profile record (`useProfile` → `rating`, `completedJobs`); Profile, chat header and Hjem cards are their groups' (G2: Hjem helper cards done (src/components/oppdrag/Home27.tsx)) G6 part ☑: Profil stat box and «Se alle {n}» use `profile.rating.count` and `jobsCompleted`; Ny samtale uses the owner record (`src/screens/ProfileScreen.tsx`, `src/screens/StartChatScreen.tsx`, test «one source» in `tests/screens/profile.test.tsx`) |
| ☑ | «Medlem siden» | Meg, Profil | = account creation year. It must not be later than the Vipps verification date. (src/screens/MegScreen.tsx (memberSinceDate year)) G6 part ☑: Profil uses `memberSinceYear` = earlier of account creation and Vipps date (`src/domain/memberSince.ts`, `tests/domain/memberSince.test.ts`) |
| ☑ | Trusted contacts | Trygghetssenter, Trygg tur, Avtale «Del trygt» | One list. ☑ (G7 part) Avtale «Del trygt» and Jobbdag Trygg tur both read `useTrustedContacts` (`src/lib/trustedContacts.ts`), the list Trygghetssenter › Trygge kontakter edits |

## 4. Copy standards (use everywhere)

| | Rule | Text |
|---|---|---|
| ☑ | Payment note, long | «Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.» ☑ (component) `PAYMENT_NOTE` / `PaymentNote` in `src/components/ui/Chat.tsx` |
| ☑ | Payment note, short (sheet footers) | «Pris og betaling avtales direkte mellom dere.» ☑ (component) `PAYMENT_NOTE_SHORT` / `PaymentNote short` in `src/components/ui/Chat.tsx` |
| ☑ | Payment consent checkbox | «Jeg forstår at pris og betaling avtales direkte med {navn}.» ☑ `src/i18n/nb27Tilbud.ts` `td.ack` |
| ☐ | Vipps identity | Always **«Bekreftet med Vipps»** (sentence case mid-line: «★ 4,9 · bekreftet med Vipps»). Never «Vipps-verifisert». G6 part ☑: Ny samtale «Bekreftet med Vipps · ★ 4,9 (18)», Profil «Navn bekreftet med Vipps» (`src/i18n/nbXProfil.ts`) (G13 part ☑: Innstillinger card, Verifisering hero «Bekreftet med Vipps · {måned år}», Personvern «Slik ser andre deg», `src/i18n/nbXTrygg.ts`) G9 part ☑: chat header verified tick labelled «Bekreftet med Vipps» (`ChatTopBar`) |
| ☐ | Text after «·» | Lowercase, except proper nouns. Examples: «Trenger hjelp · lør 9. jan · ca. 300 kr», «Lillehammer · bare min kommune», «Søre Ål · innen ons 30. des». (G5: Alle oppdrag, Kart, Forslag til deg meta lines use the shared `homeMeta` / `listingSchedule`) (G10: Legg ut Se over rows and card meta, Publisert card line «Nordre Ål · fra 300 kr»: `needText.ts`, `offerModel.ts`, `PublishedScreen.tsx`) |
| ☐ | Weekdays | Capital letter only at the start of a line («Lør 2. jan»), lowercase mid-line («Nordre Ål · lør 26. des»). (G5: Enkel visning «Lør kl. 10:00 · Måke innkjørsel» starts the line with a capital, `src/screens/SeniorHomeScreen.tsx`) (G10: Legg ut «Når» row «Innen ons 30. des · formiddag», day chips: `needText.ts`) |
| ☑ | Time | «kl. HH:MM», 24 h, with a leading zero («kl. 06:30», never «kl. 6.30»). Ranges use an en dash: «11:00–14:00». ☑ (G7 part) Tilbud, Avtale and Jobbdag use «kl. HH:MM» via `formatTime` (`nb.xa.dayAt`, `jobLine`) (G5: Enkel visning now «kl. 10:00», was «kl. 10»; Varsler times «13:48» / «I går 21:10»: `SeniorHomeScreen.tsx`, `NotificationsScreen.tsx`) |
| ☑ | Prices | «ca. 450 kr», «fra 300 kr», «etter avtale». Thousands use a space: «1 200 kr». ☑ (G7 part) tilbud prices via `formatProposalPrice` («ca. 450 kr», «1 200 kr» with `groupThousands`), materials «ca. 120 kr» |
| ☐ | Language lists | «Norsk, engelsk» (only the first word capitalised). G6 part ☑: Profil languages via `languagesLabel` («Norsk, engelsk») in `src/i18n/nbXProfil.ts`, test in `tests/domain/memberSince.test.ts` |
| ☑ | Delete-account path (Vilkår) | «Meg → Innstillinger → Slett konto». ☑ G13: `src/content/terms.ts` (the website's copy of the terms is outside this repo and needs the same change) |
| ☑ | Event replies | «Kommer», «Kanskje», «Kan ikke» (see section 2). ☑ (G4) see section 2 row: `FeedPost.tsx`, `EventScreen.tsx`, `nbXFelles.ts` |

## 5. Design-system rules for the theme (`src/theme`)

| | Rule |
|---|---|
| ☑ | **Colour tokens:** mute `#61667A`, lime-dark `#4A7406`, ok `#187A42`, danger `#C8302A`, warn `#8F5400`, tab-bar labels `#5F6476`. Lime is never used as text on white. ☑ (component) `src/theme/theme.ts` colors (mute, limeDeep, ok/okText, danger, warn, tabLabel) |
| ☑ | **Corner radius:** 12 buttons and inputs (the Vipps button too) · 16 small notes, alerts and inline panels · 20 cards and 2-column tiles · 24 hero/feature cards · full radius for pills, chips and search fields. ☑ (component) `src/theme/theme.ts` radius (button/input 12, note 16, card 20, hero 24, full) + `tokens.ts` |
| ☑ | **Type scale (Bricolage):** 30 tab-root titles · 26 flow and detail titles · 24 hero-card titles · 21 section headings · 19 card titles. Body (Figtree): 15 body · 13.5 meta · 13 notes · 11–12 labels. ☑ (component) `src/theme/theme.ts` text roles pageTitle 30, flowTitle 26, heroTitle 24, sectionHead 21, cardHead 19, body 15, meta 13.5, note 13, labels 11–12 |
| ☑ | **Text wrapping:** no single word alone on the last line. Headings use balanced wrapping. Short descriptions and sub-lines use balanced wrapping. Paragraphs use «pretty» wrapping. In React Native, use `textBreakStrategy="balanced"` on Android and check iOS by eye. This only changes *where* lines break: it must never make a one-line element (button, pill, chip, tab, preview) wrap. ☑ (component) `textBreakStrategy="balanced"` on StateView, SectionHeader and Sheet titles (`States.tsx`, `SectionHeader.tsx`, `Sheet.tsx`); screen text is the screen groups' |
| ☑ | **Tap targets:** at least 44 × 44 pt for every tappable element. Small text links and icon buttons («Se alle», «Les mer», «Endre», «Logg ut», ⋯, heart, location switchers, voice-message speed) get an invisible hit area (`hitSlop`) and don't grow visually. ☑ (component) `hitSlopFor()` / `MIN_TOUCH` in `src/theme/theme.ts`, used by `Button` sm/text, `IconButton`, `SearchField` ✕, `SectionHeader`, `OfflineBanner` |
| ☑ | **Section labels** (small caps labels like «TIL FELLESSKAP») line up with the left edge of the content below them. They must never add their own side margin inside an already padded block. ☑ fix-B checked every uppercase label (`text.eyebrow`/`xaGh`/`groupHead` and local caps styles): labels inside padded blocks have no side margin (`LeggUtValgScreen`, `PublishedScreen`, `PersonvernScreen`, `GuardianScreen`, `OrganisationsScreen`, `ProjectsScreen`, `EventChatScreen`); page-level labels use the same 20 pt gutter as the rows under them (`SettingsScreen`, `HelpScreen`, `NotificationPrefsScreen`, `NotificationsScreen`, `HomeSearchScreen`, `AgreedSumScreen`, `HouseholdScreen`, `LendScreen`, `SeasonScreen`, `youth/YouthMeg`, `BedriftRegistreringScreen`, `MottatteTilbudScreen`); nothing to change |
| ☑ | **Tiles** (Meg, Hjem «For deg», Legg ut categories): icon at the top, text at the bottom, the same top and bottom padding. (G2: Meg tiles and Hjem «For deg» done (src/screens/MegScreen.tsx, src/components/oppdrag/Home27.tsx)) ☑ (G10) Legg ut category tiles: icon at the top, name at the bottom, equal padding (`CatGrid` in `src/screens/LeggUt/wzKit.tsx`) |
| ☑ | **Cards with a list inside:** the last row has no bottom padding, so the card's top and bottom margins are equal. ☑ fix-B checked every design `:last-child` rule against its card: last rows drop the divider (and padding where the design does) in `GuardianScreen` (`.fs-a`), `VerifiseringssenterScreen` (`.vf-it`), `MegScreen` (`.mg-it`), `Profile27` (`.pf-off`), `PartnerExtras` (`.pt-ev`, `.td-qa`), `ListingQuestions`, `AgreedSumScreen` (`.as-p`), `UteblittScreen` (`.ub-line`), `NotificationPrefsScreen` (`.vs-sub`), `YearRecapScreen` (`.ad-card`), `EditProfileScreen` (`.rp-seg`), `OptionRow last`, `InfoRow last`, `KeyValueRow last`, Xa `Row line/padded`; `ListGroup` only draws dividers between rows; nothing to change |
| ☑ | **Legg ut «Til Fellesskap»:** a 2 × 2 grid of row tiles (icon + label). Before, it was 4 small tiles, and «Arrangement» wrapped. ☑ (G10) 2 × 2 row tiles (`LeggUtValgScreen.tsx`) |
| ☑ | **One icon per meaning** (same icon for the same thing on adult and youth screens): saved listings = heart · saved posts = bookmark · Trygge kontakter = people (`users`, was a heart on Meg) · Utlån = two arrows (`repeat`, youth screens used a key) · «Merk alle som lest» = double tick (`checks`, Meldinger used a single tick) · «Velg samtaler» = checklist (`list`). ☑ (component) `theme.meaningIcons` in `src/theme/theme.ts` |

## 6. Website (`minnaboweb`, separate repo, listed for completeness)

| | Change |
|---|---|
| ☐ | The desktop top navigation lines up with the 1200 px content column (logo and buttons on the same edges as the page content). |
| ☐ | Mobile footer «Last ned appen»: the App Store / Google Play buttons are 52 px tall (they collapsed to 32 px). |
| ☐ | Headings use balanced wrapping. Body text uses «pretty» wrapping. |
| ☐ | Facts match the app: Nordre Ål = 142 members, Jonas = 18 reviews, the article quote is «Jonas, student · Søre Ål». |

---

### How this file is kept
Every design change that affects a rule, a flow, a state, a count, copy standards or theme tokens is added here in the
same round it's made on the canvas. Pure visual polish is not listed; the canvas is the reference for that.
