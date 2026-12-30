# fix-A – decisions (change-log pass: Plurals, All fields, No results, Language lists)

1. **No results in pickers inside a form** · The change log says «Ingen treff på «{søk}»» everywhere, but the boards for the
   Legg ut category picker (Ny-LeggUt, Ny-LeggUtTilbyr and their variants: «Fant ikke «{q}»» + «Velg «Litt av hvert» …»)
   and the Oppsett kommune picker (Ny-Oppsett: «Fant ingen «{q}». Prøv et annet navn.») still show their own line. ·
   Chose: the `.dc.html` wins (CLAUDE.md), so those two pickers keep the board copy; every search screen and list search
   uses «Ingen treff på «{søk}»». · `src/i18n/nbXLeggUt.ts` `notFound`, `src/i18n/nbXStart.ts` `komNone`.
