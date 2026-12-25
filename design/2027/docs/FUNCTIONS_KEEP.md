# Functions to keep – live app (1.3.x) → 2027 design

The 2027 design is a re-skin and restructure. **No existing function may be removed.** This list maps every function the
live app has today (from `docs/APP_REFERENCE.md`, `docs/SCREENS.md` and the routes in `app/`) to where it lives in 2027.

- **Drawn** = shown in the 2027 file named; build it as drawn.
- **Keep (not drawn)** = the function is still required but the 2027 file only shows the main path. Keep the existing
  logic and give it the 2027 look, using the place named in the «Where» column.
- Where a function had an API gap in the live app (see `docs/SCREENS.md`), the same gap applies – hide what has no data.

## Onboarding and access

| Function (live) | 2027 | Where |
|---|---|---|
| Velkommen with auto-advancing slides | Drawn | `Main` – 3-page story, 6.5 s, pause, tap/drag, Vipps CTA always visible |
| Vipps-only login (OIDC, edge function, `/vipps/callback`) and all states | Drawn | `LoggInn` (tweaks `vippsResult`, `youth`, `returning`, `registrationOpen`) |
| «Under 18 år? Se ungdomskonto» | Drawn | `Main` link + `LoggInn` youth result → `Ungdomskonto` |
| Samtykker: terms, privacy, age (from Vipps), each stored with timestamp in `consent_records` | Drawn | `Oppsett` step 1 «Før vi starter» (sheets «Vilkårene, kort fortalt» / «Slik bruker vi opplysningene», «Godta og fortsett» stores terms+privacy+age with time) |
| Optional «Tips om oppdrag» consent (migration 0024) | Drawn | `Oppsett` step 5 toggle «Tips om oppdrag · maks ett i døgnet»; also `Personvern` › Dine valg |
| Samtykke gate in `(tabs)/_layout` (can't be skipped by closing the app) | Keep | Unchanged logic; `/samtykker` can render Oppsett step 1 |
| Oppsett: name from Vipps + visningsnavn, optional photo | Drawn | `Oppsett` ferdig screen › «Gjør profilen din klar» (Visningsnavn sheet, Profilbilde sheet) |
| Oppsett: formål (trenger hjelp / småjobber / begge) | Drawn | `Oppsett` step 3 |
| Oppsett: kommune via «Bruk posisjonen min» (radar) or list, optional område, waitlist outside Innlandet | Drawn | `Oppsett` step 2 (map, locate button, kommune chips, «Annen» search sheet, «Si fra til meg» waitlist) |
| Rekkevidde (Min kommune / Nabokommuner / Innlandet) | Drawn | `Oppsett` step 2 «Vis oppdrag fra»; `Hjem` location sheet; `Innstillinger` › Område |
| Interests / categories | Drawn | `Oppsett` step 4 |
| Push permission | Drawn | `Oppsett` step 5 |
| Celebration + count of oppdrag nearby | Drawn | `Oppsett` ferdig |
| Youth gate: youth never sees adult tabs; youth consents required (`/ung`) | Keep | Unchanged; youth screens `Ungdomskonto`, `UngHjem`, `UngMineTilbud`, `UngProfil` |
| Suspended account screen | Drawn | `Suspendert` |

## Finding oppdrag

| Function | 2027 | Where |
|---|---|---|
| Home greeting, location row + sheet «Hvor vil du se oppdrag?» | Drawn | `Hjem` |
| Search bar → Søk | Drawn | `Hjem` → `Sok` |
| Category chips | Drawn | `Hjem`, `SeAlle` |
| Listing cards with save heart (+ «Lagret» toast with Angre) | Drawn | `Hjem`, `SeAlle` |
| «Se alle» with «N nye» | Drawn | `Hjem` «Nye i nærheten · 24 oppdrag» → `SeAlle` |
| «Oppdrag for meg» card | Drawn | `Hjem` dark card → `ForMeg` |
| Empty state «Utvid rekkevidde» | Keep | `Hjem` empty state uses the 2027 `EmptyState` with that action |
| Søk: live search, recent + popular, filters, sort (Relevans/Avstand/Nyeste/Pris), removable chips, all URL params | Drawn | `Sok` + `SeAlle` Filtre sheet |
| «Kun verifiserte» filter | Keep (not drawn) | Every user is Vipps-verified; keep the param working, put a switch «Bare verifiserte» in the Filtre sheet if the backend distinguishes |
| Distance slider | Keep (not drawn) | 2027 uses the three-step Rekkevidde; keep `km` param from saved searches working |
| Lagre søk with alerts | Drawn | `SeAlle` «Lagre søk», `Lagrede` › Søk (bell, «Kjør søk») |
| Oppdrag for meg: card stack, swipe, Ikke aktuelt (Angre), save, «Se og gi tilbud», counter, list toggle, finished state | Drawn | `ForMeg` (Hopp over ✕ · «Se og gi tilbud» · Lagre ♥, Angre, list view) |
| Lagrede: saved listings, saved searches, Hjelpere (followed) | Drawn | `Lagrede` |
| Map view | NEW | `Kart` (approximate area circles only) |
| Enkel visning (big tiles) | NEW | `EnkelVisning`, switched on in `Innstillinger` › Visning |

## Oppdrag / Tilbyr hjelp detail and contact

| Function | 2027 | Where |
|---|---|---|
| Photo gallery (counter, swipe), save, share | Drawn | `Oppdragsdetaljer`, `TjenesteDetaljer` |
| Status, title, budget, info grid, approximate-area map (circle, never pin), description, checklist, owner card | Drawn | same |
| Rapporter link | Drawn | `…` sheet «Flere valg» → `Rapporter` |
| Send melding → Ny samtale (conversation created on first message, opener chips) | Drawn | `StartSamtale` |
| Gi tilbud sheet: amount + chips or «avtales», message templates + counter, day/time chips, Forbehold, validation, preview, sending, success → chat; footer «Tilbud sendt»; Trekk tilbudet | Drawn | `Oppdragsdetaljer` (sheet, «Trekke tilbudet?» dialog) |
| «Tilbyr hjelp»: helper sends tilbud in the chat; avtale never closes the offer (0076) | Drawn / Keep | `TjenesteDetaljer` «Spør om hjelp» → chat; **helper side**: the chat attach sheet keeps a «Send tilbud» tile (helper only, opens the Gi tilbud sheet) |
| Youth: browse oppdrag only, limits enforced on the backend | Keep | `UngHjem` etc.; backend rules unchanged |

## Tilbud og avtaler

| Function | 2027 | Where |
|---|---|---|
| Mottatte tilbud: grouped per oppdrag, Nye/Besvart, status, Sammenlign | Drawn | `MottatteTilbud` |
| Youth offers marked «Ungdomskonto · 16 år» | Drawn | `MottatteTilbud` (Sander's offer line) – show for every youth offer, also in `TilbudDetaljer` header |
| Tilbudsdetaljer: Godta (summary + required checkbox → confetti → Avtale/Chat), Avslå (reasons, Angre), Be om endring (topics), sender view Trekk | Drawn | `TilbudDetaljer` |
| Sammenlign: columns, best marks, sort, choose | Drawn | `Sammenlign` |
| Avtale: locked stamp, countdown, parties, price, date, place («adressen er delt i chatten»), progress, Åpne chat, Del med trygg kontakt, Legg i kalender (expo-calendar), Åpne jobbdag, Avlys (cancel_agreement) | Drawn | `Avtale` («– om 2 dager», Kalender, Trygg kontakt, Mer, Jobbdagen, Avlys) |
| Mine avtaler: Kommende/Pågår/Fullført, week strip, role, «Uten dato», Avlyst | Drawn | `MineAvtaler` |
| Mine oppføringer: Aktive/Utkast/Avsluttet, Rediger, Pause/Aktiver, Avslutt (= Arkiver), Slett with Angre | Drawn | `MineOppforinger` (… sheet). Map Avslutt → ARCHIVED |

## Meldinger, chat, jobbdag

| Function | 2027 | Where |
|---|---|---|
| Innboks: live search, Alle/Uleste, status per conversation, unread, «Merk alle som lest» (Angre), read ticks | Drawn | `Meldinger` (tab renamed from «Innboks») |
| Chat: header, Aktiv nå, menu (profil, oppføring, demp, rapporter, blokker), pinned listing card + pinned message, inline offer card Godta/Avslå → «Avtale inngått», reactions (tap), pin (long-press), quick replies, attach (Bilde, Kamera, Foreslå tid, Send tilbud [helper], Del sted [after agreement]), status Sendt/Levert/Lest, typing | Drawn | `Chat` (+ extra 2027 tiles: Fil, Video, Send senere, Del oppdrag, Del adresse) |
| Jump to a message from search (`?melding=`) | Drawn / Keep | `Chat` search sheet; keep the param |
| Event group chat (`/arrangement/[id]`) | Drawn | `ArrangementChat` |
| MinNabo official channel | Drawn | `MinNabo` |
| Jobbdag: timer (start/pause/stop saved), checklist, materials, photos (Før/Underveis/Etter + slider), på vei/framme, ring/SMS, trygg tur, no-show | Drawn | `Jobbdag` (Verktøy row opens Tid, materialer og bilder) |
| Fullføring (two-party confirm, stats, Avtalt sum) | Drawn | `Fullforing` |
| Vurdering (role-aware question, tags, comment, photo, «Anbefales») | Drawn | `Vurdering` |
| Uteblitt / no-show flow | Drawn | `Uteblitt` |

## Legg ut

| Function | 2027 | Where |
|---|---|---|
| + tab asks «Hva vil du legge ut?» | Drawn | `LeggUtValg` |
| Oppdrag wizard (category, title with tips, description + quick questions + photos/cover, place, time, price or «Ønsker tilbud» + private estimate, equipment, who can offer + max distance, summary with «Endre»), validation with shake, Lagre utkast | Drawn | `LeggUt` (live preview card on every step) |
| Forhåndsvisning (Kortet / Detaljsiden toggle, readiness checklist, Publiser) | Keep (merged) | The 2027 wizard shows the card preview live on every step; keep `/legg-ut/forhandsvisning` as the last step with the 2027 look (card + detail preview toggle) |
| Publisert: check, live card, share sheet (copy link, SMS, e-post, system) | Drawn | `Publisert` |
| Tilbyr hjelp wizard | Drawn | `LeggUtTilbyr` |

## Profil and Meg

| Function | 2027 | Where |
|---|---|---|
| Meny sheet (everything else) | Drawn (moved) | New **Meg** tab (`Meg`) with the same rows: Tilgjengelig for småjobber (`available_for_jobs`), Mine oppføringer, Mine avtaler, Lagrede, Året ditt, Husstand, Avtalt sum, Utlån, Inviter en nabo, Verifisering, Trygghetssenter, Trygge kontakter, Blokkerte, Personvern, Varslinger, Feriemodus, Enkel visning, Innstillinger, Hjelp, Vilkår, Logg ut. Bedrift row behind the flag |
| Public profile: verified, member since, stats, Om, languages, services, Pålitelighet, Anbefalt av naboer, Vurderinger (filters, replies), Portefølje, Følg, Ta kontakt, Rapporter | Drawn | `Profil` (Portefølje rail, Vurderinger sheet, Pålitelighet sheet, … menu) |
| Own profile: «Slik ser andre deg», private details, Feriemodus | Drawn | `Meg`, `RedigerProfil` (eye icon = preview), `Personvern` › Slik ser andre deg |
| Rediger profil: photo, name locked from Vipps, visningsnavn, område, presentation, skills, portfolio, Lagre | Drawn | `RedigerProfil` |
| `/profil?fane=vurderinger` deep link | Keep | Opens the Vurderinger sheet on `Profil` |

## Fellesskap

| Function | 2027 | Where |
|---|---|---|
| Fellesskap feed, weather alert, stats «Denne uka» | Drawn | `Fellesskap` |
| Partners: Hovedpartner (max 4 in Innlandet), Lokale helter, Lokale støttespillere, «Takk», Bli partner (minnaboapp.no) | Drawn (more visible) | `Fellesskap` partner section + `Partnere` directory + `Partner` profile |
| Støtte til lag: next payout, vote, history, story | Drawn | `Fellesskap` › «Støtte til lag» sheet; `Partnere` «43 000 kr» card → `Foreninger` |
| Oppslagstavla: kinds with counts, compose (type/title/text, photo), comments (0048), save, edit, «Avsluttet» | Drawn | `Oppslagstavle` |
| Utlån (lend/borrow, requests, `?profil=`, `?fane=`) | Drawn | `Utlan` |
| Nabolag (groups, join/leave), Nabolag info | Drawn | `Nabolag`, `NabolagInfo` |
| Foreninger, Prosjekter, Ukas bilde, Naboskap, Sesongsjekk, Fellesskap-søk | Drawn | same names |
| Youth Fellesskap (`/fellesskap-ung`) | Keep | Same `Fellesskap` screen for youth (youth tab bar) |

## Trust, safety, settings

| Function | 2027 | Where |
|---|---|---|
| Verifiseringssenter (Vipps, phone, e-mail, bedrift, «Bygg tillit») | Drawn | `Verifisering` |
| Trygghetssenter: Trygg tur, Rapporter, Trygge kontakter, Blokkerte, tips | Drawn | `Sikkerhet` |
| Rapporter with context params (`?profil=`, `?listing=`, `?melding=`), block toggle | Drawn | `Rapporter` |
| Trygge kontakter (max 5, +47 validation, relation) | Drawn | `TryggeKontakter` |
| Blokkerte | Drawn | `Blokkerte` |
| Personvern: consent log, tips toggle, export, retention, Slik ser andre deg | Drawn | `Personvern` |
| Innstillinger: account, area, push/e-post, text size, enkel visning, feriemodus, språk, foresatt, logout (all devices), Slett konto | Drawn | `Innstillinger` |
| Varslinger: master, per type push/e-post, quiet hours, test notification | Drawn | `Varslinger` |
| Vilkår: TOC, reading progress, Kort fortalt, Til toppen, share/download, accepted date | Drawn | `Vilkar` |
| Slett konto: 3 steps incl. type SLETT, `delete_my_account` | Drawn | `SlettKonto` |
| Hjelp / FAQ / contact | Drawn | `Hjelp` |
| Bedrift registration (feature flag `businessRegistration`, never for youth) | Drawn | `Bedrift` («Skjult i appen nå» marker = flag off) |
| Husstand, Foresatt, Året ditt, Avtalt sum | Drawn | same names |
| Offline banner, loading/empty/error states | Drawn | `Tilstander` |
| Push notification deep links (every `route`) | Keep | Unchanged |

## Product rules (unchanged)
Vipps-only login · no payment UI (payment note near every price) · youth limits on the backend · approximate area only ·
two listing types (oppdrag / «Tilbyr hjelp») · no gradients · bokmål · 44 px targets · partners never get paid placement in search.
