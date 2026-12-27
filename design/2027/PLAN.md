# MinNabo 2027 – build plan

Branch `redesign-2027`. Source of truth: `design/2027/screens/<Name>.dc.html` + `mn27.css`.
Status: ☐ not started · ◐ in progress · ☑ done (tsc + lint + tests green, compared with screenshots).

## Phase 2 – Foundation

| # | Task | Notes | Status |
|---|---|---|---|
| F1 | Tokens: merge `code/theme-2027.ts` into `src/theme/theme.ts` | Keep the export shape (`colors`, `fonts`, `text`, `space`, `radius`, `sizes`, `shadow`, `motion`). Change values to 2027 (`ink2 #2E3448`, `mute #63687A`, `bg #F6F6F3`, `line #E9E9E6` …), add `fill`, `fill2`, `stagePaper`, `tones`, `blue*`, `tagNeed/tagWarn`, the 2027 type scale. The legacy `tokens.ts` follows automatically (it maps onto `theme.ts`). | ☑ |
| F2 | Fonts | Bricolage 500/600/700 + Figtree 400/500/600/700 in `app/_layout.tsx` (700/400/700 are loaded today; add the missing weights). | ☑ |
| F3 | Icon component from `icons/*.svg` | Script turns the 121 SVGs into `src/components/ui/icons27.tsx` (react-native-svg paths). `Icon` keeps its props (`name`, `size`, `color`, `filled`); 2027 names win, Lucide stays only as a fallback for names the 2027 set lacks. `check` stroke 2.6. | ☑ |
| F4 | UI components (DESIGN_SYSTEM §7) | Restyle existing ones in place: Button (ink/white/fill/vipps/danger/ghost, lg/sm, disabled-but-tappable), IconButton, Card, ListGroup + Row, ListingRow, Tile, Avatar + VerifiedBadge, StatusTag, Pill, Chip, Segmented, Tabs, SearchField, NavBar, LargeHeader, ActionBar, Sheet (floating, radius 32), Toast (+ Angre), Switch, Radio, Checkbox, TextField (+ error), PaymentNote, SectionHeader, EmptyState, skeletons. New: StoryPager, Stage, PartnerCard / HeroCard / SupporterRow, PhotoSlot. States / ScreenState / OfflineBanner → `Tilstander.dc.html`. | ☑ (StoryPager, Stage, partner cards built with their screens) |
| F5 | Navigation | Floating capsule TabBar: Hjem · Fellesskap · [+] · Meldinger · Meg. New route `app/(tabs)/meg.tsx`. «Innboks» label → «Meldinger» (route `/innboks` unchanged). + opens LeggUtChooser (LeggUtValg look). Youth bar: Oppdrag · Fellesskap · [+ Tilby hjelp] · Meldinger · Meg. All guards in `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/ung.tsx` kept (Samtykke gate, youth gate, StartupWait, ErrorState/retry). | ☑ |
| F6 | Motion | `FadeUp` / step slides / sheet / toast timings from `theme.motion` 2027; reduced motion turns off auto-advance and entrances. | ☑ |

## Phase 3 – Screens (canvas order)

| # | Screen (file) | Route | Component | Status |
|---|---|---|---|---|
| **Kom i gang** |||||
| 1 | Main | `/velkommen` | `Onboarding/WelcomeScreen` (3-page StoryPager) | ☑ |
| 2 | LoggInn | `/logg-inn` | `Onboarding/LoginScreen` (Stage + 3 live steps) | ☑ |
| 3 | Oppsett | `/samtykker` + `/oppsett` | `Onboarding/ConsentScreen` + `SetupScreen` → one 5-step flow | ☑ |
| 4 | Suspendert | `/suspendert` | `SuspendedScreen` | ☑ |
| **Hjem og utforsk** |||||
| 5 | Hjem | `/(tabs)/index` | `OppdragScreen` | ☑ |
| 6 | Sok | `/sok` | `SearchScreen` | ☑ |
| 7 | SeAlle | `/oppdrag-liste` | `SeeAllScreen` | ☑ |
| 8 | Kart | NEW `/kart` | NEW `MapScreen` (wraps `ListingsMap`) | ☑ |
| 9 | Varsler | `/varsler` | `NotificationsScreen` | ☑ |
| 10 | ForMeg | `/oppdrag-for-meg` | `ForMegScreen` | ☑ |
| 11 | EnkelVisning | `/(tabs)/index` when Enkel visning is on | `SeniorHomeScreen` (exists) | ☑ |
| **Oppføringer** |||||
| 12 | Oppdragsdetaljer | `/oppdrag/[id]` (TASK_REQUEST) | `TaskDetailScreen` + `GiTilbudSheet` | ☐ |
| 13 | TjenesteDetaljer | `/oppdrag/[id]` (SERVICE_OFFER) | `OfferDetailScreen` | ☐ |
| 14 | StartSamtale | `/chat/start` | `StartChatScreen` | ☐ |
| 15 | Profil | `/profil`, `/profil/[id]` | `ProfileScreen` | ☐ |
| 16 | Partner | `/partner/[id]` | `PartnerScreen` | ☐ |
| **Tilbud og avtale** |||||
| 17 | MottatteTilbud | `/tilbud` | `MottatteTilbudScreen` | ☑ |
| 18 | TilbudDetaljer | `/tilbud/[id]` | `TilbudDetaljScreen` + `TilbudSheets` | ☑ |
| 19 | Sammenlign | `/tilbud/sammenlign/[listingId]` | `SammenlignTilbudScreen` | ☑ |
| 20 | Avtale | `/avtale/[id]` | `AvtaleSammendragScreen` | ☑ |
| 21 | Jobbdag | `/jobbdag/[id]` | `JobbdagScreen` | ☑ |
| **Etter jobben** |||||
| 22 | Fullforing | `/fullfor/[id]` | `CompletionScreen` | ☐ |
| 23 | Vurdering | `/vurder/[id]` | `ReviewScreen` | ☐ |
| 24 | Uteblitt | `/uteblitt/[id]` | `UteblittScreen` | ☐ |
| 25 | MineAvtaler | `/avtaler` | `MineAvtalerScreen` | ☐ |
| 26 | AvtaltSum | `/avtalt-sum` | `AgreedSumScreen` | ☐ |
| 27 | AretDitt | `/aret-ditt` | `YearRecapScreen` | ☐ |
| **Meldinger** |||||
| 28 | Meldinger | `/(tabs)/innboks` | `InnboksScreen` | ☐ |
| 29 | Chat | `/chat/[id]` | `ChatScreen` + `components/chat/*` | ☐ |
| 30 | MinNabo | `/minnabo` | `MinNaboScreen` | ☐ |
| 31 | ArrangementChat | `/arrangement/[id]` | `EventChatScreen` | ☐ |
| **Legg ut** |||||
| 32 | LeggUtValg | + tab (sheet) | `LeggUtChooser` | ☑ |
| 33 | LeggUt | `/legg-ut` (+ `/legg-ut/forhandsvisning`) | `LeggUt/LeggUtWizard` + `PreviewScreen` + `MiniPreview` | ☑ |
| 34 | LeggUtTilbyr | `/legg-ut/tilbyr` | `LeggUt/OfferWizard` | ☑ |
| 35 | Publisert | `/legg-ut/publisert` | `LeggUt/PublishedScreen` | ☑ |
| **Meg** |||||
| 36 | Meg | NEW `/(tabs)/meg` | NEW `MegScreen` (replaces `MenySheet`) | ◐ built with F5; check against Meg.png |
| 37 | MineOppforinger | `/mine` | `MyListingsScreen` | ☐ |
| 38 | Lagrede | `/lagrede` | `SavedScreen` | ☐ |
| 39 | RedigerProfil | `/profil/rediger` | `EditProfileScreen` | ☐ |
| 40 | Husstand | `/husstand` | `HouseholdScreen` | ☐ |
| **Fellesskap** |||||
| 41 | Fellesskap | `/(tabs)/fellesskap` (+ `/fellesskap-ung`) | `FellesskapScreen` + `components/community/*` | ☐ |
| 42 | Partnere | NEW `/partnere` | NEW `PartnersScreen` | ☐ |
| 43 | Oppslagstavle | `/oppslagstavle` | `NoticeboardScreen` | ☐ |
| 44 | Utlan | `/utlan` | `LendScreen` | ☐ |
| 45 | FellesskapSok | `/fellesskap-sok` | `felles/FellesSearchScreen` | ☐ |
| 46 | Nabolag | `/nabolag` | `NeighbourhoodScreen` | ☐ |
| 47 | NabolagInfo | `/nabolag-info/[id]` | `felles/NabolagInfoScreen` | ☐ |
| 48 | Foreninger | `/foreninger` | `felles/OrganisationsScreen` | ☐ |
| 49 | Prosjekter | `/prosjekter` | `felles/ProjectsScreen` | ☐ |
| 50 | UkasBilde | `/ukas-bilde` | `felles/AreaPhotosScreen` | ☐ |
| 51 | Naboskap | `/naboskap` | `felles/BuddiesScreen` | ☐ |
| 52 | Sesongsjekk | `/sesongsjekk` | `felles/SeasonScreen` | ☐ |
| **Tillit og trygghet** |||||
| 53 | Verifisering | `/verifisering` | `VerifiseringssenterScreen` | ☐ |
| 54 | Sikkerhet | `/sikkerhet` | `SikkerhetScreen` | ☐ |
| 55 | Rapporter | `/rapporter` | `RapporterScreen` | ☐ |
| 56 | TryggeKontakter | `/trygge-kontakter` | `TrustedContactsScreen` | ☐ |
| 57 | Blokkerte | `/blokkerte` | `BlockedListScreen` | ☐ |
| 58 | Personvern | `/personvern` | `PersonvernScreen` | ☐ |
| **Innstillinger og hjelp** |||||
| 59 | Innstillinger | `/innstillinger` | `SettingsScreen` | ☐ |
| 60 | Varslinger | `/varslinger` | `NotificationPrefsScreen` | ☐ |
| 61 | Vilkar | `/vilkar` | `VilkarScreen` | ☐ |
| 62 | SlettKonto | `/slett-konto` | `DeleteAccountScreen` | ☐ |
| 63 | Hjelp | `/hjelp` | `HelpScreen` | ☐ |
| 64 | Bedrift | `/bedrift` (flag `businessRegistration`) | `BedriftRegistreringScreen` | ☐ |
| **Ungdom** |||||
| 65 | Ungdomskonto | `/ungdomskonto` | `Onboarding/YouthAccountScreen` | ☐ |
| 66 | UngHjem | `/ung` (home) | `youth/YouthAppScreen` | ☐ |
| 67 | UngMineTilbud | `/ung` (Mine tilbud) | `youth/YouthOffers` | ☐ |
| 68 | UngProfil | `/ung` (Meg) | `youth/YouthAppScreen` | ☐ |
| 69 | Foresatt | `/foresatt` | `GuardianScreen` | ☐ |
| **Reference boards** |||||
| 70 | Komponenter | – | `src/components/ui/*` (covered by F4) | ☐ |
| 71 | Tilstander | – | `ScreenState`, `States`, `FallbackScreen`, `OfflineBanner` (covered by F4) | ☐ |

## Phase 5 – Finish
☐ Re-prove parity (table below) in the new UI · ☐ CLAUDE.md, docs/SCREENS.md, docs/COMPONENTS.md → 2027 ·
☐ full jest + tsc + lint · ☐ `npx expo export` for ios, android, web · ☐ report.

---

## Parity

Every row of `docs/FUNCTIONS_KEEP.md`, checked against the code on 2026-12-26.
**Yes** = exists and works today · **Partly** = exists, 2027 asks for more · **No** = must be built.
«Work» says what the 2027 build has to add; empty = re-skin only.

### Onboarding and access
| Function | Today | Code | Work |
|---|---|---|---|
| Velkommen slides | Partly | `Onboarding/WelcomeScreen` (`SLIDE_MS = 4200`) | 3 pages, 6.5 s, pause, tap, drag; Vipps + «Under 18?» + legal line fixed |
| Vipps login + all states | Yes | `Onboarding/LoginScreen`; `auth/vipps.ts` `startVippsLogin`/`completeVippsLogin`/`waitForSession`; `app/vipps/callback.tsx` | Stage + 3 live steps, identity card |
| «Under 18? Se ungdomskonto» | Partly | `nb.login.under18` exists, never rendered | Render on Main and LoggInn |
| Consent rows in `consent_records` | Yes | `ConsentScreen` › `save` | Move into Oppsett step 1, same rows |
| Tips consent (0024) | Yes | `ConsentScreen`; `PersonvernScreen` › `useSetTipsConsent` | Move to Oppsett step 5 |
| Samtykke gate | Yes | `app/(tabs)/_layout.tsx` › `TabsLayout` | Keep; `/samtykker` shows Oppsett step 1 |
| Visningsnavn + photo | Yes | `SetupScreen`, `DisplayNamePicker`, `choosePhoto` | Ferdig screen sheets |
| Formål | No | `SetupScreen` writes `purpose: 'BOTH'` | Step 3 writes `profiles.purpose` (column exists) |
| Kommune: locate, list, waitlist | Yes | `SetupScreen` step 2, `KommuneWaitlist` › `useJoinKommuneWaitlist` | Step 2 with chips + «Annen» sheet |
| Rekkevidde | Partly | `lib/locationScope.ts` `setReach`; `LocationSheet`; `SettingsScreen` › `applyLocation` | Also chosen in step 2 (device setting, as today) |
| Interests | Partly | `EditProfileScreen` (`category_slugs`) | Step 4 writes `profiles.category_slugs` |
| Push permission | Partly | `lib/notifications.ts` `ensureNotificationPermission`, asked from `PushBridge` at sign-in | Ask in step 5 instead; PushBridge registers only once granted |
| Celebration + count nearby | Partly | `SetupScreen` › `Done` (Confetti) | Add the count (existing listings query) |
| Youth gate + youth consents | Yes | `app/(tabs)/_layout.tsx`, `app/ung.tsx` › `UngRoute`, `YouthAccountScreen` | Keep |
| Suspended screen | Yes | `SuspendedScreen`; `AccountGuard` | Case timeline as drawn |

### Finding oppdrag
| Function | Today | Code | Work |
|---|---|---|---|
| Greeting, location row + sheet | Yes | `OppdragScreen`, `LocationSheet` | |
| Search bar → Søk | Yes | `OppdragScreen` → `/sok` | |
| Category chips | Yes | `OppdragScreen` (`useActiveCategories`), `SeeAllScreen` | |
| Save heart + «Lagret» toast with Angre | Yes | `OppdragCard` | |
| «Se alle» with «N nye» | Yes | `SeeAllScreen` `isNew` | |
| «Oppdrag for meg» card | Yes, flag off | `OppdragScreen` behind `forMeOnHome = false` | **Decision 2** |
| Empty «Utvid rekkevidde» | Yes | `OppdragScreen` `nb.oppdrag.widen` | 2027 EmptyState |
| Søk: live, recent, popular, filters, sort, chips, params | Yes | `SearchScreen`; `app/sok.tsx` (`q, category, cats, km, sort, kommuner, kind, when, min, urgent`) | Keep every param |
| «Kun verifiserte» | Partly | API filter `verifiedOnly` only, no UI (LEFT_OUT A38: everyone is Vipps-verified) | Keep hidden; keep the API filter |
| Distance / `km` param | Yes | `SearchScreen` slider; `app/sok.tsx` `km` | Keep the param; the UI shows Rekkevidde |
| Lagre søk with alerts | Yes | `queries.ts` `useAddSavedSearch`/`useSetSavedSearchAlert`/`useMarkSavedSearchRun`/`useRemoveSavedSearch` | |
| ForMeg: stack, swipe, Angre, save, counter, list, done | Yes | `ForMegScreen` (`useDismissedLeads`, `undo`) | |
| Lagrede: listings, searches, Hjelpere | Yes | `SavedScreen` (`Tab = list/search/helpers`) | |
| Map view | Partly | `ListingsMap` (area circles) as a modal from `OppdragScreen`/`SearchScreen` | New `/kart` route |
| Enkel visning | Yes | `SeniorHomeScreen` via `useSeniorMode`; toggle in `SettingsScreen` | Re-skin; add a Meg row |

### Oppdrag / Tilbyr hjelp detail and contact
| Function | Today | Code | Work |
|---|---|---|---|
| Gallery, save, share | Yes | `TaskDetailScreen` `Gallery`; `OfferDetailScreen`; `lib/share` | Grid + «1/3» counter on both |
| Status, title, budget, info grid, description, checklist, owner card | Yes | `TaskDetailScreen` | |
| Area map (circle) | Partly | `AreaMap` in `TaskDetailScreen` only | Add to `OfferDetailScreen` |
| Rapporter | Partly | plain link in `TaskDetailScreen`; none in `OfferDetailScreen` | «…» Flere valg sheet on both |
| Send melding → Ny samtale, openers | Yes | `StartChatScreen` (`useStartConversation`) | |
| Gi tilbud: amount, chips, templates, counter, days, Forbehold, validation, preview, sending, success, edit | Yes | `GiTilbudSheet` | |
| Gi tilbud: «avtales» price option | Partly | copy only (`nb.giTilbud.formNote`) | Add the chip if drawn (sends no price) |
| Footer «Tilbud sendt» | Yes | `TaskDetailScreen` `nb.detail.offerSent` | |
| Trekk tilbudet | Partly | `TilbudDetaljScreen` `withdraw` | Also the «Trekke tilbudet?» dialog on Oppdragsdetaljer |
| Tilbyr hjelp «Spør om hjelp» → chat | Yes | `OfferDetailScreen` `ask()` | |
| Helper sends tilbud in chat (0076) | Yes | `ChatScreen` `canOffer` → `ShareSheet` | |
| Youth: oppdrag only | Yes | `TaskDetailScreen` `me.isYouth`; backend RLS/RPCs (0114) | |

### Tilbud og avtaler
| Function | Today | Code | Work |
|---|---|---|---|
| Mottatte tilbud grouped, Nye/Besvart, status, Sammenlign | Yes | `MottatteTilbudScreen` | |
| Youth marker «Ungdomskonto · N år» | Yes | `MottatteTilbudScreen`, `TilbudDetaljScreen` (`nb.youth.marker`) | |
| Godta (summary, checkbox, confetti → Avtale/Chat) | Yes | `TilbudSheets` `GodtaSheet`, `AcceptedOverlay` | |
| Avslå (reasons, Angre), Be om endring, sender Trekk | Yes | `TilbudSheets` `AvslaSheet`/`EndringSheet`; `TilbudDetaljScreen` | |
| Sammenlign (columns, best, sort, choose) | Yes | `SammenlignTilbudScreen` | |
| Avtale: countdown, parties, price, date, place, progress, chat, kalender, jobbdag, Avlys | Yes | `AvtaleSammendragScreen`; `lib/deviceCalendar.ts`; `useCancelAgreement` → `cancel_agreement` | |
| Avtale: locked stamp | Partly | only the cancelled stamp (the «Avtalt» stamp was removed 2026-11-07) | Follow the 2027 file |
| Avtale: Del med trygg kontakt | Partly | only opens `/trygge-kontakter` | Sheet that sends the avtale summary (SMS/share) to a saved contact |
| Avtale as PDF | Yes | `lib/agreementPdf.ts` `sharePdf` | Keep (not drawn) → Avtale «Mer» sheet |
| Mine avtaler: Kommende/Fullført, week strip, role, Uten dato, Avlyst | Yes | `MineAvtalerScreen` | |
| Mine avtaler: «Pågår» | No | – | Group from existing agreement status (no DB change) |
| Mine oppføringer: Rediger, Pause/Aktiver, Avslutt (ARCHIVED), Slett with Angre | Yes | `MyListingsScreen` | |
| Mine oppføringer: «Utkast» tab | No | drafts sit under Aktiv | Split out DRAFT |

### Meldinger, chat, jobbdag
| Function | Today | Code | Work |
|---|---|---|---|
| Innboks: search, Alle/Uleste, status, unread, Merk alle (Angre), read ticks | Yes | `InnboksScreen`, `inbox/ConversationRow` | Rename tab «Meldinger»; stories row; filter chips; Arkivert |
| Chat header, Aktiv nå, menu | Yes | `chat/ChatTop` `ChatTopBar` (`usePresence`); `chat/ChatSheets` `ChatMenuSheet` | |
| Pinned listing + pinned message | Yes | `ChatTop` `ListingStrip`, `PinBar`; `useSetPinnedMessage` | |
| Offer card Godta/Avslå → «Avtale inngått» | Yes | `ChatScreen` `OfferCard`, `AgreementBanner` | |
| Reactions, pin (long-press), quick replies | Yes | `ChatScreen` `onReact`/`onLongPress`; `domain/quickReplies.ts` | |
| Attach: Bilde, Kamera, Foreslå tid, Send tilbud (helper), Del sted (after avtale) | Yes | `ChatSheets` `ShareSheet` (`canOffer`, `canPlace`) | |
| 2027 extra tiles: Fil, Video, Send senere, Del oppdrag, Del adresse | Yes | `ChatScreen` `extra` (`pdf`, `video`, `later`, `listing`, `address`), `chat/ChatPlus` | |
| Sendt/Levert/Lest, typing | Yes | `ChatScreen` `statusText`; `api/realtime.ts` `useTypingChannel` | |
| `?melding=` jump | Yes | `app/chat/[id].tsx` → `jumpTo`; `ChatSearchSheet` | |
| Event group chat / MinNabo channel | Yes | `EventChatScreen`; `MinNaboScreen` | |
| Jobbdag: timer, checklist, materials, photos + slider, på vei/framme, ring/SMS, trygg tur, no-show | Yes | `JobbdagScreen` (`update_job_workspace`), `BeforeAfter`, `TryggTurCard`, `domain/noShow.ts` | Verktøy row opens Tid / materialer / bilder |
| Fullføring, Vurdering, Uteblitt | Yes | `CompletionScreen`, `ReviewScreen`, `UteblittScreen` (`no_show_report`, `explain_no_show`) | |

### Legg ut
| Function | Today | Code | Work |
|---|---|---|---|
| + asks «Hva vil du legge ut?» | Yes | `LeggUtChooser` (in `BottomNav`) | ☑ 2027 look: two cards with drifting example chips, youth sees the oppdrag card locked, «Slik fungerer det» inside the sheet |
| Oppdrag wizard (all steps, shake, Lagre utkast) | Yes | `LeggUt/LeggUtWizard`, `WizardSteps*.tsx`, `wizardModel.ts`, `wizard27.ts` | ☑ 2027: six steps (Kategori, Beskriv, Når, Hvor, Pris, Se over), drafts, haste, faste hjelpere, AI from photo and blur kept; «Hvem kan gi tilbud» was removed on purpose; max km kept |
| Live preview | Yes | `MiniPreview` | ☑ sticky on steps 1–5 (1–4 on «Tilbyr hjelp»), grey bars until filled |
| Forhåndsvisning (Kortet/Detaljsiden, checklist, Publiser) | Yes | `LeggUt/PreviewScreen` | ☑ «Se over» (step 6) is the checklist and publishes; the route stays and publishes the same way |
| Publisert + share sheet | Yes | `LeggUt/PublishedScreen` | ☑ 2027: «Oppdraget/Tilbudet er ute!», «Hva skjer nå?», share sheet, «Spør naboene i gata» |
| Tilbyr hjelp wizard | Yes | `LeggUt/OfferWizard`, `OfferSteps.tsx`, `offerModel.ts` | ☑ 2027: five steps in the offer blue, ends on Publisert |

### Profil and Meg
| Function | Today | Code | Work |
|---|---|---|---|
| Meny rows → Meg | Partly | `MenySheet` | New Meg tab; adds Trygge kontakter, Blokkerte (route is orphaned today), Feriemodus, Enkel visning |
| Tilgjengelig for småjobber | Yes | `MenySheet` (`useUpdateProfile({availableForJobs})`, only with an active/paused offer) | Meg switch (tweak `tilbyrHjelp`) |
| Public profile (verified, stats, Om, languages, services, Pålitelighet, Anbefalt, Vurderinger, Portefølje, Følg, Ta kontakt, Rapporter) | Yes | `ProfileScreen`; `profile/ProfileReviews`; `ProfileSheets` | Portefølje rail; sheets |
| Own profile: Slik ser andre deg, Feriemodus | Yes | `ProfileScreen` (`preview`, `setVacation`) | Also in Personvern and Meg |
| Rediger profil | Yes | `EditProfileScreen` | |
| `/profil?fane=vurderinger` | Yes | `app/profil.tsx` (`initialTab='rev'`) | Opens the Vurderinger sheet |

### Fellesskap
| Function | Today | Code | Work |
|---|---|---|---|
| Feed, weather alert, Denne uka | Yes | `FellesskapScreen`; `community/FellesTop` | |
| Partners: tiers, max 4, Takk, Bli partner | Yes | `usePartners` → `listPartners` (`partners` + `partner_placements`); `useAppSettings().maxHovedpartnere`; `PartnerThanks` (`thank_partner`) | Partner section + new `/partnere` (filter on `categorySlug`, no DB change) |
| Støtte til lag | Yes | `FellesTop` `SupportCard`; `useDonations` | Becomes a sheet |
| Oppslagstavla, Utlån (`?profil=`, `?fane=`), Nabolag, NabolagInfo | Yes | `NoticeboardScreen`, `LendScreen`, `NeighbourhoodScreen`, `felles/NabolagInfoScreen` | |
| Foreninger, Prosjekter, Ukas bilde, Naboskap, Sesongsjekk, Fellesskap-søk | Yes | `felles/*` | |
| Youth Fellesskap | Yes | `app/fellesskap-ung.tsx` | |

### Trust, safety, settings
| Function | Today | Code | Work |
|---|---|---|---|
| Verifisering (Vipps, phone, e-mail, «Bygg tillit») | Yes | `VerifiseringssenterScreen` | Bedrift row behind the flag |
| Trygghetssenter | Yes | `SikkerhetScreen` (TryggTur, Mine rapporter, app lock, 112) | |
| Rapporter + params (`profil`, `listing`, `melding`, `kommentar`, `tilbud`, `vurdering`) + block | Yes | `RapporterScreen` | |
| Trygge kontakter (max 5, +47, relation) | Yes | `TrustedContactsScreen`; `lib/trustedContacts.ts` | |
| Blokkerte | Yes | `BlockedListScreen` | Link from Meg + Sikkerhet |
| Personvern (log, tips, export, retention) | Yes | `PersonvernScreen` | Add «Slik ser andre deg» row |
| Innstillinger (account, area, notif, text size, enkel visning, feriemodus, foresatt, logout everywhere, Slett) | Yes | `SettingsScreen` | «Språk · Bokmål» as a fixed row |
| Varslinger, Vilkår, Slett konto, Hjelp | Yes | `NotificationPrefsScreen`, `VilkarScreen`, `DeleteAccountScreen` (`delete_my_account`), `HelpScreen` | |
| Bedrift (flag, never youth) | Yes | `app/bedrift.tsx`, `BedriftRegistreringScreen` | |
| Husstand, Foresatt, Året ditt, Avtalt sum | Yes | `HouseholdScreen`, `GuardianScreen`, `YearRecapScreen`, `AgreedSumScreen` | |
| Offline / loading / empty / error | Yes | `OfflineBanner`, `ScreenState`, `States`, `FallbackScreen`, `StartupWait`, `AppErrorBoundary` | Tilstander look |
| Push deep links | Yes | `PushBridge` `routeOf` | Keep |

### Keep (not drawn) – in the code, in neither 2027 doc
| Function | Code | 2027 place |
|---|---|---|
| Maintenance mode | `MaintenanceGate` | Full-screen Tilstander state |
| Forced update | `AppGates` `UpdateScreen` | Full-screen Tilstander state |
| «Nytt i MinNabo» | `AppGates` `WhatsNewSheet` | Auto sheet on Hjem; Hjelp row |
| App shortcuts, lock-screen Trygg tur, widget, store rating, push action buttons, badge count, read-on-visit, offline outbox, crash reporting, tab reselect, invite `?ref=` | `AppBridges`, `lib/appServices.ts`, `lib/widgetSync.ts`, `PushBridge`, `NotificationsReadOnVisit`, `lib/outbox.ts`, `lib/reporting.ts`, `lib/tabReselect.ts`, `lib/invite.ts` | No UI – unchanged |
| Card → gallery photo flight | `HeroOverlay`, `lib/heroTransition.ts` | Hjem → detail, unchanged |
| Meny return | `lib/menuReturn.ts` | Not needed with the Meg tab – removed with `MenySheet` |
| Coach tips | `lib/onceTips.ts`, `ui/CoachTip` | Same places, 2027 toast/note look |
| Missing-kommune banner | `KommuneBanner` | Banner → Oppsett step 2 / Innstillinger › Område |
| Drafts on Hjem | `DraftCard` | Hjem card + MineOppforinger › Utkast |
| Photo nudge | `PhotoNudgeCard` | Hjem card; Meg profile card |
| Today's job | `JobDayCard` | Hjem pinned card → Avtale |
| Seasonal row | `SeasonalRow` | Hjem row → LeggUtValg |
| Weather (Hjem, Avtale) | `lib/dayWeather.ts`, `WeatherNote` | Hjem greeting line; Avtale note |
| Hjem extra strips, card facts, card menu | `oppdrag/OppdragExtras`, `oppdrag/feed` | Hjem sections (≤ 4 items, then Se alle); card «…» sheet |
| First-job safety tip | `SafetyTip` | Avtale note |
| Moderation status | `ModerationBanner` | Banner on Oppdragsdetaljer (Eier), MineOppforinger |
| Owner cards (no-offer tips, views, helper slots) | `ListingOwnerCards` | Oppdragsdetaljer Eier view; tips in an ⓘ sheet |
| Shared street jobs | `SharedStreetCard` | Oppdragsdetaljer card; join in «…» |
| Share as image / QR | `ShareCards` | Rows in «Del oppdraget» (Oppdragsdetaljer, Publisert, ArrangementChat) |
| Chat extras: voice, Les opp, Vis på norsk, chat PDF, drafts, swipe reply, crop, blur | `chat/Voice`, `lib/readAloud`, `lib/language`, `lib/chatPdf`, `lib/chatDrafts`, `chat/MessageExtras` | Composer mic; long-press sheet; header «…» › Last ned |
| Inbox row actions (pin, snooze, mute, quick reply, block, report, bulk, «Trenger deg nå») | `inbox/InboxExtras`, `SwipeRow` | Meldinger swipe + long-press «…» sheet |
| Profile extras (skill rings, badges, lend shelf, completeness, «Møter alltid opp») | `profile/*`, `ReliableBadge` | Profil «Merker og takk» sheet; lend rail → Utlan; completeness on Meg |
| Youth attest PDF | `profile/AttestCard`, `lib/attestPdf` | UngProfil «Mitt» row |
| Most helpful neighbours + opt-in | `NeighbourhoodHighlights`; Personvern `highlightOptIn` | Nabolag section; Personvern › Dine valg |
| Upcoming events row | `community/EventsCalendar` | Fellesskap rail |
| Partner follow + stats | `community/PartnerExtras`, `lib/partnerStats` | Partner «Følg»; stats no UI |
| Flagged: helper perks, Nabotilbud, politiattest | `HelperPerks`, `NeighbourOffers`, `PoliceCertificateCard` | Same places, still behind their flags |
| Face ID lock, shake to report, required review, photo blur, voice search, «Gjør avtalen fast», takkekort | `AppLockGate`, `ShakeToReport`, `ReviewGate`, `PhotoBlurEditor`, `VoiceSearchButton`, `RepeatCard`, `ThankCardPicker` | Drawn as tweaks (Sikkerhet, Vurdering, LeggUt, Sok, Avtale, Fullforing) |
| Rescue flow (attendance, arrived sheet 0078, no-show entry, «Ledig igjen», «Velg en annen nabo») | `rescue/*` | Jobbdag, Uteblitt, Oppdragsdetaljer «Ledig igjen», Avtale |
| MenySheet extras: profile card, Utforsk tiles, Tilbud (badge), Varsler (badge), Foresatt, version line | `MenySheet` | Meg: profile card at top; Tilbud + Varsler rows with badges; Foresatt row (tweak `folgerUngdom`); version in the footer. The Utforsk tiles are dropped: the tab bar does that job |

### Open decisions
1. Commit the uncommitted work from the last round first as one baseline commit on this branch?
2. `forMeOnHome` flag is off, but 2027 Hjem draws the «Oppdrag for meg» card: turn the flag on?

Settled by the 2027 files: Innstillinger shows «Språk · Bokmål» as a fixed row with no switch. `FellesskapSok` lists partners under «Lokale bedrifter», so «partners never in search» means oppdrag search (Sok/SeAlle), where they are not shown today either.
