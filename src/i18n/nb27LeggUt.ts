// Legg ut 2027: the «Hva vil du legge ut?» sheet (LeggUtChooser), still opened from Mine oppføringer and the
// seasonal row. The final 2027 Legg ut screens use nbXLeggUt.ts.
// Copy exactly as in design/2027/screens/LeggUtValg.dc.html.
const lu27 = {
  // LeggUtValg – the sheet
  valg: {
    title: 'Hva vil du legge ut?',
    needTitle: 'Jeg trenger hjelp',
    needSub: 'Få tilbud fra naboer.',
    offerTitle: 'Jeg kan hjelpe',
    offerSub: 'Naboer tar kontakt med deg.',
    lockedSub: 'Ikke for kontoer under 18 år.',
    how: 'Slik fungerer det',
    steps: ['Beskriv jobben – hva, når og hvor.', 'Naboer i nærheten sender tilbud.', 'Velg ett, og avtal resten i chatten.'],
    privacy: 'Andre ser bare området. Adressen deler du selv når dere er enige.',
    ok: 'Skjønner',
    // the chips that drift through each card (sample tasks, not listings)
    needChips: [
      ['snomaking', 'Måke snø'],
      ['flytting', 'Bære sofa'],
      ['data', 'Datahjelp'],
      ['dyrepass', 'Hundelufting'],
      ['ved', 'Bære inn ved'],
      ['montering', 'Montere skap'],
    ],
    offerChips: [
      ['snomaking', 'Snømåking'],
      ['leksehjelp', 'Leksehjelp'],
      ['dyrepass', 'Hundelufting'],
      ['montering', 'IKEA-montering'],
      ['handling', 'Handling'],
      ['barnevakt', 'Barnevakt'],
    ],
  },
} as const;

export default lu27;
