# MinNabo – screen-by-screen checklist

> **Final 2027 design (2026-12-30):** every board and state is mapped to its route in `design/final-2027/SCREENS.md`,
> and the build status per board is in `design/final-2027/PROGRESS.md` (all 107 boards ☑). The per-screen behaviour
> notes below are older but still describe what each screen must do.

## Design file → existing route map

Routes are expo-router files in `app/`; most are one-line wrappers around a component in `src/screens/`.
Status: **exists** = a screen for this purpose is already there (still needs the re-skin) ·
**partial** = only part of the design exists, or it lives inside another screen ·
**missing** = nothing to build on.

| Design file | Route (`app/…`) | Screen component | Status | Notes |
|---|---|---|---|---|
| `Admin.dc.html` | – (removed) | – | removed 2026-10-11 | The Adminpanel is gone from the app on request: moderation, verification, users, partners and statistics are done on the website's admin (same database). The database's `admin_*` / `moderation_*` functions are untouched. |
| `Avtale.dc.html` | `/avtale/[id]` | `src/screens/AvtaleSammendragScreen.tsx` | ✅ done | Avlys = new `cancel_agreement` RPC (migration 0026, ACCEPTED → CANCELLED, reopens the oppdrag). Legg i kalender = expo-calendar, shown on iOS/Android when the agreed time contains a date. Job-day tools moved to `/jobbdag/[id]`. |
| `Bedrift.dc.html` | `/bedrift` | `src/screens/BedriftRegistreringScreen.tsx` | ✅ done | Org.nr format + mod-11 check + **live Enhetsregisteret lookup** (data.brreg.no: name, address, form), contact fields with validation, categories, consent → PENDING. Opens on the status (Sendt / Til verifisering / Verifisert, or rejected → send again) when already registered. |
| `Chat.dc.html` | `/chat/[id]` | `src/screens/ChatScreen.tsx` + `src/components/chat/*` | ✅ done | Tap bubble → reactions (stored as emoji 👍❤️😊✅), long-press → fest/løsne. Time proposals are text messages with a "📅 Tidsforslag:" marker rendered as cards; answers "✓ Tidspunktet passer" / "↻ Nytt tidspunkt ønskes". "Del sted" tile only after an agreement (existing feature, not in the design). Send tilbud opens the Gi tilbud sheet (helper only). Mute is on-device. Decline held for Angre. |
| `Fellesskap.dc.html` | `/(tabs)/fellesskap` | `src/screens/FellesskapScreen.tsx` | ✅ done (2027 ✅: area button → «Vis innlegg fra» sheet, search → /fellesskap-sok, shortcut rail, «Del noe med naboene» composer, farevarsel row + sheet, Lokale partnere rail + «Helter og støttespillere» → /partnere, «Nytt i nabolaget» feed with ⋯ menu, «Støtte til lag» and «Denne uka» sheets) | Youth: no season shortcut, no bell; youth corner kept |
| `ForMeg.dc.html` | `/oppdrag-for-meg` | `src/screens/ForMegScreen.tsx` | ✅ done | Matching uses the profile's categories (`categorySlugs`) – **API gap:** the Supabase profile has no skills column, so live users get distance/newest ranking only. "N nye forslag i dag" = posted in the last 24 h (hidden when 0). Hidden suggestions are stored on the device. |
| `Forhandsvisning.dc.html` | `/legg-ut/forhandsvisning` | `src/screens/LeggUt/PreviewScreen.tsx` | ✅ done | "Publiser" always saves to the backend |
| `Fullforing.dc.html` | `/fullfor/[id]` | `src/screens/CompletionScreen.tsx` | ✅ done | Two-party state from real confirmations (none / other / mine / both). Stats from the job workspace (timer, checklist, photos). "Gi vurdering" hidden once I've reviewed. |
| `Innboks.dc.html` | `/(tabs)/innboks` | `src/screens/InnboksScreen.tsx` | ✅ done | Tab. Live client-side search on name/oppdrag/message. "Merk alle som lest" uses the existing `mark_conversation_read` RPC per conversation, held for Angre. Unread bubble shows a dot (no per-conversation count in the API). |
| `Innstillinger.dc.html` | `/innstillinger` | `src/screens/SettingsScreen.tsx` | ✅ done | Profile card, Konto (phone + e-mail from `profile_settings`), Sted → location sheet, push/e-post channel switches, feriemodus with hidden count, text-size preview, Personvern/Vilkår/Bedrift, logout dialog, Slett konto. The design's Utvikler panel (feature-flag switches) was removed for release on request (2026-10-09); flags are fixed per build in `src/config/featureFlags.ts`. |
| `Jobbdag.dc.html` | `/jobbdag/[id]` | `src/screens/JobbdagScreen.tsx` | ✅ done | Timer on the workspace (start / pause / stop are saved, with first start and total pause). Tasks show who does them, materials who sorts them out, photos have captions and an Underveis phase (0040). Before/after slider pairs Før[i] with Etter[i]. Kept the existing job-day tools (på vei/framme, ring/SMS, trygg tur, no-show) in a "Trygghet og kontakt" section below the tabs. |
| `Komponenter.dc.html` | – (reference) | `src/components/ui/*` | n/a | Visual reference for COMPONENTS.md |
| `Lagrede.dc.html` | `/lagrede` | `src/screens/SavedScreen.tsx` | ✅ done | Oppføringer (unsave collapses + Angre) / Søk (filter chips, "nye treff" since saved, Kjør søk, delete + Angre). Alert bell per search with real notifications (0042). Extra "Hjelpere" segment only when you follow someone. |
| `LeggUt.dc.html` | `/legg-ut` | `src/screens/LeggUt/LeggUtWizard.tsx` | ✅ done | Opens directly (rule 2); draft saved locally ("Lagre utkast"). **API gap:** "Hvem kan gi tilbud", "Maks avstand" and the private estimate have no columns for oppdrag – shown in the summary, not saved |
| `LoggInn.dc.html` | `/logg-inn` | `src/screens/Onboarding/LoginScreen.tsx` | ✅ done | Real Vipps OIDC (`src/auth/vipps.ts` → `vipps-login` edge function → `/vipps`). Vipps only – the temporary test login was removed 2026-10-09 |
| `Main.dc.html` | `/velkommen` | `src/screens/Onboarding/WelcomeScreen.tsx` | ✅ done | Anon users are redirected here from `(tabs)/_layout.tsx` |
| `Meny.dc.html` | – (sheet) | `src/components/MenySheet.tsx` | ✅ done | Opened from `BottomNav`. "Tilgjengelig for småjobber" saves `profiles.available_for_jobs` (0036). "Legg ut" tile says "Nytt oppdrag" (rule 1). Bedrift row behind feature flag. No Admin row – the Adminpanel is on the website (2026-10-11) |
| `MineAvtaler.dc.html` | `/avtaler` | `src/screens/MineAvtalerScreen.tsx` | ✅ done | Role (Du hjelper / Du får hjelp), cancelled and my rating added to the agenda item. Agreements whose time has no date go under "Uten dato". Cancelled ones show under Fullført as "Avlyst". |
| `MineOppforinger.dc.html` | `/mine` | `src/screens/MyListingsScreen.tsx` | ✅ done | Oppdrag only (no Alle/Oppdrag/Tjenester tabs, no "Tilbyr hjelp"). New `setListingStatus` API: Pause = PAUSED, Arkiver = ARCHIVED, Aktiver = PUBLISHED/RECEIVING_OFFERS, Slett = soft delete (REMOVED – chats and offers stay). Public lists hide PAUSED/ARCHIVED. |
| `MottatteTilbud.dc.html` | `/tilbud` | `src/screens/MottatteTilbudScreen.tsx` | ✅ done | "Ny" = SENT; Besvart = every other status. Row date is always "Sendt …" (the API has no accepted/declined timestamp). Offers on removed or non-oppdrag listings are hidden. |
| `Nabolag.dc.html` | `/nabolag` | `src/screens/NeighbourhoodScreen.tsx` + `src/components/community/NabolagList.tsx` | ✅ done (2027 ✅: «Velg nabolag» with three slots, «Bor du på …?», Mine nabolag with «N nye», search + Flest medlemmer / A–Å, Bli med / Forlat per row; the page: kommune, name, member stack → Medlemmer, Skriv oppslag + «Medlem ▾» sheet (Inviter naboer, Forlat nabolaget) or Bli med, tabs Oppslag / Om / Medlemmer) | Membership through `0027_neighbourhood_groups.sql`; Mine nabolag lists every nabolag I am in, also in another kommune |
| `FellesskapSok.dc.html` (2027) | `/fellesskap-sok` | `src/screens/felles/FellesSearchScreen.tsx` | ✅ done (2027) | Scope chips (Alt / Oppslag / Arrangementer / Lag / Bedrifter / Prosjekter), Nylige søk kept on the phone (Tøm, ×), Populært, «N treff på «q»», groups of 3 with «Vis alle N», no hits with words to try and «Spør naboene» |
| `Oppdrag.dc.html` | `/(tabs)/index` (home) | `src/screens/OppdragScreen.tsx` | ✅ done | Default route. Kommune list in the sheet has no "184 aktive" counts (no API data). "Hele Innlandet" = all kommuner (`expandKommuner` reach 2). "N nye" = open oppdrag in reach from the last 48 h |
| `OppdragUng.dc.html` | `/ung` | `src/screens/youth/YouthAppScreen.tsx` | ✅ done | Real oppdrag, real tilbud (send / withdraw) and real chats; limits enforced by the database (0038). Youth users are redirected here from the tabs |
| `Oppdragsdetaljer.dc.html` | `/oppdrag/[id]` | `src/screens/TaskDetailScreen.tsx` + `src/components/GiTilbudSheet.tsx` | ✅ done (2027 ✅: photo grid, fact tiles, state cards, «…» menu, Trekk tilbud dialog, Ledig igjen, Gi tilbud one-step) | Oppdrag only (ServiceOfferDetailScreen, `/tilbud/ny`, `/tilbud/be-om` removed). **API gaps:** no public offer count on a listing ("N naboer har gitt tilbud" + avatar stack hidden) and no response-time stat ("Svarer vanligvis innen …" hidden); no image captions. Map is a stylised approximate area, never a pin. |
| `TjenesteDetaljer.dc.html` (2027) | `/oppdrag/[id]` (SERVICE_OFFER) | `src/screens/OfferDetailScreen.tsx` + `src/components/ListingQuestions.tsx` | ✅ done (2027) | Photo grid «Bilder fra tidligere jobber», helper card with three stats, Når/Område/Utstyr/Erfaring tiles, Om hjelpen + checklist, Pris row + payment note, top two reviews («Se alle» → Profil's Vurderinger), area block, «Spørsmål fra naboer» row → sheet (gate, write, answer), «Spør om hjelp» → Ny samtale. Owner: views note + Rediger; youth: «Kun for voksne». |
| `Oppsett.dc.html` | `/oppsett` | `src/screens/Onboarding/SetupScreen.tsx` | ✅ done | Signed-in users without `onboardedAt` are redirected here. "Fullt navn · Fra Vipps" field + name chips need Vipps data. Area chips: Lillehammer only (`KOMMUNE_AREAS`) |
| `Oppslagstavle.dc.html` | `/oppslagstavle` | `src/screens/NoticeboardScreen.tsx` | ✅ done (2027 ✅: «Oppslagstavla» header, ⋯ «Mer i nabolaget» sheet (scope, Vis på kart → /kart?mode=notice, Utlån, Ukas bilde), search with «N treff», kind chips, `.post` cards with like/svar/del + ⋯ menu (Rediger, Marker som avsluttet, Fjern, Lagre, Rapporter), «Vis N til») | Compose sheet, comments, photos, events, polls, queue and «Lån ut» oppslag kept |
| `Partnere.dc.html` (2027) | `/partnere` | `src/screens/PartnersScreen.tsx` + `src/components/community/PartnerCards.tsx`, `PartnerTile.tsx` | ✅ done (2027) | Intro, «Gitt videre» card, bransje chips, Hovedpartnere (max from settings), Lokale helter grid, Lokale støttespillere list, partner sheet with Takk, rules sheet, «Driver du en bedrift?» box (not youth). Partners never get a place in search |
| `Utlan.dc.html` (2027) | `/utlan` | `src/screens/LendScreen.tsx` + `src/components/lend/*` | ✅ done (2027) | Ting / Mine ting / Forespørsler tabs, search, category chips, two-column cards with Ledig/Utlånt nå, «Vis alle N», Mine ting list with Toggle and ⋯ sheet, youth: one thing at a time, payment note |
| `Personvern.dc.html` | `/personvern` | `src/screens/PersonvernScreen.tsx` | ✅ done | Consent log from `consent_records`; tips toggle inserts a new row; export gathers data (progress) and opens the share sheet; retention accordion; Vilkår / Slett konto links. |
| `Profil.dc.html` | `/profil`, `/profil/[id]` | `src/screens/ProfileScreen.tsx` + `src/components/profile/ProfileReviews.tsx` | ✅ done (2027 ✅: centred head, «Bekreftet med Vipps ›» sheet, three stats, Send melding + Følg, blocked note, Om + skill chips → skill sheet with Anbefal, «X tilbyr», Portefølje rail, top reviews → Vurderinger sheet, Pålitelighet / Merker og takk sheets, Låner ut → Utlån, «…» menu with Del / Rapporter / Blokker) | Own profile keeps Rediger profil, «Slik ser andre deg», completeness, Feriemodus, private details and the poster. `?fane=vurderinger` opens the Vurderinger sheet. |
| `Partner.dc.html` (2027) | `/partner/[id]` | `src/screens/PartnerScreen.tsx` + `src/components/community/PartnerExtras.tsx` | ✅ done (2027) | Logo tile, «Hovedpartner i …», Besøk nettsiden + Følg, dark «Til naboene» card, Om oss, Priser + payment note, Arrangementer with date badges, Kontakt sheet, Spør fagfolk sheet, «Støtter nabolaget» + Takk. Only hovedpartnere have a page. |
| `Publisert.dc.html` | `/legg-ut/publisert` | `src/screens/LeggUt/PublishedScreen.tsx` | ✅ done | Share sheet: copy link, SMS, e-post, system share |
| `Rapporter.dc.html` | `/rapporter` | `src/screens/RapporterScreen.tsx` | ✅ done | `?profil=` / `?listing=` / `?melding=` set the context card and type chips; without them it is a general report (details required). Block toggle (auto-on for svindel/trakassering) blocks after sending. Old SafetyScreen removed. |
| `RedigerProfil.dc.html` | `/profil/rediger` | `src/screens/EditProfileScreen.tsx` | ✅ done | Name from Vipps (locked) + editable visningsnavn; kommune sheet + area chips save `municipality`/`place`; photo/portfolio upload right away but are only applied on "Lagre endringer". |
| `Sammenlign.dc.html` | `/tilbud/sammenlign/[listingId]` | `src/screens/SammenlignTilbudScreen.tsx` | ✅ done | Open + accepted offers only. **API gaps:** no per-offer duration and no reply-time stat → "Varighet" and "Svartid" cells left out. "Dato" sort parses the free-text time ("Lør 10. okt"); unparseable times go last. |
| `Samtykke.dc.html` | `/samtykker` | `src/screens/Onboarding/ConsentScreen.tsx` | ✅ done | Vipps identity card + "Bekreftet via Vipps" hidden until Vipps login. Optional tips consent needs migration `0024_consent_tips.sql` pushed |
| `SeAlle.dc.html` | `/oppdrag-liste` (`?category=`) | `src/screens/SeeAllScreen.tsx` | ✅ done | Oppdrag only; `/tilbydere` + ListingListScreen removed (rule 1). Price sort uses the listing budget; "Ønsker tilbud" sorts last. |
| `Sikkerhet.dc.html` | `/sikkerhet` | `src/screens/SikkerhetScreen.tsx` | ✅ done | New screen (SafetyScreen stays for `/rapporter` until Rapporter). Trygg tur = shared `TryggTurCard` (also on Jobbdag) – SMS via the phone's SMS app. Blocked list inline with confirm. `/blokkerte` still exists for Innstillinger. |
| `SlettKonto.dc.html` | `/slett-konto` | `src/screens/DeleteAccountScreen.tsx` | ✅ done | 3 steps (what is deleted with real listings/reviews → active agreements, skipped when none → type SLETT) → goodbye. `delete_my_account` RPC (0031) anonymises + cleans up, edge function `delete-account` soft-deletes the login (deployed). |
| `Sok.dc.html` | `/sok` | `src/screens/SearchScreen.tsx` | ✅ done | Oppdrag only (offer type filter removed). Multi-category, verified, distance and sort filter client-side on the scoped result |
| `StartSamtale.dc.html` | `/chat/start?listing=` | `src/screens/StartChatScreen.tsx` | ✅ done (2027 ✅: post card, «Si hei til …», safety note + payment note, «Forslag» chips, sending/sent/failed status, «Samtalen er i gang») | Conversation is created on the first message (opening the screen saves nothing); an existing conversation for the oppdrag redirects to `/chat/[id]`. The prototype's scripted typing/reply is not faked. Hidden for lack of data: "Svarer vanligvis innen …". |
| `TilbudDetaljer.dc.html` | `/tilbud/[id]` | `src/screens/TilbudDetaljScreen.tsx` + `src/components/TilbudSheets.tsx` | ✅ done | Recipient and sender views come from the real roles (no demo toggle). DECLINED is final in the state machine, so a decline is held for the toast's Angre window before it is sent; chosen reasons go to the chat. "Be om endring" topics go in the revision message. No "seen" timestamp or offer expiry in the API → those timeline rows are left out. |
| `Tilstander.dc.html` | – (reference) | `src/components/ui/ScreenState.tsx`, `FallbackScreen.tsx`, `OfflineBanner.tsx` | ✅ done | `ScreenState` maps every status to the designed states (`States.tsx`); offline banner with "Tilkoblet igjen", last-updated time and Prøv igjen |
| `TryggeKontakter.dc.html` | `/trygge-kontakter` | `src/screens/TrustedContactsScreen.tsx` | ✅ done | Hero, list with relation, add sheet (+47, 8-digit validation, relation chips), remove confirm. Stored on the phone (max 5). |
| `Ungdomskonto.dc.html` | `/ungdomskonto` | `src/screens/Onboarding/YouthAccountScreen.tsx` | ✅ done | Reached from the Vipps sheet ("Under 18 år?") |
| `Varsler.dc.html` | `/varsler` | `src/screens/NotificationsScreen.tsx` | ✅ done | Category per notification kind (Tilbud/Melding/Avtale/Annet). Rows deep-link via the notification `route`. |
| `Varslinger.dc.html` | `/varslinger` | `src/screens/NotificationPrefsScreen.tsx` | ✅ done | Master pause, push/e-post matrix per type, quiet hours with timeline + time picker – all saved to `profile_settings.notification_prefs` (0030). "Send et testvarsel" shows a real local notification (expo-notifications). |
| `Verifisering.dc.html` | `/verifisering` | `src/screens/VerifiseringssenterScreen.tsx` | ✅ done | Vipps-ID always counts (rule 3); phone/e-mail/bedrift from `verifications` incl. `verified_at` dates. BankID row removed. "Bygg tillit" is computed from the real profile + trygge kontakter (tap opens the place to fix it). |
| `Vilkar.dc.html` | `/vilkar` | `src/screens/VilkarScreen.tsx` | ✅ done | Text + values in `src/content/terms.ts`; reading progress, current section, TOC jump, Til toppen, share (download icon), accepted date from the consent log. Jurist markers only in dev builds. |
| `Vurdering.dc.html` | `/vurder/[id]` | `src/screens/ReviewScreen.tsx` | ✅ done | Question adapts to role ("få hjelp av" / "hjelpe"). "Anbefale? Ja" is saved as the "Anbefales" tag (no recommend field). Send disabled if already reviewed. |

Existing routes with **no** design file:

| Route | Component | What to do |
|---|---|---|
| ~~`/tilbydere`~~ | removed | Service offers – removed (rule 1) |
| `/oppdrag/[id]` for offers | `src/screens/ServiceOfferDetailScreen.tsx` | Service offers – remove (rule 1) |
| ~~`/tilbud/ny`~~ | removed | Replaced by the Gi tilbud sheet in Oppdragsdetaljer |
| ~~`/tilbud/be-om`~~ | removed | Service-offer flow (rule 1) |
| `/blokkerte` | `src/screens/BlockedListScreen.tsx` | Folded into Sikkerhet in the design |

---

For each screen: the design file is the truth for layout, copy and behaviour. The prototype's
`renderVals()` / `state` in each file shows exactly which interactions exist. Mock data and
`setTimeout` "fake network" in the prototypes become real API calls.

Done screens are marked ✅ (in both tables). Tick a screen off only when: layout matches the design side by side, every interaction listed
works, loading / empty / error states exist, and all copy is identical (norsk bokmål).

Legend: → = navigates to. [S] = bottom sheet. [D] = dialog. [T] = toast.

---

## 0 · Global (build first)

- [x] `theme.ts` in place, fonts loaded (Bricolage Grotesque + Figtree), splash waits for fonts
- [x] All components in COMPONENTS.md (reference: `Komponenter.dc.html`)
- [x] Tab bar: Oppdrag · Fellesskap · (Legg ut FAB) · Innboks (badge) · Meny. Hidden on detail, chat, wizards
- [x] Main header: logo left, bell (dot) → Varsler, avatar → Profil on every main screen
- [x] No gradients anywhere. No payment UI anywhere. Payment note near every price (audited 2026-10-05)
- [x] Never show exact address or exact map pin in public views (audited 2026-10-05: no map component, areas only)
- [x] Account role from backend: `adult` | `youth` (under 18). Youth rules enforced server-side (`0038_vipps_youth.sql`, see §1b)

## 1 · Onboarding

| Design file | Screen | Must work |
|---|---|---|
| `Main.dc.html` | ✅ Velkommen | Centred logo at top (no "Logg inn" button). 3 slides auto-advance every 4.2 s, dots tappable, text animates in per slide. "Kom i gang" → LoggInn |
| `LoggInn.dc.html` | ✅ Logg inn (mock Vipps) | **Vipps only** – no phone, e-mail or BankID. "Fortsett med Vipps" → sheet: Åpner Vipps (spinner) → Bekreft i Vipps-appen (pulse) → Identitet bekreftet (drawn check, name / fødselsår / telefon) → Samtykke. Under 18 → Ungdomskonto. Note: "Vipps brukes kun til innlogging – aldri til betaling." |
| `Samtykke.dc.html` | ✅ Samtykker | Verified identity card. Required checkboxes (vilkår, personvern, alder bekreftet) + optional tips. "Godta alle". Continue disabled until required done. Expandable explanations. Consents stored with timestamp |
| `Oppsett.dc.html` | ✅ Oppsett | 3-step wizard with progress: navn (prefilled from Vipps, photo optional) → formål (3 option cards) → kommune (GPS detect with radar animation, or searchable list, optional område). Celebration with confetti → Oppdrag |

## 1b · Ungdomskonto (under 18)

| Design file | Screen | Must work |
|---|---|---|
| `Ungdomskonto.dc.html` | ✅ Opprett ungdomskonto | Shown when Vipps age < 18. "Dette kan du" / "Låst til du fyller 18" lists, info that posters see it's a youth account, 3 required checkboxes → OppdragUng |
| `OppdragUng.dc.html` | ✅ Youth app shell (offers mocked) | 4 tabs only: Oppdrag · Mine tilbud (badge = pending) · Innboks · Profil. **No Legg ut button.** Task card → [S] detail → Gi tilbud form (amount, day, message, validation) → sending → success. Card shows "Tilbud sendt" afterwards. Mine tilbud: statuses (Sendt / Venter / Godtatt / Trukket), withdraw pending. Innboks: only conversations created by an offer. Profil: locked rows → [S] "… er ikke tilgjengelig" |

Youth permission rules (backend must enforce, UI only reflects):
- ALLOWED: browse oppdrag, give tilbud, withdraw own tilbud, chat inside a conversation created by their tilbud, receive reviews, view profile, safety/report/block, privacy, log out
- BLOCKED: create/edit oppdrag, start a conversation without a tilbud, Fellesskap/Nabolag/Oppslagstavle, giving reviews, saved searches, business account, admin
- Posters see a "Ungdomskonto · 16 år" marker on offers from youth accounts
- Account becomes `adult` automatically at 18th birthday
- Open legal questions (minimum age, guardian consent) – marked `[minstealder]` in design

## 2 · Oppdrag (home)

| Design file | Screen | Must work |
|---|---|---|
| `Oppdrag.dc.html` | ✅ Oppdrag (home, default route) | "Hei, Mari" + h1. Location row → [S] GPS "Bruk posisjonen min" (spinner → found), kommune radio list, reach segmented (Min kommune / Nabokommuner / Innlandet) with animated rings → "Vis oppdrag" [T]. Search bar → Sok. Category chips filter the list. "Folk som trenger hjelp" 6 cards, save heart [T] + Angre, empty state "Ingen oppdrag i {kommune} akkurat nå. Prøv å utvide rekkevidden." "Se alle oppdrag" → SeAlle. "Oppdrag for meg" card → ForMeg. Payment note footer. **No "Folk som tilbyr hjelp" section.** |
| `Meny.dc.html` | ✅ Meny sheet | Opens from tab bar over dimmed home. User header → Profil. Utforsk tiles, sections Mitt / Tillit og trygghet / Innstillinger (rows with badges), Logg ut [D] |
| `Sok.dc.html` | ✅ Søk | Live search, clear. Filtre [S]: categories (multi), kun verifiserte, distance slider, sort. Active filter chips removable. Recent + popular searches when empty. "Lagre søk" [T]. Empty state |
| `SeAlle.dc.html` | ✅ Se alle | Sort menu (Nærmest / Nyeste / Pris), category chips, count, skeleton on reload |
| `ForMeg.dc.html` | ✅ Forslag til deg (2027) | «Basert på …», card stack (swipe or Hopp over / Lagre with stamps), «Se og gi tilbud» → Oppdragsdetaljer, Angre, «1 av N», list view with X + Skjult/Angre, «Lagret · Se lagrede» toast, done/empty with Start på nytt / Utvid rekkevidde / Se lagrede, «Endre forslagene» sheet (Én og én/Liste, skills with «Velg minst én», reach, Rediger profilen, «Vis N forslag»), payment note |
| `Varsler.dc.html` | ✅ Varsler (2027) | Nye (today) / Tidligere with «Vis eldre», unread dot + ink text, every row deep-links, «Merk alle som lest» + Angre, «…» sheet Merk som lest/ulest + «Endre varsler som dette», «Vis» sheet (Alle/Uleste/Tilbud/Meldinger/Avtaler/Annet) + Varslingsinnstillinger, filter chip under the header, skeleton, error, empty, payment note |
| `EnkelVisning.dc.html` | ✅ Enkel visning (2027) | Hjem for adults with Innstillinger › Enkel visning on: «Hei, …», six tiles (Be om hjelp → category sheet → Legg ut with the category; Meldinger and Varsler with red counts; Mine avtaler with the next avtale's time; Hjelp; Vanlig visning turns it off), avatar → Profil |

## 3 · Oppdrag detail & contact

| Design file | Screen | Must work |
|---|---|---|
| `Oppdragsdetaljer.dc.html` | ✅ Oppdragsdetaljer | Gallery (prev/next, counter, dots), save, share. "Åpent oppdrag" pill, budget, info grid, **approximate area** map (circle, no pin), description, practical info, owner card → Profil, report link. Sticky: payment note + "Send melding" → StartSamtale + "Gi tilbud". Gi tilbud [S]: amount (quick chips), message + templates + counter, day & time chips, forbehold → validation → preview → send → success → Chat. Footer becomes "Tilbud sendt" |
| `StartSamtale.dc.html` | ✅ Ny samtale | Pinned task card (Kari, Klippe plen). Opener chips fill composer. Send → ticks → typing → reply → "Fortsett i samtalen" → Chat |

## 4 · Tilbud og avtaler (poster side)

| Design file | Screen | Must work |
|---|---|---|
| `MottatteTilbud.dc.html` | ✅ Mottatte tilbud (2027) | One oppdrag at a time with Bytt oppdrag, pick up to 3 → «Sammenlign N», sort sheet with Alle / Nye / Besvart, Avsluttede toggle, «…» menu (Bytt oppdrag, Rediger, Få flere tilbud, Slik fungerer tilbud), rows → TilbudDetaljer |
| `TilbudDetaljer.dc.html` | ✅ Tilbudsdetaljer | Godta → [S] agreement summary + required checkbox → «Avtalen er inngått» → Avtale / Chat (2027: no confetti; Be om endring, Historikk, Rapporter in «…»). Avslå → [S] reasons → status + [T] Angre. Be om endring → [S]. "Vis som avsender" demo → Trekk tilbudet. *(Add youth-account marker when offer is from a youth.)* |
| `Sammenlign.dc.html` | ✅ Sammenlign (2027) | 3 heads with radio, table Pris / Tidspunkt / Vurdering / Fullførte jobber / Møter opp with «Best» ticks, Flere detaljer sheet, sort sheet, «Godta X» → Godta sheet → Avtalen er inngått |
| `Avtale.dc.html` | ✅ Avtale (2027) | Calm confirmation (klar / gjort / avlyst), one summary card (tid, sted, motpart, fast avtale, pris), quick actions Kalender / Trygg kontakt / Mer (finished: Be igjen / Bilder / Mer), Jobbdagen row, «Mer» sheet (nytt tidspunkt, fast avtale, PDF, hjelp, Avlys [D]), Del med trygg kontakt [S] via SMS, Åpne chat / Gi vurdering / Se andre tilbud |
| `MineAvtaler.dc.html` | ✅ Mine avtaler (2027) | Kommende / Pågår / Fullført, date tiles, calendar sheet (2 weeks, day filter, «Legg i kalenderen»), empty state per tab, Avtalt sum + Året ditt rows under Fullført |

## 5 · Innboks, chat, job day

| Design file | Screen | Must work |
|---|---|---|
| `Chat.dc.html` | ✅ Chat (2027) | White header: name button → menu, «Aktiv nå» / «skriver …» / «Blokkert», muted icon. Oppdrag card («Nytt tilbud · …» → Se tilbud scrolls to it, «Avtalt · …» → Se avtale). Pinned bar, address, notes (ny kontakt, ungdom, borte, spør igjen). Bubbles, reactions, voice, photos, files, offer card with payment note (Godta [D] / Avslå + Angre), time card, typing, scam warning. Composer: + (Del: 11 tiles, Sted/adresse locked until a tilbud is godtatt, Send tilbud only for the helper), camera in the field, mic / send, hurtigsvar, reply bar, share hint, Send senere bar, blocked bar with Opphev. Menu: Se profil, Søk i samtalen, Bilder og filer, Sjekkliste (avtale), PDF, Demp varsler, Rapporter, Blokker. Skeleton, error + retry |
| `Jobbdag.dc.html` | ✅ Jobbdag (2027) | Ink status card Avtalt → På vei → Framme → Ferdig with «Jeg kommer / Jeg er på vei / Jeg er framme» for the helper, «Ikke bekreftet ennå» note for the owner, motpart card + quick replies, folded Sjekkliste (who-button beside each task, Fra oppdraget, add), Trygg tur [S] (112, Kom ikke hjelperen?), Verktøy [S] Tid / Materialer / Bilder. «Marker som ferdig» → Fullforing |
| `Fullforing.dc.html` | ✅ Fullføring (2027) | Two-party confirm (Venter på X), drawn check, takkekort sheet, Legg i porteføljen, read-only Avtalt sum sheet, → Vurdering; "Noe er ikke i orden?" [S] → Uteblitt form |
| `Vurdering.dc.html` | ✅ Vurdering (2027) | 5 stars with labels, tags multi-select (Anbefales = recommend), comment counter, photos, Send inactive until stars, youth note + «Til godkjenning», success + «Slik vises den», next review, share |
| `Uteblitt.dc.html` | ✅ Uteblitt (2027) | Owner form: Hva skjedde? (required), «Dette skjer nå», haste toggle (oppdrag only), «Avlys avtalen» → case view with «Kan hjelpe i dag» (Godta), case row, their explanation. Helper: status + rules sheet, counts-in note, explanation with counter (min 10), «Mener du det er feil?» |
| `AvtaltSum.dc.html` | ✅ Avtalt sum (2027) | Dark total, payment note, per oppdragsgiver rows that open to the jobs, bar towards 6 000 kr (amber over), «Om tallene» sheet + Skatteetaten link, empty / loading / error |
| `AretDitt.dc.html` | ✅ Året ditt (2027) | Story: full-screen number pages (6 s each, progress bars, pause, tap left/right), share card + «Del kortet» + «Se igjen», reduced motion = no auto-advance; loading / empty / error with retry |
| `Meldinger.dc.html` | ✅ Meldinger (2027) | «Meldinger» header with pen (Ny samtale sheet) and «…» (Mapper, Velg samtaler, Merk alle som lest + Angre, Innstillinger with Borte-modus), search with hits and the matched word, faces row, chips Alle / Uleste N / Oppdrag / Tilbyr hjelp / Grupper + folder chip, MinNabo pinned, rows with photo + face, ticks, typing, draft, status tag («Nytt tilbud · 600 kr», «Avtalt · …», «Ber om forskudd»), swipe actions, hold → menu (Svar, Merk som lest/ulest, Fest, Demp ›, Minn meg på ›, Sammenlign tilbud, Arkiver, Rapporter, Blokker, Slett samtalen + Angre), quick reply sheet, group chats from arrangements, Arkivert, skeleton, error + retry, empties per filter |
| `MinNabo.dc.html` | ✅ MinNabo (2027) | Header with logo, «Offisiell konto», Hjelpesenter; «Trygt på MinNabo» card → Sikkerhet; intro; day pills; news / polls (vote, change, % after voting, Avsluttet) / link buttons and cards (youth-locked places hidden); topic chips send the question and show the standard answer; composer; skeleton, error + retry, empty |
| `ArrangementChat.dc.html` | ✅ ArrangementChat (2027) | Header with two faces, title, «Kari, Jonas og N til» → «Om gruppen»; arrangement card (date tile, «Du kommer · kl. 11:00», Se); names on the first bubble with «arrangør»; «Chatten stenger …»; composer; locked states (ungdom, stengt, ikke svart with Kommer / Kanskje); «Om gruppen» sheet: Kommer / Kanskje / Kan ikke, Se arrangementet, Demp varsler, deltakere + Se alle, Rapporter; skeleton, error + retry |

## 6 · Legg ut (opened by the FAB — straight into the wizard, no type choice)

| Design file | Screen | Must work |
|---|---|---|
| `LeggUt.dc.html` (2027) | ✅ Veiviser, 6 steps | Kategori (hero + tiles + «Alle kategorier», drafts) → Beskriv (title, suggestions, description, add-chips, photos, Detaljer) → Når (quick days, 14-day strip, tid på dagen, «Det haster», Varighet og dato) → Hvor (map zone, area chips, Finn område, Praktisk på stedet) → Pris (Budsjett / Ønsker tilbud / Timepris, slider, usual range) → Se over (card, checklist «Endre», faste hjelpere først, Publiser). Live preview, cheer line, Lagre [T], inactive «Neste» says what is missing, shake, close sheet |
| `Forhandsvisning.dc.html` | ✅ Forhåndsvisning | Kortet / Detaljsiden toggle, readiness checklist, Rediger, Publiser (spinner) → Publisert (route kept; the 2027 wizard publishes from «Se over») |
| `LeggUtTilbyr.dc.html` (2027) | ✅ Tilbyr hjelp, 5 steps | Hva → Om hjelpen (title, suggestions, about, add-chips, photos, Erfaring og utstyr) → Pris (Fra-pris / Fast pris / Timepris / Etter avtale, slider) → Når og hvor (weekdays, Hverdager/Helg/Alle dager, reach circle, Reiser inntil, area, Tidspunkt) → Se over → Publisert; edit → «Til tilbudet» |
| `Publisert.dc.html` (2027) | ✅ Publisert | Drawn check + confetti, «Oppdraget/Tilbudet er ute!», the post as a row («Ute nå» / «Haster»), «Hva skjer nå?», Del [S] (Kopier lenke [T], Melding, E-post, Mer, «Spør naboene i gata»), Se alle under Mine oppføringer, Til Hjem, Se oppføringen |

## 7 · Profil

| Design file | Screen | Must work |
|---|---|---|
| `Profil.dc.html` | ✅ Min profil | Own / public view toggle, feriemodus toggle + banner, tabs Om / Vurderinger / Portefølje, verification sheets, reliability bars, endorsements |
| `RedigerProfil.dc.html` | ✅ Rediger profil (2027) | Photo [S] (Ta bilde / Velg fra album / Fjern), «Profilen er N % ferdig», Navn locked «Bekreftet med Vipps», Visningsnavn choices, Om meg with counter + phone-number check, Område sheet (kommune, area, waiting list), skills chips, Mer om deg [S] (språk, bil, dager, tider), Hjemmenotater [S] (Privat), Portefølje [S]; bar «Ulagrede endringer · Forkast» / «Alt er lagret» + Lagre (only when dirty) → [T] |
| `MineOppforinger.dc.html` | ✅ Mine oppføringer (2027) | Aktive / Utkast / Avsluttet, both types (youth: only Tilbyr hjelp), «Vis» type sheet, status tags + «N nye» pill, row «…» [S] (Se avtalen / tilbudene / oppføringen, Rediger or Fortsett utkastet, Pause / Aktiver, Legg ut igjen, Avslutt, Slett [D] / Forkast utkastet [D]) + Angre, empty state per tab, payment note |
| `Lagrede.dc.html` | ✅ Lagrede (2027) | Oppføringer / Søk / Hjelpere. «N lagret» + type sheet, heart unsave + Angre, Tatt / Ikke tilgjengelig tags; searches with filters + new hits, «…» [S] with Varsel switch, Slett søket + Angre, Kjør søket; followed helpers with Følger → unfollow + Angre; empty, loading, error |
| `Meg.dc.html` | ✅ Meg (2027) | Profile card → Profil, Fullfør profilen bar, Tilgjengelig switch (with an offer), 4 tiles (Året ditt in Dec/Jan), groups, Feriemodus, Enkel visning, Logg ut [D], version |
| `Husstand.dc.html` | ✅ Husstand (2027) | Not connected (members + Ledig plass, Lag invitasjonskode / Jeg har en kode [S]), code made (ink code card, Del koden, copy [T], Lag ny kode, Ta tilbake, Fikk du en kode i stedet?), together (Du og X, Hvem kommer når with Alle / Mine / X sine, X sine oppdrag, members, Gå ut [D]), ⓘ [S], youth locked, loading, error |

## 8 · Tillit og trygghet

| Design file | Screen | Must work |
|---|---|---|
| `Verifisering.dc.html` | ✅ Verifisering | "Fullt verifisert med Vipps", 3-step bar (Vipps-ID, Telefon, E-post – all from Vipps), expandable "Hva ble sjekket?", bedrift link, review rules, profile checklist |
| `Sikkerhet.dc.html` | ✅ Sikkerhet | Rapporter → Rapporter, blocked users (Opphev [D]), trygge kontakter → TryggeKontakter, Trygg tur start/stop with pulse, tips accordion |
| `Rapporter.dc.html` | ✅ Rapporter | 3 steps: what → reason → details (+ screenshot, block toggle) → success with status timeline |
| `TryggeKontakter.dc.html` | ✅ Trygge kontakter | List, remove [D], add [S] with phone validation and relation chips → [T] |
| `Personvern.dc.html` | ✅ Personvern | Tips toggle writes a new timestamped consent-log row, data export progress → done, retention accordion, Vilkår, Slett konto |

## 9 · Fellesskap

| Design file | Screen | Must work |
|---|---|---|
| `Fellesskap.dc.html` | ✅ Fellesskap (tab) | Hero, Nabolag + Oppslagstavle cards, partner note, max 2 main partners, quiet supporter carousel (no autoplay), donations with "Overført", Røde Kors "Kommer" (feature flag) |
| `Nabolag.dc.html` | ✅ Nabolag | Bli med / Forlat with count ±1 [T], tabs Oppdrag / Oppslag scoped to kommune |
| `Oppslagstavle.dc.html` | ✅ Oppslagstavle | Kind filter chips, post cards, compose [S] with validation → post animates in |

## 10 · Innstillinger, bedrift, admin

| Design file | Screen | Must work |
|---|---|---|
| `Innstillinger.dc.html` | ✅ Innstillinger | Account (Vipps), location, notification toggles, feriemodus, text size, dev mode + flags, Logg ut [D], Slett konto |
| `Varslinger.dc.html` | ✅ Varslinger | Master toggle, per-category Push / E-post, quiet hours |
| `Vilkar.dc.html` | ✅ Vilkår | TOC chips jump to sections, reading progress bar, "Kort fortalt" at the top, same 12 sections and text as minnaboapp.no/vilkar, "Til toppen" |
| `SlettKonto.dc.html` | ✅ Slett konto | What's deleted → active-agreement warning → type SLETT (disabled until exact) → goodbye |
| `Bedrift.dc.html` | ✅ Bedrift | Org.nr format + validation + lookup spinner, fields, categories, pending timeline |
| `Admin.dc.html` | – removed from the app (2026-10-11) | Done on the website's admin instead |

## 11 · System

| Design file | What |
|---|---|
| `Komponenter.dc.html` | Full component sheet – visual reference for COMPONENTS.md |
| `Tilstander.dc.html` | Loading (skeleton), Tom, Feil (retry), Frakoblet (banner + greyed cache + reconnect), Suksess, Ingen tilgang |
