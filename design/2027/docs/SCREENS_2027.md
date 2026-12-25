# MinNabo 2027 – screen catalogue

Generated from the design files. One section per artboard, in canvas order.
For every screen: route to build on, what kind of change it is, the tweak props (alternate states you can preview on the canvas),
which screens it links to, the sheets/dialogs it opens, and its visible headings. The `.dc.html` file is the full truth.

Legend for «Component»: names in `code` are screens that already exist in `src/screens/`; «see route file» = open the route file in `app/` to find it; NEW = build a new screen.


## Kom i gang

### Main — Velkommen (sveip-intro)
- **File:** `screens/Main.dc.html` · screenshot `screenshots/Main.png`
- **Route:** `/velkommen` · **Component:** `WelcomeScreen`
- **Change:** Re-skin + new: 3-page swipe intro (auto-advance 6.5 s, pause button, tap left/right, drag), Vipps button always visible
- **Tweaks / states:** `side` (enum: 1, 2, 3; default "1"); `autoplay` (boolean; default true)
- **Links to:** LoggInn, Personvern, Ungdomskonto, Vilkar
- **Headings:** Få hjelp av naboen. · Hjelp til, og tjen litt. · Ekte naboer. Trygt.
- **Interactive elements:** 7 buttons, 4 links (every handler is in the file's `renderVals()`)

### LoggInn — Logg inn med Vipps
- **File:** `screens/LoggInn.dc.html` · screenshot `screenshots/LoggInn.png`
- **Route:** `/logg-inn` · **Component:** `LoginScreen`
- **Change:** Re-skin. Same Vipps OIDC flow and states (opening, waiting, signing, done, error, cancelled, closed)
- **Tweaks / states:** `vippsResult` (enum: ok, slow, error; default "ok"); `youth` (boolean; default false); `returning` (boolean; default false); `registrationOpen` (boolean; default true)
- **Links to:** Main
- **Sheets / dialogs:** Fra Vipps
- **Headings:** Fra Vipps
- **Interactive elements:** 8 buttons, 4 links (every handler is in the file's `renderVals()`)

### Oppsett — Oppsett (samtykke → område → rolle → interesser → varsler)
- **File:** `screens/Oppsett.dc.html` · screenshot `screenshots/Oppsett.png`
- **Route:** `/samtykker + /oppsett` · **Component:** `ConsentScreen` + `SetupScreen`
- **Change:** Re-structure: 5 steps (1 samtykke, 2 område+rekkevidde, 3 formål, 4 interesser, 5 varsler+tips) then ferdig. Step 1 stores the same consent_records rows as ConsentScreen (terms, privacy, age + timestamp). Keep the /samtykker gate in (tabs)/_layout: it can show step 1
- **Tweaks / states:** `youth` (boolean; default false); `locateResult` (enum: funnet, feilet; default "funnet")
- **Links to:** Hjem, LeggUtValg, LoggInn, Ungdomskonto
- **Sheets / dialogs:** Hvilket navn vises? · Profilbilde · Velg kommune · Si fra til meg
- **Headings:** Før vi starter · Du får en ungdomskonto · Hvor bor du? · Hva vil du bruke MinNabo til? · Vil du ha varsler? · Hvilket navn vises? · Profilbilde · Velg kommune · Si fra til meg · Takk!
- **Interactive elements:** 37 buttons, 5 links (every handler is in the file's `renderVals()`)

### Suspendert — Konto suspendert
- **File:** `screens/Suspendert.dc.html` · screenshot `screenshots/Suspendert.png`
- **Route:** `/suspendert` · **Component:** SuspendedScreen (see route file)
- **Change:** Re-skin
- **Links to:** Hjelp, Main, Vilkar
- **Sheets / dialogs:** Hva betyr dette?
- **Headings:** Kontoen er suspendert · Hva betyr dette?
- **Interactive elements:** 4 buttons, 3 links (every handler is in the file's `renderVals()`)


## Hjem og utforsk

### Hjem — Hjem
- **File:** `screens/Hjem.dc.html` · screenshot `screenshots/Hjem.png` · full `screenshots/full/Hjem.png`
- **Route:** `/(tabs)/index` · **Component:** `OppdragScreen`
- **Change:** Re-skin. Photos on listing cards when a listing has images (data-picture-slot = image)
- **Links to:** Fellesskap, ForMeg, Kart, Lagrede, LeggUtTilbyr, LeggUtValg, Meg, Meldinger, MineAvtaler, Oppdragsdetaljer, SeAlle, Sok, TjenesteDetaljer, Varsler
- **Sheets / dialogs:** Hvor vil du se oppdrag?
- **Headings:** God morgen, Mari · Haster nå · Nye i nærheten · Naboer som kan hjelpe · Hvor vil du se oppdrag?
- **Interactive elements:** 16 buttons, 31 links (every handler is in the file's `renderVals()`)

### Sok — Søk
- **File:** `screens/Sok.dc.html` · screenshot `screenshots/Sok.png` · full `screenshots/full/Sok.png`
- **Route:** `/sok` · **Component:** `SearchScreen`
- **Change:** Re-skin (keep all query params)
- **Links to:** Hjem, Lagrede, LeggUt, SeAlle
- **Sheets / dialogs:** Hvor vil du lete? · Når passer det? · Lagrede søk
- **Headings:** Søk · Lytter … · Nylige søk · Populært · Kategorier · Hvor vil du lete? · Når passer det? · Lagrede søk
- **Interactive elements:** 33 buttons, 4 links (every handler is in the file's `renderVals()`)

### SeAlle — Resultater
- **File:** `screens/SeAlle.dc.html` · screenshot `screenshots/SeAlle.png` · full `screenshots/full/SeAlle.png`
- **Route:** `/oppdrag-liste` · **Component:** `SeeAllScreen`
- **Change:** Re-skin; Filtre sheet; Lagre søk
- **Tweaks / states:** `tilstand` (enum: liste, laster, feil; default "liste")
- **Links to:** Fellesskap, Hjem, Kart, LeggUt, LeggUtValg, Meg, Meldinger, Oppdragsdetaljer, Rapporter, Sok, TjenesteDetaljer
- **Sheets / dialogs:** Filtre
- **Headings:** Noe gikk galt · Filtre
- **Interactive elements:** 35 buttons, 33 links (every handler is in the file's `renderVals()`)

### Kart — Kart
- **File:** `screens/Kart.dc.html` · screenshot `screenshots/Kart.png`
- **Route:** `NEW /kart` · **Component:** new MapScreen
- **Change:** New: map list of approximate areas (circles, never pins). Opened from Hjem/SeAlle map button
- **Links to:** SeAlle, Sok
- **Interactive elements:** 7 buttons, 4 links (every handler is in the file's `renderVals()`)

### Varsler — Varsler
- **File:** `screens/Varsler.dc.html` · screenshot `screenshots/Varsler.png` · full `screenshots/full/Varsler.png`
- **Route:** `/varsler` · **Component:** `NotificationsScreen`
- **Change:** Re-skin
- **Tweaks / states:** `tilstand` (enum: varsler, laster, feil, tom; default "varsler")
- **Links to:** Hjem, Varslinger
- **Sheets / dialogs:** Vis varsler · Valg for varselet · Vis
- **Headings:** Varsler · Noe gikk galt · Nye · Tidligere · Vis
- **Interactive elements:** 13 buttons, 5 links (every handler is in the file's `renderVals()`)

### ForMeg — Oppdrag for meg
- **File:** `screens/ForMeg.dc.html` · screenshot `screenshots/ForMeg.png`
- **Route:** `/oppdrag-for-meg` · **Component:** `ForMegScreen`
- **Change:** Re-skin (card stack, Hopp over / Se og gi tilbud / Lagre, Angre)
- **Links to:** Hjem, Lagrede, Oppdragsdetaljer, RedigerProfil
- **Sheets / dialogs:** Endre forslagene
- **Headings:** Forslag til deg · Endre forslagene
- **Interactive elements:** 14 buttons, 7 links (every handler is in the file's `renderVals()`)

### EnkelVisning — Enkel visning
- **File:** `screens/EnkelVisning.dc.html` · screenshot `screenshots/EnkelVisning.png`
- **Route:** `NEW (setting)` · **Component:** new SimpleHomeScreen
- **Change:** New: big-tile home used when Innstillinger › Enkel visning is on
- **Links to:** Hjelp, Hjem, LeggUt, Meldinger, MineAvtaler, Varsler
- **Sheets / dialogs:** Hva trenger du hjelp med?
- **Headings:** Hei, Mari · Hva trenger du hjelp med?
- **Interactive elements:** 3 buttons, 6 links (every handler is in the file's `renderVals()`)


## Oppføringer

### Oppdragsdetaljer — Oppdrag (detalj + gi tilbud)
- **File:** `screens/Oppdragsdetaljer.dc.html` · screenshot `screenshots/Oppdragsdetaljer.png` · full `screenshots/full/Oppdragsdetaljer.png`
- **Route:** `/oppdrag/[id] (TASK_REQUEST)` · **Component:** `TaskDetailScreen` + `GiTilbudSheet`
- **Change:** Re-skin; photo gallery when images exist
- **Tweaks / states:** `bilder` (boolean; default true); `visning` (enum: Nabo, Gitt tilbud, Ledig igjen, Eier, Ungdom, Tatt, Tilbudspause; default "Nabo")
- **Links to:** Chat, Hjem, Lagrede, LeggUt, MottatteTilbud, Profil, Rapporter, SeAlle, Sikkerhet, StartSamtale, Uteblitt
- **Sheets / dialogs:** Del oppdraget · Flere valg · Trygt for begge
- **Headings:** Bære sofa til 3. etasje · Om oppdraget · Område · Pause fra å gi tilbud · Del oppdraget · Trygt for begge · Trekke tilbudet?
- **Interactive elements:** 30 buttons, 13 links (every handler is in the file's `renderVals()`)

### TjenesteDetaljer — Tilbyr hjelp (detalj)
- **File:** `screens/TjenesteDetaljer.dc.html` · screenshot `screenshots/TjenesteDetaljer.png` · full `screenshots/full/TjenesteDetaljer.png`
- **Route:** `/oppdrag/[id] (SERVICE_OFFER)` · **Component:** `OfferDetailScreen`
- **Change:** Re-skin; photo gallery when images exist
- **Tweaks / states:** `bilder` (boolean; default true); `visning` (enum: Nabo, Eier, Ungdom; default "Nabo")
- **Links to:** Hjem, Lagrede, LeggUtTilbyr, Profil, Rapporter, Sikkerhet, StartSamtale
- **Sheets / dialogs:** Spørsmål fra naboer · Del oppføringen · Flere valg · Trygt for begge · Spørsmål · Snakke med Jonas? · Still et spørsmål · Svar
- **Headings:** Snømåking og strøing · Om hjelpen · Pris · Vurderinger · Spørsmål · Snakke med Jonas? · Still et spørsmål · Svar · Del oppføringen · Trygt for begge
- **Interactive elements:** 26 buttons, 11 links (every handler is in the file's `renderVals()`)

### StartSamtale — Start samtale
- **File:** `screens/StartSamtale.dc.html` · screenshot `screenshots/StartSamtale.png`
- **Route:** `/chat/start` · **Component:** `StartChatScreen`
- **Change:** Re-skin
- **Tweaks / states:** `kilde` (enum: Tilbyr hjelp, Oppdrag; default "Tilbyr hjelp"); `sendingFeiler` (boolean; default false)
- **Links to:** Chat, Sikkerhet
- **Interactive elements:** 3 buttons, 4 links (every handler is in the file's `renderVals()`)

### Profil — Profil (offentlig)
- **File:** `screens/Profil.dc.html` · screenshot `screenshots/Profil.png` · full `screenshots/full/Profil.png`
- **Route:** `/profil, /profil/[id]` · **Component:** `ProfileScreen`
- **Change:** Re-skin (Om, tilbyr, Portefølje, Vurderinger, Pålitelighet)
- **Tweaks / states:** `harSamtale` (boolean; default true)
- **Links to:** Blokkerte, Rapporter, TjenesteDetaljer, Utlan, Verifisering
- **Sheets / dialogs:** Valg for profilen · Bekreftet informasjon · Pålitelighet · Merker og takk · Vurderinger · Bekreftet
- **Headings:** Jonas Lie · Om Jonas · Jonas tilbyr · Portefølje · Vurderinger · Blokkere Jonas? · Bekreftet · Pålitelighet · Merker og takk
- **Interactive elements:** 30 buttons, 8 links (every handler is in the file's `renderVals()`)

### Partner — Partner
- **File:** `screens/Partner.dc.html` · screenshot `screenshots/Partner.png` · full `screenshots/full/Partner.png`
- **Route:** `/partner/[id]` · **Component:** PartnerScreen (see route file)
- **Change:** Re-skin
- **Links to:** Fellesskap, Oppslagstavle
- **Sheets / dialogs:** Kontakt · Spør fagfolk
- **Headings:** Fåberg Hage og Fritid · Om oss · Priser · Arrangementer · Kontakt · Spør fagfolk
- **Interactive elements:** 15 buttons, 3 links (every handler is in the file's `renderVals()`)


## Tilbud og avtale

### MottatteTilbud — Mottatte tilbud
- **File:** `screens/MottatteTilbud.dc.html` · screenshot `screenshots/MottatteTilbud.png`
- **Route:** `/tilbud` · **Component:** `MottatteTilbudScreen`
- **Change:** Re-skin
- **Tweaks / states:** `tilstand` (enum: Innhold, Laster, Feil; default "Innhold")
- **Links to:** MineOppforinger, Oppdragsdetaljer, Sammenlign, TilbudDetaljer
- **Sheets / dialogs:** Flere valg · Dine oppdrag · Sorter og filtrer · Slik fungerer tilbud · Få flere tilbud · Sorter
- **Headings:** Noe gikk galt · Ingen tilbud ennå · Dine oppdrag · Sorter · Slik fungerer tilbud · Få flere tilbud
- **Interactive elements:** 21 buttons, 7 links (every handler is in the file's `renderVals()`)

### TilbudDetaljer — Tilbud
- **File:** `screens/TilbudDetaljer.dc.html` · screenshot `screenshots/TilbudDetaljer.png` · full `screenshots/full/TilbudDetaljer.png`
- **Route:** `/tilbud/[id]` · **Component:** `TilbudDetaljScreen` + `TilbudSheets`
- **Change:** Re-skin
- **Tweaks / states:** `visning` (enum: Mottaker, Avsender; default "Mottaker"); `status` (enum: Ny, Endring forespurt, Godtatt, Avslått, Trukket, Utløpt, På vent; default "Ny")
- **Links to:** Avtale, Chat, LeggUtTilbyr, Oppdragsdetaljer, Profil, Rapporter, Sammenlign
- **Sheets / dialogs:** Godta tilbudet · Avslå tilbudet · Be om endring · Flere valg · Historikk · Avtalen er inngått · Godta tilbudet? · Avslå tilbudet?
- **Headings:** Avtalen er inngått · Melding · Når og hvor · Godta tilbudet? · Avslå tilbudet? · Be om endring · Historikk · Trekke tilbudet?
- **Interactive elements:** 27 buttons, 14 links (every handler is in the file's `renderVals()`)

### Sammenlign — Sammenlign tilbud
- **File:** `screens/Sammenlign.dc.html` · screenshot `screenshots/Sammenlign.png` · full `screenshots/full/Sammenlign.png`
- **Route:** `/tilbud/sammenlign/[listingId]` · **Component:** `SammenlignTilbudScreen`
- **Change:** Re-skin
- **Tweaks / states:** `antall` (enum: 3 tilbud, 2 tilbud; default "3 tilbud")
- **Links to:** Avtale, Chat, MottatteTilbud
- **Sheets / dialogs:** Sorter · Flere detaljer · Godta tilbudet · Avtalen er inngått
- **Headings:** Avtalen er inngått · Sorter · Flere detaljer
- **Interactive elements:** 13 buttons, 3 links (every handler is in the file's `renderVals()`)

### Avtale — Avtalen er klar
- **File:** `screens/Avtale.dc.html` · screenshot `screenshots/Avtale.png` · full `screenshots/full/Avtale.png`
- **Route:** `/avtale/[id]` · **Component:** `AvtaleSammendragScreen`
- **Change:** Re-skin
- **Tweaks / states:** `fase` (enum: Kommende, Fast avtale, Fullført, Avlyst; default "Kommende"); `rolle` (enum: Oppdragsgiver, Hjelper; default "Oppdragsgiver"); `motpartForeslarTid` (boolean; default false)
- **Links to:** Chat, Fullforing, Hjelp, Jobbdag, MineAvtaler, TilbudDetaljer, TryggeKontakter, Vurdering
- **Sheets / dialogs:** Flere valg · Del med trygg kontakt · Foreslå nytt tidspunkt · Gjør avtalen fast · Be om hjelp igjen · Nytt tidspunkt · Be Jonas igjen
- **Headings:** Få jobben gjort likevel · Del med trygg kontakt · Nytt tidspunkt · Gjør avtalen fast · Be Jonas igjen · Avlyse avtalen? · Avslutte fast avtale?
- **Interactive elements:** 39 buttons, 11 links (every handler is in the file's `renderVals()`)

### Jobbdag — Jobbdagen
- **File:** `screens/Jobbdag.dc.html` · screenshot `screenshots/Jobbdag.png` · full `screenshots/full/Jobbdag.png`
- **Route:** `/jobbdag/[id]` · **Component:** `JobbdagScreen`
- **Change:** Re-skin
- **Tweaks / states:** `rolle` (enum: Oppdragsgiver, Hjelper; default "Oppdragsgiver"); `oppmote` (enum: Ikke bekreftet, Ikke bekreftet, varslet, Bekreftet, På vei, Framme; default "På vei")
- **Links to:** Avtale, Chat, Fullforing, TryggeKontakter, Uteblitt
- **Sheets / dialogs:** Trygg tur · Verktøy · Si fra at du er framme
- **Headings:** Trygg tur · Verktøy · Si fra at du er framme
- **Interactive elements:** 30 buttons, 9 links (every handler is in the file's `renderVals()`)


## Etter jobben

### Fullforing — Fullført
- **File:** `screens/Fullforing.dc.html` · screenshot `screenshots/Fullforing.png`
- **Route:** `/fullfor/[id]` · **Component:** `CompletionScreen`
- **Change:** Re-skin
- **Tweaks / states:** `confirmations` (enum: ingen, den andre, bare meg, begge; default "den andre"); `role` (enum: oppdragsgiver, hjelper; default "oppdragsgiver")
- **Links to:** Avtale, Chat, Jobbdag, Rapporter, Uteblitt, Vurdering
- **Sheets / dialogs:** Avtalt sum · Noe er ikke i orden? · Flere valg · Send takkekort
- **Headings:** Er jobben gjort? · Jobben er fullført · Avtalt sum · Noe er ikke i orden?
- **Interactive elements:** 18 buttons, 9 links (every handler is in the file's `renderVals()`)

### Vurdering — Vurdering
- **File:** `screens/Vurdering.dc.html` · screenshot `screenshots/Vurdering.png` · full `screenshots/full/Vurdering.png`
- **Route:** `/vurder/[id]` · **Component:** `ReviewScreen`
- **Change:** Re-skin
- **Tweaks / states:** `variant` (enum: vanlig, påkrevd, allerede vurdert, ungdomskonto; default "vanlig"); `role` (enum: oppdragsgiver, hjelper; default "oppdragsgiver")
- **Links to:** Fullforing, MineAvtaler
- **Sheets / dialogs:** Del at jobben er gjort
- **Headings:** Hvordan gikk det? · Takk! · Slik vises den · Del at jobben er gjort
- **Interactive elements:** 9 buttons, 3 links (every handler is in the file's `renderVals()`)

### Uteblitt — Noe gikk galt
- **File:** `screens/Uteblitt.dc.html` · screenshot `screenshots/Uteblitt.png`
- **Route:** `/uteblitt/[id]` · **Component:** NoShowScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `variant` (enum: jeg melder fra, venter på meg, forklart av meg, teller, fjernet; default "jeg melder fra")
- **Links to:** Chat, Hjelp, Hjem, Oppdragsdetaljer, Rapporter, TilbudDetaljer
- **Sheets / dialogs:** Få hjelp · Slik teller det
- **Headings:** Hva skjedde? · Avtalen er avlyst · Kom ikke · Dette skjer nå · Kan hjelpe i dag · Din forklaring · Få hjelp · Slik teller det
- **Interactive elements:** 12 buttons, 9 links (every handler is in the file's `renderVals()`)

### MineAvtaler — Mine avtaler
- **File:** `screens/MineAvtaler.dc.html` · screenshot `screenshots/MineAvtaler.png`
- **Route:** `/avtaler` · **Component:** `MineAvtalerScreen`
- **Change:** Re-skin
- **Tweaks / states:** `tilstand` (enum: Innhold, Tom, Laster, Feil; default "Innhold")
- **Links to:** AretDitt, Avtale, AvtaltSum, Fullforing, Hjem, Jobbdag, Meg, Vurdering
- **Sheets / dialogs:** Kalender
- **Headings:** Noe gikk galt · Kalender
- **Interactive elements:** 10 buttons, 10 links (every handler is in the file's `renderVals()`)

### AvtaltSum — Avtalt sum i år
- **File:** `screens/AvtaltSum.dc.html` · screenshot `screenshots/AvtaltSum.png`
- **Route:** `/avtalt-sum` · **Component:** AvtaltSumScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `tilstand` (enum: Innhold, Tom, Laster, Feil; default "Innhold")
- **Links to:** Hjem, MineAvtaler
- **External:** https://www.skatteetaten.no
- **Sheets / dialogs:** Om tallene
- **Headings:** Noe gikk galt · Per oppdragsgiver · Om tallene
- **Interactive elements:** 6 buttons, 3 links (every handler is in the file's `renderVals()`)

### AretDitt — Året ditt
- **File:** `screens/AretDitt.dc.html` · screenshot `screenshots/AretDitt.png`
- **Route:** `/aret-ditt` · **Component:** AretDittScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `tilstand` (enum: kort, laster, tomt, feil; default "kort")
- **Links to:** Hjem, Meg
- **Headings:** Året ditt kommer · Noe gikk galt
- **Interactive elements:** 6 buttons, 3 links (every handler is in the file's `renderVals()`)


## Meldinger

### Meldinger — Meldinger
- **File:** `screens/Meldinger.dc.html` · screenshot `screenshots/Meldinger.png` · full `screenshots/full/Meldinger.png`
- **Route:** `/(tabs)/innboks` · **Component:** `InnboksScreen`
- **Change:** Re-skin + rename tab label to «Meldinger». Stories row of contacts, filter chips, Arkivert
- **Tweaks / states:** `screenState` (enum: normal, laster, feil, tom; default "normal")
- **Links to:** ArrangementChat, Chat, Fellesskap, Hjem, LeggUtValg, Meg, MinNabo, Rapporter, Sammenlign, StartSamtale
- **Sheets / dialogs:** Meldinger
- **Headings:** Meldinger · Arkivert · Samtaler · Ingen forbindelse · Ingen treff · Mapper · Innstillinger
- **Interactive elements:** 51 buttons, 24 links (every handler is in the file's `renderVals()`)

### Chat — Samtale
- **File:** `screens/Chat.dc.html` · screenshot `screenshots/Chat.png` · full `screenshots/full/Chat.png`
- **Route:** `/chat/[id]` · **Component:** `ChatScreen` + components/chat/* (see route file)
- **Change:** Re-skin (Messenger style)
- **Tweaks / states:** `tilbud` (enum: venter, godtatt; default "venter"); `note` (enum: ingen, ny nabo, borte, ungdom, spør igjen; default "ingen"); `screenState` (enum: normal, laster, feil; default "normal")
- **Links to:** Avtale, Jobbdag, Meldinger, Oppdragsdetaljer, Profil, Rapporter, Sikkerhet
- **Sheets / dialogs:** Bilde · Del · Foreslå tid · Send senere · Del et oppdrag · Søk i samtalen · Bilder og filer · Endre meldingen
- **Headings:** Ingen forbindelse · Jonas Lie · Del · Foreslå tid · Send senere · Del et oppdrag · Søk i samtalen · Bilder og filer · Endre meldingen
- **Interactive elements:** 56 buttons, 10 links (every handler is in the file's `renderVals()`)

### MinNabo — MinNabo-tråd
- **File:** `screens/MinNabo.dc.html` · screenshot `screenshots/MinNabo.png` · full `screenshots/full/MinNabo.png`
- **Route:** `/minnabo` · **Component:** MinNaboChannelScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `tilstand` (enum: meldinger, laster, feil, tom; default "meldinger"); `ungdom` (boolean; default false)
- **Links to:** Hjelp, Meldinger, Sikkerhet
- **Headings:** MinNabo · Ingen forbindelse
- **Interactive elements:** 4 buttons, 5 links (every handler is in the file's `renderVals()`)

### ArrangementChat — Gruppechat
- **File:** `screens/ArrangementChat.dc.html` · screenshot `screenshots/ArrangementChat.png`
- **Route:** `/arrangement/[id]` · **Component:** `EventChatScreen`
- **Change:** Re-skin
- **Tweaks / states:** `tilgang` (enum: åpen, ikke svart, stengt, ungdom; default "åpen")
- **Links to:** Meldinger, Oppslagstavle, Rapporter
- **Sheets / dialogs:** Om gruppen · Dugnad: skøytebane
- **Headings:** Dugnad: skøytebane
- **Interactive elements:** 9 buttons, 6 links (every handler is in the file's `renderVals()`)


## Legg ut

### LeggUtValg — Hva vil du legge ut?
- **File:** `screens/LeggUtValg.dc.html` · screenshot `screenshots/LeggUtValg.png` · full `screenshots/full/LeggUtValg.png`
- **Route:** `+ tab (sheet)` · **Component:** legg-ut choice sheet
- **Change:** Re-skin: «Hva vil du legge ut?» sheet
- **Tweaks / states:** `ungdom` (boolean; default false)
- **Links to:** Fellesskap, Hjem, LeggUt, LeggUtTilbyr, Meg, Meldinger, UngHjem, UngProfil
- **Headings:** God morgen, Mari · Nye i nærheten · Hva vil du legge ut? · Slik fungerer det
- **Interactive elements:** 6 buttons, 12 links (every handler is in the file's `renderVals()`)

### LeggUt — Legg ut oppdrag (veiviser)
- **File:** `screens/LeggUt.dc.html` · screenshot `screenshots/LeggUt.png` · full `screenshots/full/LeggUt.png`
- **Route:** `/legg-ut (+ /legg-ut/forhandsvisning)` · **Component:** `LeggUtWizard` + `PreviewScreen`
- **Change:** Re-skin; live preview card on top of every step
- **Tweaks / states:** `rediger` (boolean; default false)
- **Links to:** Hjem, Oppdragsdetaljer
- **Sheets / dialogs:** Bilder · Detaljer · Varighet og dato · Praktisk på stedet · Forhåndsvisning av detaljsiden · Skjul deler av bildet · Alle kategorier · Finn område
- **Headings:** Hva skal gjøres? · Beskriv oppdraget · Når passer det? · Hvor er jobben? · Hva vil du betale? · Ser alt riktig ut? · Alle kategorier · Bilder · Detaljer · Varighet og dato · Praktisk på stedet · Finn område
- **Interactive elements:** 78 buttons, 4 links (every handler is in the file's `renderVals()`)

### LeggUtTilbyr — Tilby hjelp (veiviser)
- **File:** `screens/LeggUtTilbyr.dc.html` · screenshot `screenshots/LeggUtTilbyr.png` · full `screenshots/full/LeggUtTilbyr.png`
- **Route:** `/legg-ut/tilbyr` · **Component:** OfferWizard (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `rediger` (boolean; default false)
- **Links to:** TjenesteDetaljer
- **Sheets / dialogs:** Bilder · Erfaring og utstyr · Tidspunkt · Alle kategorier · Finn område
- **Headings:** Hva hjelper du med? · Fortell om hjelpen · Hva tar du? · Når og hvor? · Ser alt riktig ut? · Alle kategorier · Bilder · Erfaring og utstyr · Finn område · Tidspunkt
- **Interactive elements:** 53 buttons, 2 links (every handler is in the file's `renderVals()`)

### Publisert — Publisert
- **File:** `screens/Publisert.dc.html` · screenshot `screenshots/Publisert.png` · full `screenshots/full/Publisert.png`
- **Route:** `/legg-ut/publisert` · **Component:** `PublishedScreen`
- **Change:** Re-skin
- **Tweaks / states:** `type` (enum: oppdrag, tilbud; default "oppdrag"); `kind` (None; default null); `listing` (None; default null)
- **Links to:** Hjem, MineOppforinger, Oppdragsdetaljer, Oppslagstavle, TjenesteDetaljer
- **Headings:** Hva skjer nå?
- **Interactive elements:** 7 buttons, 7 links (every handler is in the file's `renderVals()`)


## Meg

### Meg — Meg
- **File:** `screens/Meg.dc.html` · screenshot `screenshots/Meg.png` · full `screenshots/full/Meg.png`
- **Route:** `NEW /(tabs)/meg` · **Component:** new MegScreen (replaces MenySheet)
- **Change:** New tab replacing the Meny sheet: same rows and switches as MenySheet
- **Tweaks / states:** `tilbyrHjelp` (boolean; default true); `folgerUngdom` (boolean; default false)
- **Links to:** AretDitt, AvtaltSum, Blokkerte, EnkelVisning, Fellesskap, Foresatt, Hjelp, Hjem, Husstand, Innstillinger, Lagrede, LeggUtValg, LoggInn, Meldinger, MineAvtaler, MineOppforinger, Personvern, Profil, RedigerProfil, Sikkerhet, TryggeKontakter, Utlan, Varsler, Varslinger, Verifisering, Vilkar
- **Headings:** Meg · Hjem og naboer · Tillit og trygghet · Innstillinger · Logge ut?
- **Interactive elements:** 6 buttons, 27 links (every handler is in the file's `renderVals()`)

### MineOppforinger — Mine oppføringer
- **File:** `screens/MineOppforinger.dc.html` · screenshot `screenshots/MineOppforinger.png` · full `screenshots/full/MineOppforinger.png`
- **Route:** `/mine` · **Component:** `MyListingsScreen`
- **Change:** Re-skin
- **Tweaks / states:** `ungdomskonto` (boolean; default false)
- **Links to:** Meg
- **Sheets / dialogs:** Vis
- **Headings:** Vis
- **Interactive elements:** 15 buttons, 7 links (every handler is in the file's `renderVals()`)

### Lagrede — Lagrede
- **File:** `screens/Lagrede.dc.html` · screenshot `screenshots/Lagrede.png` · full `screenshots/full/Lagrede.png`
- **Route:** `/lagrede` · **Component:** `SavedScreen`
- **Change:** Re-skin
- **Tweaks / states:** `tom` (boolean; default false)
- **Links to:** Hjem, Meg, Profil, Sok
- **Sheets / dialogs:** Vis
- **Headings:** Ingen lagrede søk · Du følger ingen ennå · Vis
- **Interactive elements:** 11 buttons, 8 links (every handler is in the file's `renderVals()`)

### RedigerProfil — Rediger profil
- **File:** `screens/RedigerProfil.dc.html` · screenshot `screenshots/RedigerProfil.png` · full `screenshots/full/RedigerProfil.png`
- **Route:** `/profil/rediger` · **Component:** `EditProfileScreen`
- **Change:** Re-skin
- **Links to:** Meg, Profil
- **Sheets / dialogs:** Profilbilde · Hvor bor du? · Mer om deg · Hjemmenotater · Portefølje
- **Headings:** Profilbilde · Hvor bor du? · Mer om deg · Hjemmenotater · Portefølje · Legg til
- **Interactive elements:** 34 buttons, 2 links (every handler is in the file's `renderVals()`)

### Husstand — Husstand
- **File:** `screens/Husstand.dc.html` · screenshot `screenshots/Husstand.png`
- **Route:** `/husstand` · **Component:** HouseholdScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `variant` (enum: ikke koblet, kode laget, sammen, ungdom, laster, feil; default "ikke koblet")
- **Links to:** Meg, MineAvtaler, Oppdragsdetaljer, Profil
- **Sheets / dialogs:** Slik fungerer det · Skriv inn koden
- **Headings:** Husstand er for voksne · Noe gikk galt · Medlemmer · Hvem kommer når · Emma sine oppdrag · Slik fungerer det · Skriv inn koden · Gå ut av husstanden?
- **Interactive elements:** 18 buttons, 7 links (every handler is in the file's `renderVals()`)


## Fellesskap

### Fellesskap — Fellesskap
- **File:** `screens/Fellesskap.dc.html` · screenshot `screenshots/Fellesskap.png` · full `screenshots/full/Fellesskap.png`
- **Route:** `/(tabs)/fellesskap (+ /fellesskap-ung)` · **Component:** `FellesskapScreen`
- **Change:** Re-skin + new partner section (Hovedpartner rail + helter/støttespillere row) and «Partnere» shortcut
- **Tweaks / states:** `harNabolag` (boolean; default true); `farevarsel` (boolean; default true)
- **Links to:** ArrangementChat, FellesskapSok, Foreninger, Hjem, LeggUt, LeggUtValg, Meg, Meldinger, Nabolag, Naboskap, Oppslagstavle, Partner, Partnere, Prosjekter, Rapporter, Sesongsjekk, UkasBilde, Utlan, Varsler
- **External:** https://minnaboapp.no
- **Sheets / dialogs:** Vis innlegg fra · Snø i Innlandet · Nytt innlegg · Kommentarer · Lokale partnere · Støtte til lag · Nye skøyter til nybegynnergruppa · Denne uka
- **Headings:** Fellesskap · Lokale partnere · Nytt i nabolaget · Vis innlegg fra · Snø i Innlandet · Nytt innlegg · Kommentarer · Støtte til lag · Nye skøyter til nybegynnergruppa
- **Interactive elements:** 46 buttons, 34 links (every handler is in the file's `renderVals()`)

### Partnere — Lokale partnere
- **File:** `screens/Partnere.dc.html` · screenshot `screenshots/Partnere.png` · full `screenshots/full/Partnere.png`
- **Route:** `NEW /partnere` · **Component:** new PartnersScreen
- **Change:** New: directory of all partners by tier, category filter, business sheet with «Takk», «Bli partner» box
- **Links to:** Fellesskap, Foreninger, Hjem, LeggUtValg, Meg, Meldinger, Partner
- **External:** https://minnaboapp.no
- **Sheets / dialogs:** Slik fungerer partnere
- **Headings:** Hovedpartnere · Lokale helter · Lokale støttespillere · Driver du en bedrift? · Slik fungerer partnere
- **Interactive elements:** 11 buttons, 10 links (every handler is in the file's `renderVals()`)

### Oppslagstavle — Oppslagstavla
- **File:** `screens/Oppslagstavle.dc.html` · screenshot `screenshots/Oppslagstavle.png` · full `screenshots/full/Oppslagstavle.png`
- **Route:** `/oppslagstavle` · **Component:** `NoticeboardScreen`
- **Change:** Re-skin
- **Links to:** ArrangementChat, Fellesskap, Foreninger, Kart, Naboskap, Prosjekter, Rapporter, Sesongsjekk, UkasBilde, Utlan
- **Sheets / dialogs:** Svar · Mer · Tips en bedrift
- **Headings:** Ingen oppslag her ennå · Svar · Fjerne oppslaget? · Tips en bedrift
- **Interactive elements:** 70 buttons, 15 links (every handler is in the file's `renderVals()`)

### Utlan — Utlån
- **File:** `screens/Utlan.dc.html` · screenshot `screenshots/Utlan.png` · full `screenshots/full/Utlan.png`
- **Route:** `/utlan` · **Component:** `LendScreen`
- **Change:** Re-skin
- **Tweaks / states:** `startfane` (enum: Lån, Mine ting, Forespørsler; default "Lån"); `liste` (enum: ting, laster, feil, tom; default "ting"); `ungdom` (boolean; default false)
- **Links to:** Chat, Fellesskap, Profil
- **Headings:** Utlån Lillehammer · Noe gikk galt · Ingen forespørsler ennå · Forespørselen er sendt
- **Interactive elements:** 45 buttons, 4 links (every handler is in the file's `renderVals()`)

### FellesskapSok — Søk i Fellesskap
- **File:** `screens/FellesskapSok.dc.html` · screenshot `screenshots/FellesskapSok.png`
- **Route:** `/fellesskap-sok` · **Component:** FellesskapSearchScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `visning` (enum: treff, tomt, ingen treff; default "treff")
- **Links to:** Fellesskap, Oppslagstavle
- **Headings:** Søk i Fellesskap · Nylige søk · Populært i Lillehammer
- **Interactive elements:** 8 buttons, 3 links (every handler is in the file's `renderVals()`)

### Nabolag — Nabolaget
- **File:** `screens/Nabolag.dc.html` · screenshot `screenshots/Nabolag.png` · full `screenshots/full/Nabolag.png`
- **Route:** `/nabolag` · **Component:** `NeighbourhoodScreen`
- **Change:** Re-skin
- **Tweaks / states:** `medlem` (boolean; default true)
- **Links to:** Fellesskap, Meg, NabolagInfo, Oppslagstavle, Personvern, Profil, Rapporter, SeAlle
- **Sheets / dialogs:** Medlemskap
- **Headings:** Velg nabolag · Bare for medlemmer
- **Interactive elements:** 18 buttons, 11 links (every handler is in the file's `renderVals()`)

### NabolagInfo — Om nabolaget
- **File:** `screens/NabolagInfo.dc.html` · screenshot `screenshots/NabolagInfo.png` · full `screenshots/full/NabolagInfo.png`
- **Route:** `/nabolag-info/[id]` · **Component:** NeighbourhoodInfoScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `vert` (boolean; default false); `nyeNaboer` (boolean; default true)
- **Links to:** Fellesskap, Hjem, LeggUtValg, Meg, Meldinger, Oppslagstavle
- **Sheets / dialogs:** Om området · Verter · Presenter deg
- **Headings:** Nordre Ål · Husregler · Nye naboer · Om området · Verter · Presenter deg
- **Interactive elements:** 16 buttons, 8 links (every handler is in the file's `renderVals()`)

### Foreninger — Lag og foreninger
- **File:** `screens/Foreninger.dc.html` · screenshot `screenshots/Foreninger.png` · full `screenshots/full/Foreninger.png`
- **Route:** `/foreninger` · **Component:** ClubsScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `visning` (enum: lag, fra søk, tom; default "lag")
- **Links to:** Fellesskap, FellesskapSok, Hjem, LeggUtValg, Meg, Meldinger, Oppslagstavle
- **Sheets / dialogs:** Neste utbetaling · Tips om et lag
- **Headings:** Lag og foreninger · Neste utbetaling · Tips om et lag
- **Interactive elements:** 19 buttons, 8 links (every handler is in the file's `renderVals()`)

### Prosjekter — Prosjekter
- **File:** `screens/Prosjekter.dc.html` · screenshot `screenshots/Prosjekter.png` · full `screenshots/full/Prosjekter.png`
- **Route:** `/prosjekter` · **Component:** ProjectsScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `visning` (enum: prosjekter, fra søk, tom; default "prosjekter")
- **Links to:** Fellesskap, Hjem, LeggUtValg, Meg, Meldinger
- **Sheets / dialogs:** Start et prosjekt
- **Headings:** Prosjekter · Start et prosjekt · Slette prosjektet?
- **Interactive elements:** 21 buttons, 6 links (every handler is in the file's `renderVals()`)

### UkasBilde — Ukas bilde
- **File:** `screens/UkasBilde.dc.html` · screenshot `screenshots/UkasBilde.png` · full `screenshots/full/UkasBilde.png`
- **Route:** `/ukas-bilde` · **Component:** PhotoOfWeekScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `tom` (boolean; default false)
- **Links to:** Fellesskap, Hjem, LeggUtValg, Meg, Meldinger, Rapporter
- **Sheets / dialogs:** Slik fungerer det · Send inn bilde
- **Headings:** Ukas bilde · Denne uka · Ingen bilder denne uka · Slik fungerer det · Send inn bilde
- **Interactive elements:** 19 buttons, 7 links (every handler is in the file's `renderVals()`)

### Naboskap — Naboskap
- **File:** `screens/Naboskap.dc.html` · screenshot `screenshots/Naboskap.png`
- **Route:** `/naboskap` · **Component:** NaboskapScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `ungdom` (boolean; default false); `sprakvenn` (enum: ikke påmeldt, venter, paret; default "ikke påmeldt")
- **Links to:** Fellesskap, Hjem, LeggUtValg, Meg, Meldinger, MinNabo
- **Sheets / dialogs:** Slik fungerer det
- **Headings:** Bli kjent med en nabo · Slik fungerer det
- **Interactive elements:** 11 buttons, 7 links (every handler is in the file's `renderVals()`)

### Sesongsjekk — Sesongsjekk
- **File:** `screens/Sesongsjekk.dc.html` · screenshot `screenshots/Sesongsjekk.png`
- **Route:** `/sesongsjekk` · **Component:** SeasonCheckScreen (see route file)
- **Change:** Re-skin
- **Links to:** Fellesskap, Hjem, LeggUt, LeggUtValg, Meg, Meldinger
- **Headings:** Sesongsjekk
- **Interactive elements:** 2 buttons, 7 links (every handler is in the file's `renderVals()`)


## Tillit og trygghet

### Verifisering — Verifisering
- **File:** `screens/Verifisering.dc.html` · screenshot `screenshots/Verifisering.png` · full `screenshots/full/Verifisering.png`
- **Route:** `/verifisering` · **Component:** `VerifiseringssenterScreen`
- **Change:** Re-skin
- **Tweaks / states:** `epostBekreftet` (boolean; default true)
- **Links to:** Fellesskap, Hjem, LeggUtValg, Meg, Meldinger, Profil, Rapporter, RedigerProfil
- **Sheets / dialogs:** Slik ser naboene deg · Slik fungerer vurderinger · Bygg tillit · Dine vurderinger
- **Headings:** Dette er sjekket · Vurderinger · Slik ser naboene deg · Slik fungerer vurderinger · Bygg tillit · Dine vurderinger
- **Interactive elements:** 14 buttons, 11 links (every handler is in the file's `renderVals()`)

### Sikkerhet — Trygghetssenter
- **File:** `screens/Sikkerhet.dc.html` · screenshot `screenshots/Sikkerhet.png` · full `screenshots/full/Sikkerhet.png`
- **Route:** `/sikkerhet` · **Component:** `SikkerhetScreen`
- **Change:** Re-skin
- **Tweaks / states:** `tryggTur` (enum: Ikke startet, Aktiv, Tiden har gått ut; default "Ikke startet"); `faceId` (boolean; default true); `mineRapporter` (boolean; default true); `ristMeldFra` (boolean; default false)
- **Links to:** Avtale, Blokkerte, Fellesskap, Hjem, Innstillinger, LeggUtValg, Meg, Meldinger, Personvern, Rapporter, TryggeKontakter
- **Sheets / dialogs:** Om Trygg tur · Nødnumre · Mer · Mine rapporter · Meld fra om et problem
- **Headings:** Trygghetssenter · Trygg tur · Tips for trygge avtaler · Om Trygg tur · Nødnumre · Mer · Mine rapporter · Meld fra om et problem
- **Interactive elements:** 22 buttons, 19 links (every handler is in the file's `renderVals()`)

### Rapporter — Rapporter
- **File:** `screens/Rapporter.dc.html` · screenshot `screenshots/Rapporter.png`
- **Route:** `/rapporter` · **Component:** `RapporterScreen`
- **Change:** Re-skin
- **Tweaks / states:** `fra` (enum: Sikkerhet (generell), Oppføring, Profil, Tilbud, Melding, Vurdering; default "Oppføring")
- **Links to:** Blokkerte, Meg, Sikkerhet
- **Headings:** Hva gjelder det? · Hva er galt? · Fortell litt mer · Takk, vi ser på det
- **Interactive elements:** 7 buttons, 5 links (every handler is in the file's `renderVals()`)

### TryggeKontakter — Trygge kontakter
- **File:** `screens/TryggeKontakter.dc.html` · screenshot `screenshots/TryggeKontakter.png`
- **Route:** `/trygge-kontakter` · **Component:** `TrustedContactsScreen`
- **Change:** Re-skin
- **Tweaks / states:** `kontakter` (enum: To kontakter, Ingen, Fullt (5); default "To kontakter")
- **Links to:** Fellesskap, Hjem, LeggUtValg, Meg, Meldinger, Sikkerhet
- **Sheets / dialogs:** Om trygge kontakter · Ny trygg kontakt
- **Headings:** Trygge kontakter · Om trygge kontakter · Ny trygg kontakt
- **Interactive elements:** 11 buttons, 7 links (every handler is in the file's `renderVals()`)

### Blokkerte — Blokkerte
- **File:** `screens/Blokkerte.dc.html` · screenshot `screenshots/Blokkerte.png`
- **Route:** `/blokkerte` · **Component:** `BlockedListScreen`
- **Change:** Re-skin
- **Tweaks / states:** `tilstand` (enum: liste, tom, laster, feil; default "liste")
- **Links to:** Fellesskap, Hjem, LeggUtValg, Meg, Meldinger, Sikkerhet
- **Headings:** Blokkerte · Noe gikk galt · Du har ikke blokkert noen
- **Interactive elements:** 6 buttons, 7 links (every handler is in the file's `renderVals()`)

### Personvern — Personvern
- **File:** `screens/Personvern.dc.html` · screenshot `screenshots/Personvern.png` · full `screenshots/full/Personvern.png`
- **Route:** `/personvern` · **Component:** `PersonvernScreen`
- **Change:** Re-skin
- **Links to:** Fellesskap, Hjem, LeggUtValg, Meg, Meldinger, SlettKonto, Vilkar
- **Sheets / dialogs:** Slik ser andre deg · Samtykkelogg · Hvor lenge lagrer vi data?
- **Headings:** Personvern · Dine valg · Dine data · Slik ser andre deg · Samtykkelogg · Hvor lenge lagrer vi data?
- **Interactive elements:** 14 buttons, 8 links (every handler is in the file's `renderVals()`)


## Innstillinger og hjelp

### Innstillinger — Innstillinger
- **File:** `screens/Innstillinger.dc.html` · screenshot `screenshots/Innstillinger.png` · full `screenshots/full/Innstillinger.png`
- **Route:** `/innstillinger` · **Component:** `SettingsScreen`
- **Change:** Re-skin
- **Links to:** EnkelVisning, Hjelp, LoggInn, Meg, Personvern, RedigerProfil, Sikkerhet, SlettKonto, Varslinger, Verifisering, Vilkar
- **Sheets / dialogs:** Tekststørrelse · Feriemodus · Foresatt · Hvor vil du se oppdrag?
- **Headings:** Konto · Varsler · Visning · Mer · Personvern og hjelp · Tekststørrelse · Feriemodus · Foresatt · Hvor vil du se oppdrag? · Logge ut? · Logge ut overalt?
- **Interactive elements:** 33 buttons, 13 links (every handler is in the file's `renderVals()`)

### Varslinger — Varslinger
- **File:** `screens/Varslinger.dc.html` · screenshot `screenshots/Varslinger.png`
- **Route:** `/varslinger` · **Component:** `NotificationPrefsScreen`
- **Change:** Re-skin
- **Links to:** Innstillinger
- **Sheets / dialogs:** Stille timer
- **Headings:** Hva vil du høre om? · Når · Stille timer
- **Interactive elements:** 17 buttons, 1 links (every handler is in the file's `renderVals()`)

### Vilkar — Vilkår
- **File:** `screens/Vilkar.dc.html` · screenshot `screenshots/Vilkar.png` · full `screenshots/full/Vilkar.png`
- **Route:** `/vilkar` · **Component:** `VilkarScreen`
- **Change:** Re-skin
- **Links to:** Innstillinger, Personvern
- **Sheets / dialogs:** Innhold
- **Headings:** Vilkår for bruk · Kort fortalt · Innhold · 1 Om tjenesten · 2 Konto og innlogging med Vipps · 3 Ungdomskonto under 18 · 4 Oppdrag og tilbud · 5 Pris og betaling · 6 Vurderinger · 7 Forbudt innhold · 8 Moderering og utestengelse · 9 Partnere og synlighet · 10 Ansvar · 11 Endringer
- **Interactive elements:** 4 buttons, 5 links (every handler is in the file's `renderVals()`)

### SlettKonto — Slett konto
- **File:** `screens/SlettKonto.dc.html` · screenshot `screenshots/SlettKonto.png`
- **Route:** `/slett-konto` · **Component:** `DeleteAccountScreen`
- **Change:** Re-skin
- **Tweaks / states:** `activeAgreements` (int; default 1); `deleteFails` (boolean; default false)
- **Links to:** Avtale, Chat, Innstillinger, LoggInn, Personvern
- **Headings:** Dette blir slettet · Før du går · Bekreft sletting · Kontoen er slettet · Hvorfor sletter du?
- **Interactive elements:** 4 buttons, 7 links (every handler is in the file's `renderVals()`)

### Hjelp — Hjelp
- **File:** `screens/Hjelp.dc.html` · screenshot `screenshots/Hjelp.png` · full `screenshots/full/Hjelp.png`
- **Route:** `/hjelp` · **Component:** HelpScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `youth` (boolean; default false)
- **Links to:** Meg, MinNabo, Personvern, Sikkerhet, Vilkar
- **Headings:** Emner · Fant du ikke svaret?
- **Interactive elements:** 5 buttons, 5 links (every handler is in the file's `renderVals()`)

### Bedrift — For bedrifter (skjult i appen)
- **File:** `screens/Bedrift.dc.html` · screenshot `screenshots/Bedrift.png`
- **Route:** `/bedrift` · **Component:** `BedriftRegistreringScreen`
- **Change:** Re-skin (still behind businessRegistration flag)
- **Tweaks / states:** `registration` (enum: ingen (som i appen nå), venter, verifisert, avvist; default "ingen (som i appen nå)")
- **Links to:** Innstillinger
- **Headings:** Registrer bedriften
- **Interactive elements:** 2 buttons, 2 links (every handler is in the file's `renderVals()`)


## Ungdom

### Ungdomskonto — Ungdomskonto
- **File:** `screens/Ungdomskonto.dc.html` · screenshot `screenshots/Ungdomskonto.png` · full `screenshots/full/Ungdomskonto.png`
- **Route:** `/ungdomskonto` · **Component:** `YouthAccountScreen`
- **Change:** Re-skin
- **Links to:** LoggInn, Personvern, UngHjem, Vilkar
- **Sheets / dialogs:** Om ungdomskonto · Slik fungerer koden
- **Headings:** Hei, Emil · Godta vilkårene · Kontoen er klar · Du kan · Låst til 18 · Om ungdomskonto · Slik fungerer koden
- **Interactive elements:** 14 buttons, 6 links (every handler is in the file's `renderVals()`)

### UngHjem — Ungdom – hjem
- **File:** `screens/UngHjem.dc.html` · screenshot `screenshots/UngHjem.png` · full `screenshots/full/UngHjem.png`
- **Route:** `/ung` · **Component:** `YouthAppScreen (home tab)`
- **Change:** Re-skin
- **Tweaks / states:** `state` (enum: oppdrag, laster; default "oppdrag")
- **Links to:** Fellesskap, Lagrede, LeggUtTilbyr, Meldinger, Oppdragsdetaljer, SeAlle, Sok, UngMineTilbud, UngProfil, Varsler
- **Sheets / dialogs:** Låst til 18 · Hvor vil du se oppdrag?
- **Headings:** God morgen, Emil · Oppdrag nær deg · Låst til 18 · Hvor vil du se oppdrag?
- **Interactive elements:** 11 buttons, 13 links (every handler is in the file's `renderVals()`)

### UngMineTilbud — Ungdom – mine tilbud
- **File:** `screens/UngMineTilbud.dc.html` · screenshot `screenshots/UngMineTilbud.png`
- **Route:** `/ung (Mine tilbud)` · **Component:** `YouthAppScreen (offers)`
- **Change:** Re-skin
- **Tweaks / states:** `empty` (boolean; default false)
- **Links to:** Chat, Fullforing, LeggUtTilbyr, Oppdragsdetaljer, TjenesteDetaljer, UngHjem
- **Sheets / dialogs:** Slik fungerer tilbud
- **Headings:** Ingen tilbud ennå · Ingen tilbud her · Du tilbyr ingenting ennå · Slik fungerer tilbud
- **Interactive elements:** 16 buttons, 10 links (every handler is in the file's `renderVals()`)

### UngProfil — Ungdom – meg
- **File:** `screens/UngProfil.dc.html` · screenshot `screenshots/UngProfil.png` · full `screenshots/full/UngProfil.png`
- **Route:** `/ung (Meg)` · **Component:** `YouthAppScreen (profile)`
- **Change:** Re-skin
- **Tweaks / states:** `guardianLinked` (boolean; default true)
- **Links to:** Fellesskap, Innstillinger, Lagrede, LeggUtTilbyr, Main, Meldinger, Personvern, Sikkerhet, UngHjem, UngMineTilbud, Utlan
- **Sheets / dialogs:** Låst til 18 · Vurderinger · Profilbilde · Foresatt
- **Headings:** Meg · Emil Bakken · Mitt · Trygghet · Låst til 18 · Vurderinger · Profilbilde · Foresatt
- **Interactive elements:** 15 buttons, 13 links (every handler is in the file's `renderVals()`)

### Foresatt — Foresatt
- **File:** `screens/Foresatt.dc.html` · screenshot `screenshots/Foresatt.png`
- **Route:** `/foresatt` · **Component:** GuardianScreen (see route file)
- **Change:** Re-skin
- **Tweaks / states:** `state` (enum: liste, laster, tom, feil; default "liste"); `trip` (enum: på tur, sen, sjekket inn, ingen; default "på tur")
- **Links to:** Meg
- **Sheets / dialogs:** Koble til en ungdom · Hva ser du?
- **Headings:** Noe gikk galt · Du følger ingen ennå · Koble til en ungdom · Hva ser du?
- **Interactive elements:** 12 buttons, 1 links (every handler is in the file's `renderVals()`)


## Designsystem

### Komponenter — Komponenter
- **File:** `screens/Komponenter.dc.html` · screenshot `screenshots/Komponenter.png`
- **Route:** `– reference` · **Component:** src/components/ui/*
- **Change:** Design system board
- **Links to:** Chat, Fellesskap, Hjem, Lagrede, LeggUtValg, Meg, Meldinger, MineAvtaler, MineOppforinger, Naboskap, Oppdragsdetaljer, SeAlle, Sok
- **Headings:** Stille · Farger --ink · --lime · Typografi Bricolage · Figtree · Knapper .b · .ib · Merknader .note · .paynote · .toast · Søk og valg .search · .seg · .chip · .tabs · Liste .group · .li · Snarveier .quick · .qt · Miniatyrer og avatarer .th · .av · Status .tag · .pill · Samtale .cv · .bub · Innlegg .post · Skjema .inp · .tgl · .opt · Handlingslinje og meny .actionbar · .tabbar
- **Interactive elements:** 25 buttons, 15 links (every handler is in the file's `renderVals()`)

### Tilstander — Tilstander
- **File:** `screens/Tilstander.dc.html` · screenshot `screenshots/Tilstander.png`
- **Route:** `– reference` · **Component:** ScreenState / FallbackScreen / OfflineBanner (see route file)
- **Change:** Loading, empty, error, offline, confirm states
- **Tweaks / states:** `tilstand` (enum: laster, tom, feil, uten nett, sendt; default "laster")
- **Links to:** Chat, Fellesskap, Hjem, LeggUt, LeggUtValg, Meg, Meldinger, Oppdragsdetaljer, SeAlle, Sok
- **Headings:** Tilstander · Nye i nærheten · Ingen oppdrag her ennå · Noe gikk galt · Tilbudet er sendt
- **Interactive elements:** 3 buttons, 12 links (every handler is in the file's `renderVals()`)
