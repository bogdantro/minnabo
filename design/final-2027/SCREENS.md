# Screen index – MinNabo app (design 2027, final)

Every board on the design canvas, in the order of the canvas pages. One row = one screen or one **state** of a screen.
Variants (`Ny-X-Something`) are the same screen in another state (e.g. `-Mangler` = new user / little data, `-Ungdom` = youth account, `-Tatt` = task taken). Build them as states of the base screen, not as separate screens.

Files per board: `screens/<board>.png` (viewport 390×844 @2×), `screens/<board>.full.jpg` (whole scrolled screen @2×), `source/<board>.html` (readable source: markup, CSS, state, handlers, copy – base boards only), `source/built/<board>.dc.html` (exact rendered file, every board incl. variants).

Route / file = where it most likely lives in the app today (verify against the repo; create the route if missing).

| Group | Board | Title | Source / kind | Route / screen file in the app |
|---|---|---|---|---|
| App · Hovedskjermer | `Ny-Hjem` | Hjem | main · `source/Ny-Hjem.html` | app/(tabs)/index.tsx · home |
| App · Hovedskjermer | `Ny-Oppdrag` | Oppdrag | main · `source/Ny-Oppdrag.html` | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| App · Hovedskjermer | `Ny-Fellesskap` | Fellesskap | main · `source/Ny-Fellesskap.html` | app/(tabs)/fellesskap.tsx · FellesskapScreen |
| App · Hovedskjermer | `Ny-Meldinger` | Meldinger | main · `source/Ny-Meldinger.html` | app/(tabs)/innboks.tsx · InnboksScreen |
| App · Hovedskjermer | `Ny-Meg` | Meg | main · `source/Ny-Meg.html` | app/profil.tsx · MegScreen |
| App · Hovedskjermer | `Ny-Hjem-Mangler` | Hjem – manglende data | state of `Ny-Hjem` (SPARSE = new user / little data) | app/(tabs)/index.tsx · home |
| App · Hovedskjermer | `Ny-Oppdrag-Mangler` | Oppdrag – manglende data | state of `Ny-Oppdrag` (SPARSE = new user / little data) | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| App · Hovedskjermer | `Ny-Fellesskap-Mangler` | Fellesskap – manglende data | state of `Ny-Fellesskap` (SPARSE = new user / little data) | app/(tabs)/fellesskap.tsx · FellesskapScreen |
| App · Hovedskjermer | `Ny-Meldinger-Mangler` | Meldinger – manglende data | state of `Ny-Meldinger` (SPARSE = new user / little data) | app/(tabs)/innboks.tsx · InnboksScreen |
| App · Hovedskjermer | `Ny-Meg-Mangler` | Meg – manglende data | state of `Ny-Meg` (SPARSE = new user / little data) | app/profil.tsx · MegScreen |
| App · Hovedskjermer | `Ny-Hjem-Sok` | Hjem – søk | state of `Ny-Hjem` (initial state `{ search: true }`) | app/(tabs)/index.tsx · home |
| App · Hovedskjermer | `Ny-Hjem-Filtre` | Hjem – filtre | state of `Ny-Hjem` (initial state `{ sheet: 'area', whenPick: 'tom' }`) | app/(tabs)/index.tsx · home |
| App · Hovedskjermer | `Ny-Oppdrag-Bilder` | Oppdrag – bildevisning | state of `Ny-Oppdrag` (initial state `{ view: 0, demo: false }`) | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| App · Hovedskjermer | `Ny-Oppdrag-Tilbud` | Oppdrag – gi tilbud | state of `Ny-Oppdrag` (initial state `{ sheet: 'offer', demo: false }`) | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| App · Hovedskjermer | `Ny-Fellesskap-Kommentarer` | Fellesskap – kommentarer | state of `Ny-Fellesskap` (initial state `{ sheet: 'cm', cm: 'p1' }`) | app/(tabs)/fellesskap.tsx · FellesskapScreen |
| App · Hovedskjermer | `Ny-Fellesskap-Innlegg` | Fellesskap – nytt arrangement | state of `Ny-Fellesskap` (initial state `{ sheet: 'comp', step: 'form', type: 'ev', att: ['@p:skoyter'] }`) | app/(tabs)/fellesskap.tsx · FellesskapScreen |
| App · Hovedskjermer | `Ny-Meldinger-Valg` | Meldinger – valg for samtale | state of `Ny-Meldinger` (initial state `{ sheet: 'row', mid: 'jonas' }`) | app/(tabs)/innboks.tsx · InnboksScreen |
| App · Hovedskjermer | `Ny-Meg-Ferie` | Meg – feriemodus | state of `Ny-Meg` (initial state `{ sheet: 'fe' }`) | app/profil.tsx · MegScreen |
| App · Hovedskjermer | `Ny-Fellesskap-Velgtype` | Fellesskap – velg type | state of `Ny-Fellesskap` (initial state `{ sheet: 'comp', step: 'pick' }`) | app/(tabs)/fellesskap.tsx · FellesskapScreen |
| Hjem og utforsk | `Ny-SeAlle` | Alle oppdrag | main · `source/Ny-SeAlle.html` | app/oppdrag-liste.tsx · SeeAllScreen |
| Hjem og utforsk | `Ny-Kart` | Kart | main · `source/Ny-Kart.html` | map mode of Hjem/Alle oppdrag (new view) |
| Hjem og utforsk | `Ny-Varsler` | Varsler | main · `source/Ny-Varsler.html` | app/varsler.tsx · NotificationsScreen |
| Hjem og utforsk | `Ny-ForMeg` | Forslag til deg | main · `source/Ny-ForMeg.html` | app/oppdrag-for-meg.tsx · ForMegScreen |
| Hjem og utforsk | `Ny-Enkel` | Enkel visning | main · `source/Ny-Enkel.html` | SeniorHomeScreen (Enkel visning) |
| Oppføringer og profiler | `Ny-TjenesteDetaljer` | Tilbyr hjelp – detaljer | main · `source/Ny-TjenesteDetaljer.html` | app/oppdrag/[id].tsx for SERVICE_OFFER («Tilbyr hjelp» detail) |
| Oppføringer og profiler | `Ny-StartSamtale` | Ny samtale | main · `source/Ny-StartSamtale.html` | app/chat/start.tsx · StartChatScreen |
| Oppføringer og profiler | `Ny-Profil` | Profil | main · `source/Ny-Profil.html` | app/profil/[id].tsx · ProfileScreen |
| Oppføringer og profiler | `Ny-Partner` | Partner | main · `source/Ny-Partner.html` | app/partner/[id].tsx · PartnerScreen |
| Oppføringer og profiler | `Ny-Partnere` | Lokale partnere | main · `source/Ny-Partnere.html` | Lokale partnere list (from Fellesskap → Partnere) |
| Tilbud og avtale | `Ny-MottatteTilbud` | Mottatte tilbud | main · `source/Ny-MottatteTilbud.html` | MottatteTilbudScreen |
| Tilbud og avtale | `Ny-TilbudDetaljer` | Tilbud | main · `source/Ny-TilbudDetaljer.html` | app/tilbud/[id].tsx · TilbudDetaljScreen / OfferDetailScreen |
| Tilbud og avtale | `Ny-Sammenlign` | Sammenlign tilbud | main · `source/Ny-Sammenlign.html` | app/tilbud/sammenlign/[listingId].tsx · SammenlignTilbudScreen |
| Tilbud og avtale | `Ny-Avtale` | Avtale | main · `source/Ny-Avtale.html` | app/avtale/[id].tsx · AvtaleSammendragScreen |
| Tilbud og avtale | `Ny-Jobbdag` | Jobbdag | main · `source/Ny-Jobbdag.html` | app/jobbdag/[id].tsx · JobbdagScreen |
| Tilbud og avtale | `Ny-Jobbdag-Hjelper` | Jobbdag – som hjelper | state of `Ny-Jobbdag` (initial state `{ role: 'helper', step: 0 }`) | app/jobbdag/[id].tsx · JobbdagScreen |
| Etter jobben | `Ny-Fullforing` | Bekreft jobben | main · `source/Ny-Fullforing.html` | app/fullfor/[id].tsx · CompletionScreen |
| Etter jobben | `Ny-Vurdering` | Gi vurdering | main · `source/Ny-Vurdering.html` | ReviewScreen |
| Etter jobben | `Ny-Uteblitt` | Noe gikk galt | main · `source/Ny-Uteblitt.html` | UteblittScreen |
| Etter jobben | `Ny-MineAvtaler` | Mine avtaler | main · `source/Ny-MineAvtaler.html` | app/avtaler.tsx · MineAvtalerScreen |
| Etter jobben | `Ny-AvtaltSum` | Avtalt sum i år | main · `source/Ny-AvtaltSum.html` | app/avtalt-sum.tsx · AgreedSumScreen |
| Etter jobben | `Ny-AretDitt` | Året ditt 2026 | main · `source/Ny-AretDitt.html` | YearRecapScreen |
| Meldinger og chat | `Ny-Chat` | Chat | main · `source/Ny-Chat.html` | app/chat/[id].tsx · ChatScreen |
| Meldinger og chat | `Ny-MinNabo` | MinNabo | main · `source/Ny-MinNabo.html` | MinNaboScreen (official account chat) |
| Meldinger og chat | `Ny-ArrangementChat` | Arrangementchat | main · `source/Ny-ArrangementChat.html` | EventChatScreen |
| Legg ut | `Ny-LeggUtValg` | Legg ut – velg | main · `source/Ny-LeggUtValg.html` | app/legg-ut.tsx · «Hva vil du legge ut?» chooser |
| Legg ut | `Ny-LeggUt` | Legg ut | main · `source/Ny-LeggUt.html` | app/legg-ut.tsx · LeggUtWizard |
| Legg ut | `Ny-LeggUt-Beskriv` | Legg ut – beskriv med feil | state of `Ny-LeggUt` (initial state `{ step: 2, cat: 'sno', title: 'Måke', desc: 'Ca. 30 m', tried: { 2: true }, photos: ['@p:snomaking', '@p:trapp'] }`) | app/legg-ut.tsx · LeggUtWizard |
| Legg ut | `Ny-LeggUt-Mangler` | Legg ut – mangler | state of `Ny-LeggUt` (initial state `{ step: 6, cat: 'sno', title: 'Måke oppkjørselen', desc: 'Oppkjørselen er ca. 30 meter. Snøfreser finnes i garasjen.', area: 'Søre Ål' }`) | app/legg-ut.tsx · LeggUtWizard |
| Legg ut | `Ny-LeggUt-Oversikt` | Legg ut – se over | state of `Ny-LeggUt` (initial state `{ step: 6, cat: 'sno', title: 'Måke oppkjørselen', desc: 'Oppkjørselen er ca. 30 meter. Snøfreser finnes i garasjen.', qa: 'Oppkjørsel', photos: ['@p:snomaking'], when: 'by', day: 5, tod: ['Formiddag'], dur: 2, area: 'Søre Ål', prac: ['Parkering ved huset', 'Utstyr finnes'], ptype: 'budget', amt: '500' }`) | app/legg-ut.tsx · LeggUtWizard |
| Legg ut | `Ny-LeggUt-Rediger` | Legg ut – rediger | state of `Ny-LeggUt` (initial state `{ edit: true, step: 6, cat: 'sno', title: 'Måke oppkjørselen', desc: 'Oppkjørselen er ca. 30 meter. Snøfreser finnes i garasjen.', qa: 'Oppkjørsel', photos: ['@p:snomaking'], when: 'by', day: 5, tod: ['Formiddag'], dur: 2, area: 'Søre Ål', prac: ['Parkering ved huset', 'Utstyr finnes'], ptype: 'budget', amt: '500' }`) | app/legg-ut.tsx · LeggUtWizard |
| Legg ut | `Ny-LeggUtTilbyr` | Legg ut – tilbyr | state of `Ny-LeggUt` (initial state `{ mode: 'offer' }`) | app/legg-ut/tilbyr.tsx · OfferWizard |
| Legg ut | `Ny-LeggUtTilbyr-Oversikt` | Legg ut – tilbyr, se over | state of `Ny-LeggUt` (initial state `{ step: 6, mode: 'offer', cat: 'sno', sug: ['Måking av innkjørsler', 'Måker tak og trapp'], title: 'Snømåking med snøfres', desc: 'Jeg har snøfres og kan komme tidlig om morgenen før jobb.', prac: ['Har med eget utstyr'], photos: ['@p:snomaking'], wd: ['Man','Tir','Ons','Tor','Fre'], ot: ['Før kl. 8'], kv: true, oa: ['Nordre Ål', 'Søre Ål'], rad: '3 km', ptype: 'from', amt: '300' }`) | app/legg-ut/tilbyr.tsx · OfferWizard |
| Legg ut | `Ny-Publisert` | Publisert | main · `source/Ny-Publisert.html` | app/legg-ut/publisert.tsx · PublishedScreen |
| Legg ut | `Ny-Publisert-Tilbyr` | Publisert – tilbyr | state of `Ny-Publisert` (initial state `{ mode: 'offer' }`) | app/legg-ut/publisert.tsx · PublishedScreen |
| Meg – undersider | `Ny-MineOppforinger` | Mine oppføringer | main · `source/Ny-MineOppforinger.html` | app/mine.tsx · MyListingsScreen |
| Meg – undersider | `Ny-Lagrede` | Lagrede | main · `source/Ny-Lagrede.html` | app/lagrede.tsx · SavedScreen |
| Meg – undersider | `Ny-RedigerProfil` | Rediger profil | main · `source/Ny-RedigerProfil.html` | app/profil/rediger.tsx · EditProfileScreen |
| Meg – undersider | `Ny-Husstand` | Husstand | main · `source/Ny-Husstand.html` | app/husstand.tsx · HouseholdScreen |
| Meg – undersider | `Ny-Husstand-Sammen` | Husstand – sammen | state of `Ny-Husstand` (initial state `{ paired: true }`) | app/husstand.tsx · HouseholdScreen |
| Fellesskap – undersider | `Ny-Oppslagstavle` | Oppslagstavla | main · `source/Ny-Oppslagstavle.html` | app/oppslagstavle.tsx · NoticeboardScreen |
| Fellesskap – undersider | `Ny-Utlan` | Utlån | main · `source/Ny-Utlan.html` | app/utlan.tsx · LendScreen |
| Fellesskap – undersider | `Ny-FellesskapSok` | Søk i Fellesskap | main · `source/Ny-FellesskapSok.html` | app/fellesskap-sok.tsx · FellesSearchScreen |
| Fellesskap – undersider | `Ny-Nabolag` | Nabolag | main · `source/Ny-Nabolag.html` | NeighbourhoodScreen |
| Fellesskap – undersider | `Ny-NabolagInfo` | Nabolaget – info | main · `source/Ny-NabolagInfo.html` | app/nabolag-info/[id].tsx · NabolagInfoScreen |
| Fellesskap – undersider | `Ny-Foreninger` | Lag og foreninger | main · `source/Ny-Foreninger.html` | app/foreninger.tsx · OrganisationsScreen |
| Fellesskap – undersider | `Ny-Prosjekter` | Prosjekter | main · `source/Ny-Prosjekter.html` | app/prosjekter.tsx · ProjectsScreen |
| Fellesskap – undersider | `Ny-UkasBilde` | Ukas bilde | main · `source/Ny-UkasBilde.html` | app/ukas-bilde.tsx · AreaPhotosScreen |
| Fellesskap – undersider | `Ny-Naboskap` | Naboskap | main · `source/Ny-Naboskap.html` | app/naboskap.tsx · BuddiesScreen |
| Fellesskap – undersider | `Ny-Sesongsjekk` | Sesongsjekk | main · `source/Ny-Sesongsjekk.html` | SeasonScreen |
| Trygghet | `Ny-Sikkerhet` | Trygghetssenter | main · `source/Ny-Sikkerhet.html` | SikkerhetScreen (Trygghetssenter) |
| Trygghet | `Ny-Rapporter` | Rapporter | main · `source/Ny-Rapporter.html` | app/rapporter.tsx · RapporterScreen |
| Trygghet | `Ny-TryggeKontakter` | Trygge kontakter | main · `source/Ny-TryggeKontakter.html` | app/trygge-kontakter.tsx · TrustedContactsScreen |
| Trygghet | `Ny-Blokkerte` | Blokkerte | main · `source/Ny-Blokkerte.html` | app/blokkerte.tsx · BlockedListScreen |
| Trygghet | `Ny-Personvern` | Personvern | main · `source/Ny-Personvern.html` | app/personvern.tsx · PersonvernScreen |
| Trygghet | `Ny-Verifisering` | Verifisering | main · `source/Ny-Verifisering.html` | VerifiseringssenterScreen |
| Innstillinger og hjelp | `Ny-Innstillinger` | Innstillinger | main · `source/Ny-Innstillinger.html` | app/innstillinger.tsx · SettingsScreen |
| Innstillinger og hjelp | `Ny-Varslinger` | Varslinger | main · `source/Ny-Varslinger.html` | app/varslinger.tsx · NotificationPrefsScreen |
| Innstillinger og hjelp | `Ny-Vilkar` | Vilkår for bruk | main · `source/Ny-Vilkar.html` | VilkarScreen |
| Innstillinger og hjelp | `Ny-SlettKonto` | Slett konto | main · `source/Ny-SlettKonto.html` | app/slett-konto.tsx · DeleteAccountScreen |
| Innstillinger og hjelp | `Ny-Hjelp` | Hjelp | main · `source/Ny-Hjelp.html` | HelpScreen |
| Innstillinger og hjelp | `Ny-Bedrift` | For bedrifter | main · `source/Ny-Bedrift.html` | app/bedrift.tsx · BedriftRegistreringScreen |
| Ungdom | `Ny-Ungdomskonto` | Ungdomskonto | main · `source/Ny-Ungdomskonto.html` | app/ungdomskonto.tsx · YouthAccountScreen |
| Ungdom | `Ny-UngHjem` | Ung · Hjem | main · `source/Ny-UngHjem.html` | YouthAppScreen (youth home) |
| Ungdom | `Ny-UngMineTilbud` | Ung · Mine tilbud | main · `source/Ny-UngMineTilbud.html` | YouthOffers |
| Ungdom | `Ny-UngProfil` | Ung · Meg | main · `source/Ny-UngProfil.html` | YouthAppScreen (youth Meg) + YouthPhoto |
| Ungdom | `Ny-Foresatt` | Ungdom jeg følger | main · `source/Ny-Foresatt.html` | app/foresatt.tsx · GuardianScreen |
| Fellesskap – undersider | `Ny-Arrangement` | Arrangement | main · `source/Ny-Arrangement.html` | app/arrangement/[id].tsx |
| Kom i gang | `Ny-Main` | Start | main · `source/Ny-Main.html` | app/velkommen.tsx · WelcomeScreen |
| Kom i gang | `Ny-LoggInn` | Logg inn | main · `source/Ny-LoggInn.html` | app/logg-inn.tsx · LoginScreen |
| Kom i gang | `Ny-LoggInn-Ny` | Logg inn – ny bruker | state of `Ny-LoggInn` (initial state `{ st: 'ok', who: 'new', auto: false }`) | app/logg-inn.tsx · LoginScreen |
| Kom i gang | `Ny-LoggInn-Ung` | Logg inn – ungdom | state of `Ny-LoggInn` (initial state `{ who: 'ung' }`) | app/logg-inn.tsx · LoginScreen |
| Kom i gang | `Ny-LoggInn-Feil` | Logg inn – feil | state of `Ny-LoggInn` (initial state `{ st: 'err', auto: false }`) | app/logg-inn.tsx · LoginScreen |
| Kom i gang | `Ny-LoggInn-Venteliste` | Logg inn – venteliste | state of `Ny-LoggInn` (initial state `{ st: 'full', auto: false }`) | app/logg-inn.tsx · LoginScreen |
| Kom i gang | `Ny-Oppsett` | Oppsett | main · `source/Ny-Oppsett.html` | app/oppsett.tsx · SetupScreen |
| Kom i gang | `Ny-Suspendert` | Suspendert | main · `source/Ny-Suspendert.html` | app/suspendert.tsx · SuspendedScreen |
| Designsystem | `Ny-Komponenter` | Komponenter | main · `source/Ny-Komponenter.html` | src/components/ui (component reference) |
| Designsystem | `Ny-Tilstander` | Tilstander | main · `source/Ny-Tilstander.html` | loading / empty / error / offline / confirm states (reference) |
| Oppføringer og profiler | `Ny-Oppdrag-Ledig` | Oppdragsdetaljer – ledig igjen | state of `Ny-Oppdrag` (initial state `{ st: 'free', demo: false }`) | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| Oppføringer og profiler | `Ny-Oppdrag-Sendt` | Oppdragsdetaljer – tilbud sendt | state of `Ny-Oppdrag` (initial state `{ st: 'sent', demo: false }`) | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| Oppføringer og profiler | `Ny-Oppdrag-Tatt` | Oppdragsdetaljer – tatt | state of `Ny-Oppdrag` (initial state `{ st: 'taken', demo: false }`) | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| Oppføringer og profiler | `Ny-Oppdrag-Mitt` | Oppdragsdetaljer – mitt oppdrag | state of `Ny-Oppdrag` (initial state `{ st: 'mine', demo: false }`) | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| Oppføringer og profiler | `Ny-Oppdrag-Ungdom` | Oppdragsdetaljer – ungdomskonto | state of `Ny-Oppdrag` (initial state `{ st: 'youth', demo: false }`) | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| Oppføringer og profiler | `Ny-Oppdrag-Pause` | Oppdragsdetaljer – pauset | state of `Ny-Oppdrag` (initial state `{ st: 'pause', demo: false }`) | app/oppdrag/[id].tsx · TaskDetailScreen / OppdragScreen |
| Innstillinger og hjelp | `Ny-Bedrift-Venter` | For bedrifter – til verifisering | state of `Ny-Bedrift` (initial state `{ st: 'pend' }`) | app/bedrift.tsx · BedriftRegistreringScreen |
| Innstillinger og hjelp | `Ny-Bedrift-Godkjent` | For bedrifter – verifisert | state of `Ny-Bedrift` (initial state `{ st: 'ok' }`) | app/bedrift.tsx · BedriftRegistreringScreen |
| Innstillinger og hjelp | `Ny-Bedrift-Avvist` | For bedrifter – avvist | state of `Ny-Bedrift` (initial state `{ st: 'no' }`) | app/bedrift.tsx · BedriftRegistreringScreen |
| Meg – undersider | `Ny-MineTilbud` | Tilbud du har sendt | main · `source/Ny-MineTilbud.html` | app/tilbud.tsx («Tilbud du har sendt», adult) |
