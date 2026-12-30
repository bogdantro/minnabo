# fix-A – decisions (change-log pass: Plurals, All fields, No results, Language lists)

1. **No results in pickers inside a form** · The change log says «Ingen treff på «{søk}»» everywhere, but the boards for the
   Legg ut category picker (Ny-LeggUt, Ny-LeggUtTilbyr and their variants: «Fant ikke «{q}»» + «Velg «Litt av hvert» …»)
   and the Oppsett kommune picker (Ny-Oppsett: «Fant ingen «{q}». Prøv et annet navn.») still show their own line. ·
   Chose: the `.dc.html` wins (CLAUDE.md), so those two pickers keep the board copy; every search screen and list search
   uses «Ingen treff på «{søk}»». · `src/i18n/nbXLeggUt.ts` `notFound`, `src/i18n/nbXStart.ts` `komNone`.
2. **Fields with no visible label, and names the boards make longer** · Search fields, chat inputs and a few add-rows
   (Arrangement «Legg til en oppgave», Jobbdag «Ny oppgave») have only a placeholder; the boards give each its own aria
   name («Søk i meldinger», «Melding», «Ny oppgave»). Bekreft jobben's «Avtalt sum» and Gi tilbud's price use the boards'
   «Avtalt sum i kroner» / «Pris i kroner», and Gi vurdering's «Kommentar · valgfritt» uses «Kommentar» like the board. ·
   Chose: keep the board's name for those; every field with a visible label (`Field`, `text.label` lines) is named
   exactly by it, so the report sheet's textarea is now «Fortell mer (valgfritt)» (the board's aria said «Fortell mer»,
   the change-log rule wins there because the label is one text, like «Kort grunn (valgfritt)»). ·
   `src/components/ui/Field.tsx`, `src/components/listing/Detail27.tsx`, `src/screens/CompletionScreen.tsx`,
   `src/components/GiTilbudSheet.tsx`, `src/screens/ReviewScreen.tsx`.
