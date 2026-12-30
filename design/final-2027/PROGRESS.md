# Build progress – final design 2027

Branch: `design-2027-final` (started 2026-12-30 from `redesign-2027` @ 288064d, see QUESTIONS 1).
Re-read this file, `QUESTIONS.md` and `git log` after a reset, then continue from the first ☐.

How the work is split: one helper per group, each in its own git worktree (branch `worktree-agent-<id>`),
merged into `design-2027-final` when it reports. Shared files (`src/i18n/nb.ts`, `src/theme/theme.ts`) are merged
by keeping both sides. Every group puts its copy in its own file `src/i18n/nbX<Group>.ts`.
Migrations: each group has its own number range (below) so files never clash. The orchestrator runs
`bash scripts/test-migrations.sh` after each merge (it uses one shared local database, so helpers can't run it at the same time).

## Steps
- ☑ 1. Read and plan (this file)
- ☑ 2. Tokens and assets (`src/theme`, `theme.icons`, fonts) – group F
- ☑ 3. Components (`src/components/ui/`, boards Ny-Komponenter + Ny-Tilstander) – group F
- ☑ 4. Screens – groups G1–G14 below
- ☑ 5. Backend changes the design needs (migrations listed under each group)
- ☑ 6. Change-log pass (133 of 139 ☑; the 6 open rows are website rows in minnaboweb, QUESTIONS 2)
- ☑ 7. Accessibility and robustness pass (tests/a11y: every route, 99 runs; styleRules static check)
- ☑ 8. Stress-test rounds 1 ☑ · 2 ☑ · 3 ☑ · 4 ☑ (STRESS_TESTS.md)
- ☑ 9. REPORT.md

## Groups → boards → code

| Group | Boards | Code | i18n file | Migrations |
|---|---|---|---|---|
| F Foundation | Ny-Komponenter, Ny-Tilstander, DESIGN_SYSTEM, change log §5 | src/theme/*, src/components/ui/*, theme.icons | nbXUi | – |
| G1 Kom i gang | Ny-Main, Ny-LoggInn (+Ny, Ung, Feil, Venteliste), Ny-Oppsett, Ny-Suspendert | Onboarding/WelcomeScreen, LoginScreen, SetupScreen, SuspendedScreen | nbXStart | 0120–0124 |
| G2 Hovedskjermer A | Ny-Hjem (+Mangler, Sok, Filtre), Ny-Meldinger (+Mangler, Valg), Ny-Meg (+Mangler, Ferie), tab bar | app/(tabs)/*, OppdragScreen (home), InnboksScreen, MegScreen | nbXMain | 0125–0129 |
| G3 Oppdrag detail | Ny-Oppdrag (+Mangler, Bilder, Tilbud, Ledig, Sendt, Tatt, Mitt, Ungdom, Pause), Ny-TjenesteDetaljer, Ny-MineTilbud (new) | TaskDetailScreen, app/oppdrag/[id], app/tilbud.tsx | nbXOppdrag | 0130–0134 |
| G4 Fellesskap tab | Ny-Fellesskap (+Mangler, Kommentarer, Innlegg, Velgtype), Ny-Arrangement | FellesskapScreen, app/arrangement/[id] | nbXFelles | 0135–0139 |
| G5 Hjem og utforsk | Ny-SeAlle, Ny-Kart, Ny-Varsler, Ny-ForMeg, Ny-Enkel | SeeAllScreen, MapScreen, NotificationsScreen, ForMegScreen, SeniorHomeScreen | nbXUtforsk | 0140–0144 |
| G6 Profiler | Ny-StartSamtale, Ny-Profil, Ny-Partner, Ny-Partnere | StartChatScreen, ProfileScreen, PartnerScreen, PartnersScreen | nbXProfil | 0145–0149 |
| G7 Tilbud og avtale | Ny-MottatteTilbud, Ny-TilbudDetaljer, Ny-Sammenlign, Ny-Avtale, Ny-Jobbdag (+Hjelper) | MottatteTilbud, TilbudDetalj/OfferDetail, Sammenlign, AvtaleSammendrag, Jobbdag | nbXAvtale | 0150–0154 |
| G8 Etter jobben | Ny-Fullforing, Ny-Vurdering, Ny-Uteblitt, Ny-MineAvtaler, Ny-AvtaltSum, Ny-AretDitt | Completion, Review, Uteblitt, MineAvtaler, AgreedSum, YearRecap | nbXEtter | 0155–0159 |
| G9 Chat | Ny-Chat, Ny-MinNabo, Ny-ArrangementChat | ChatScreen, MinNaboScreen, EventChatScreen | nbXChat | 0160–0164 |
| G10 Legg ut | Ny-LeggUtValg, Ny-LeggUt (+Beskriv, Mangler, Oversikt, Rediger), Ny-LeggUtTilbyr (+Oversikt), Ny-Publisert (+Tilbyr) | LeggUt/* | nbXLeggUt | 0165–0169 |
| G11 Meg-undersider | Ny-MineOppforinger, Ny-Lagrede, Ny-RedigerProfil, Ny-Husstand (+Sammen) | MyListings, Saved, EditProfile, Household | nbXMeg | 0170–0174 |
| G12 Fellesskap-undersider | Ny-Oppslagstavle, Ny-Utlan, Ny-FellesskapSok, Ny-Nabolag, Ny-NabolagInfo, Ny-Foreninger, Ny-Prosjekter, Ny-UkasBilde, Ny-Naboskap, Ny-Sesongsjekk | Noticeboard, Lend, felles/*, Neighbourhood | nbXFelles2 | 0175–0179 |
| G13 Trygghet + Innstillinger | Ny-Sikkerhet, Ny-Rapporter, Ny-TryggeKontakter, Ny-Blokkerte, Ny-Personvern, Ny-Verifisering, Ny-Innstillinger, Ny-Varslinger, Ny-Vilkar, Ny-SlettKonto, Ny-Hjelp, Ny-Bedrift (+Venter, Godkjent, Avvist) | Sikkerhet, Rapporter, TrustedContacts, BlockedList, Personvern, Verifiseringssenter, Settings, NotificationPrefs, Vilkar, DeleteAccount, Help, BedriftRegistrering | nbXTrygg | 0180–0184 |
| G14 Ungdom | Ny-Ungdomskonto, Ny-UngHjem, Ny-UngMineTilbud, Ny-UngProfil, Ny-Foresatt | YouthAccountScreen, youth/*, GuardianScreen | nbXUng | 0185–0189 |

Done: every step is ☑; the report is REPORT.md.

## Screen checklist (ticked when merged, typecheck + lint + tests green)

### F Foundation
- ☑ Tokens · ☑ icons (126, «T» icon) · ☑ components · ☑ Komponenter · ☑ Tilstander (940559e; full jest 165/165 suites, 987 tests; tsc clean)

### Screens
G1 ☑ Main ☑ LoggInn (5 states) ☑ Oppsett ☑ Suspendert (merged; migration 0120)
G2 ☑ Hjem (4) ☑ Meldinger (3) ☑ Meg (3) ☑ tab bar (merged; migration 0125)
G3 ☑ Oppdrag (10 states) ☑ TjenesteDetaljer ☑ MineTilbud at /tilbud-sendt (merged; migrations 0130, 0131)
G4 ☑ Fellesskap (5) ☑ Arrangement (merged; migration 0135 passes)
G5 ☑ SeAlle ☑ Kart ☑ Varsler ☑ ForMeg ☑ Enkel (merged; migration 0140)
G6 ☑ StartSamtale ☑ Profil ☑ Partner ☑ Partnere (merged; no migration)
G7 ☑ MottatteTilbud ☑ TilbudDetaljer ☑ Sammenlign ☑ Avtale ☑ Jobbdag (2) (merged; no migration)
G8 ☑ Fullforing ☑ Vurdering ☑ Uteblitt ☑ MineAvtaler ☑ AvtaltSum ☑ AretDitt (merged; migrations 0155, 0156)
G9 ☑ Chat ☑ MinNabo ☑ ArrangementChat (merged; migration 0160)
G10 ☑ LeggUtValg ☑ LeggUt (5) ☑ LeggUtTilbyr (2) ☑ Publisert (2) (merged; migrations 0165, 0166)
G11 ☑ MineOppforinger ☑ Lagrede ☑ RedigerProfil ☑ Husstand (2) (merged; no migration)
G12 ☑ Oppslagstavle ☑ Utlan ☑ FellesskapSok ☑ Nabolag ☑ NabolagInfo ☑ Foreninger ☑ Prosjekter ☑ UkasBilde ☑ Naboskap ☑ Sesongsjekk (merged; migrations 0175, 0176)
G13 ☑ Sikkerhet ☑ Rapporter ☑ TryggeKontakter ☑ Blokkerte ☑ Personvern ☑ Verifisering ☑ Innstillinger ☑ Varslinger ☑ Vilkar ☑ SlettKonto ☑ Hjelp ☑ Bedrift (4) (merged; migration 0180)
G14 ☑ Ungdomskonto ☑ UngHjem ☑ UngMineTilbud ☑ UngProfil ☑ Foresatt (merged; migration 0185)

## Change-log items → group
§1 Product rules: LeggUt min 10 → G10 · Prosjekter min 10 → G12 · Filtre «Nullstill» → G2 · scroll to first error → G10 · date chips from today → G10
§2 Oppdrag states, «Tilbud du har sendt» → G3 (Meg row → G2) · Verifisering, Trygghet → G13 · Følg/Følger, Mangler et lag, Prosjekter «Ditt», Ukas bilde → G12 · events Kommer/Kanskje/Kan ikke → G4 (+G9, G12) · Enkel visning switch → G13 · Profil reviews sheet, Blokker confirm → G6 · YouthPhoto, youth Foresatt confirm → G14 · Avtale Del trygt, tiles, Jobbdagen row → G7 · Logg inn → G1 · Foresatt → G14
Round 11: no wrap (F + all) · Meldinger preview → G2 · Fellesskap header → G4 · Område lists → G11/G10 · Lagret colour → G11 · Kart labels → G5 · Meg Året ditt locked → G2 · plurals → G4/G12/G8
Round 14 logos → F + G1 · dates/appointments → G7/G8 · prices → G11 · Round 13 tabs → G2/G12/G8 · one source of truth → all (§3)
Large text, tap areas → F + all · Saved posts → G11 (+G4/G12 save toggle) · sheets close → F · toasts → F · destructive confirms → G14/G13/G6/G12 · text fields → each owner · search fields → F (+G2/G12/G13) · a11y headers → all · back targets → G8/G7/G3
§3 counts → G2 (Meg), G5 (Enkel, Varsler), G2 (Meldinger), G4/G12 (members), G6 (ratings), G13 (trusted contacts)
§4 copy → all · §5 theme → F · §6 website → not in this repo (QUESTIONS)
