/**
 * Copy for the final-2027 «Trygghet» and «Innstillinger og hjelp» screens (group G13; design/final-2027/source:
 * Ny-Sikkerhet, Ny-Rapporter, Ny-TryggeKontakter, Ny-Blokkerte, Ny-Personvern, Ny-Verifisering, Ny-Innstillinger,
 * Ny-Varslinger, Ny-Vilkar, Ny-SlettKonto, Ny-Hjelp, Ny-Bedrift). Included in nb.ts as `nb.xTrygg`.
 * Text is copied exactly from the design files.
 */
const first = (name: string) => name.trim().split(/\s+/)[0] || name;

/** ['Ola', 'Nora'] -> 'Ola og Nora'; three or more -> 'Ola, Nora og Kari'. */
export const joinNames = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} og ${names[names.length - 1]}`;

const xTrygg = {
  // --- Ny-Sikkerhet (Trygghetssenter) ---
  sk: {
    title: 'Trygghetssenter',
    lead: 'Verktøy for å møte naboer trygt.',
    mine: 'Mine rapporter',
    tt: {
      title: 'Trygg tur',
      sub: 'Del jobbdagen trygt',
      about: 'Om Trygg tur',
      doneBy: 'Ferdig senest',
      at: (t: string) => `kl. ${t}`,
      // «Ola og Nora får SMS»
      willGet: (names: string[]) => `${joinNames(names.map(first))} får SMS`,
      change: 'Endre',
      changeA11y: 'Endre trygge kontakter',
      noContacts: 'Legg til en trygg kontakt først',
      addContacts: 'Legg til trygge kontakter',
      start: 'Start trygg tur',
      sending: (names: string[]) => `Sender SMS til ${joinNames(names.map(first))} …`,
      // «Ola og Nora vet hvor du er til kl. 15:00»
      live: (names: string[], until: string) => `${joinNames(names.map(first))} vet hvor du er til kl. ${until}`,
      overdue: (until: string) => `Tiden gikk ut kl. ${until}. Er du trygg?`,
      extend: '+1 time',
      safe: 'Jeg er trygg',
      started: 'Trygg tur er startet',
      extended: (until: string) => `Forlenget til kl. ${until}`,
      stopped: 'Trygg tur er avsluttet',
      aboutBody:
        'Start Trygg tur før du drar, så vet noen hvor du er og når du er ferdig. Trykker du ikke «Jeg er trygg» innen tiden, får de trygge kontaktene dine en SMS med omtrentlig sted og hvem du møter.',
      gotIt: 'Skjønner',
    },
    tools: 'Verktøy',
    tiles: {
      report: 'Rapporter noe',
      contacts: 'Trygge kontakter',
      blocked: 'Blokkerte',
      privacy: 'Personvern',
      verify: 'Verifisering',
      lockOff: 'Lås med Face ID',
      lockOn: 'Face ID er på',
    },
    countA11y: (label: string, n: number) => `${label}, ${n}`,
    lockOnToast: 'Appen låses med Face ID',
    lockOffToast: 'Appen låses ikke lenger',
    lockMissing: 'Face ID eller fingeravtrykk er ikke satt opp på denne telefonen.',
    tipsTitle: 'Tips for trygge avtaler',
    tips: [
      { key: 'dag', icon: 'sun', t: 'Møt i dagslys', d: 'Avtal første jobb på dagtid. Da er det lettere å finne fram og se hvem du møter.' },
      { key: 'pay', icon: 'alert', t: 'Ikke betal på forhånd', d: 'Ber noen om forskudd før jobben er gjort, er det et vanlig tegn på svindel.' },
      { key: 'chat', icon: 'msg', t: 'Hold avtalen i chatten', d: 'Da har dere begge pris, tid og innhold samlet. Det gjør det enklere for oss å hjelpe.' },
      { key: 'del', icon: 'route', t: 'Del jobbdagen', d: 'Start Trygg tur før du drar, så vet noen hvor du er og når du er ferdig.' },
      { key: 'mage', icon: 'heart', t: 'Stol på magefølelsen', d: 'Føles noe feil, kan du avlyse. Blokker og rapporter den som presser deg.' },
    ],
    sos: 'Akutt fare? Ring 112',
    sosTitle: 'Nødnumre',
    sosRows: [
      { tel: '112', t: '112 · Politi', s: 'Akutt fare', red: true },
      { tel: '113', t: '113 · Ambulanse', s: 'Akutt sykdom eller skade', red: true },
      { tel: '02800', t: '02800 · Politiet', s: 'Når det ikke haster', red: false },
    ],
    reportStage: { received: 'Mottatt', processing: 'Under behandling', resolved: 'Avgjort' },
    // «Oppføring · 14. des»
    reportSub: (type: string, date: string) => `${type} · ${date}`,
    noReports: 'Du har ikke rapportert noe.',
  },
  // --- Ny-Rapporter ---
  rp: {
    title: 'Rapporter',
    step: (n: number) => `Steg ${n} av 3`,
    close: 'Lukk',
    back: 'Tilbake',
    s1Title: 'Hva gjelder det?',
    s1Sub: 'Den du rapporterer, får ikke vite at det var deg.',
    what: { LISTING: 'En oppføring', MESSAGE: 'En melding', USER: 'En bruker', PROPOSAL: 'Et tilbud', REVIEW: 'En vurdering', COMMENT: 'Et svar på et oppslag' },
    // the line under each choice when we know what is reported
    whatSub: {
      LISTING: (owner: string, place: string) => [`Oppføring av ${owner}`, place].filter(Boolean).join(' · '),
      MESSAGE: (name: string) => `Melding fra ${name}`,
      USER: (verified: boolean) => (verified ? 'Profilen · bekreftet med Vipps' : 'Profilen · ikke verifisert'),
      PROPOSAL: (title: string) => `Tilbud på «${title}»`,
      REVIEW: (name: string) => `Vurdering fra ${name}`,
      COMMENT: (name: string) => `Svar fra ${name}`,
    },
    // a general report (from Trygghetssenter): nothing is picked yet, so the lines say what each choice covers
    generalSub: {
      LISTING: 'Et oppdrag eller «Tilbyr hjelp»',
      MESSAGE: 'Noe noen skrev i en samtale',
      USER: 'En profil',
      PROPOSAL: 'Et tilbud du har fått',
      REVIEW: 'En vurdering av deg',
      COMMENT: 'Et svar på et oppslag',
    },
    s2Title: 'Hva skjedde?',
    reasons: [
      { id: 'scam', t: 'Svindel', d: 'Ber om penger på forhånd' },
      { id: 'harass', t: 'Trakassering', d: 'Truer, presser eller plager' },
      { id: 'fake', t: 'Falsk profil', d: 'Utgir seg for å være en annen' },
      { id: 'bad', t: 'Upassende innhold', d: 'Støtende tekst eller bilder' },
      { id: 'danger', t: 'Farlig oppdrag', d: 'Kan skade noen, eller ulovlig' },
      { id: 'other', t: 'Noe annet', d: 'Noe annet som bryter reglene' },
    ],
    s3Title: 'Fortell litt mer',
    s3Sub: 'Valgfritt, men det hjelper oss.',
    // a general report names no one, so the text is how the moderator finds who or what it is about
    s3SubGeneral: 'Skriv hvem eller hva det gjelder, så vi finner det.',
    txtLabel: 'Hva skjedde?',
    txtPh: 'Hva skjedde? (valgfritt)',
    txtPhGeneral: 'Hva skjedde, og hvem gjelder det?',
    txtErr: 'Skriv minst 10 tegn, så vi vet hvem eller hva det gjelder.',
    shotAdd: 'Legg ved skjermbilde',
    shotBusy: 'Laster opp …',
    shotDone: (n: number) => `${n} skjermbilde lagt ved`,
    shotRemove: 'Fjern skjermbildet',
    sos: 'Er du i akutt fare, ring 112.',
    pickOne: 'Velg ett alternativ.',
    next: 'Neste',
    send: 'Send rapport',
    sending: 'Sender …',
    doneTitle: 'Rapport sendt',
    doneBody: 'Takk! Vi ser på det innen 24 timer og sier fra i appen.',
    doneBlockHint: (name: string) => ` Vil du ikke høre mer fra ${name}, kan du blokkere profilen.`,
    block: (name: string) => `Blokker ${name}`,
    blocked: (name: string) => `${name} er blokkert`,
    done: 'Ferdig',
  },

  // --- Ny-TryggeKontakter ---
  tk: {
    title: 'Trygge kontakter',
    about: 'Om trygge kontakter',
    aboutBody:
      'Når du starter Trygg tur, får kontaktene en SMS med hvem du møter og når du regner med å være ferdig. Trykker du ikke «Jeg er trygg» i tide, får de en ny SMS. De trenger ikke appen.',
    lead: 'De får SMS når du starter Trygg tur.',
    yours: 'Dine kontakter',
    count: (n: number) => (n >= 5 ? 'Fullt (5)' : `${n} av inntil 5`),
    // «Familie · +47 924 11 380»
    sub: (relation: string | undefined, phone: string) => [relation, phone].filter(Boolean).join(' · '),
    removeA11y: (name: string) => `Fjerne ${name}`,
    emptyTitle: 'Ingen trygge kontakter',
    emptyBody: 'Legg til noen du stoler på før du bruker Trygg tur.',
    add: 'Legg til kontakt',
    full: 'Fullt (5)',
    startTrip: 'Start Trygg tur',
    private: 'Bare du ser hvem kontaktene dine er.',
    sheetTitle: 'Ny trygg kontakt',
    name: 'Navn',
    namePh: 'F.eks. Kari Holm',
    phone: 'Mobilnummer',
    phonePh: '8 siffer',
    phoneErr: 'Skriv et norsk mobilnummer med 8 siffer.',
    who: 'Hvem er det?',
    relations: ['Familie', 'Partner', 'Venn', 'Kollega'],
    smsNote: 'Vi sender en SMS så de vet at de er lagt til.',
    sms: 'Hei! Jeg har lagt deg til som trygg kontakt i MinNabo. Du får en SMS når jeg starter «Trygg tur». Du trenger ikke appen.',
    addBtn: 'Legg til',
    added: (first: string) => `${first} er lagt til`,
    removeTitle: (first: string) => `Fjerne ${first}?`,
    removeBody: 'De får ikke lenger SMS når du starter Trygg tur.',
    cancel: 'Avbryt',
    remove: 'Fjern',
    removed: 'Kontakten er fjernet',
  },

  // --- Ny-Blokkerte ---
  bl: {
    title: 'Blokkerte',
    lead: 'De kan ikke se deg eller skrive til deg.',
    // «Gjøvik · blokkert 14. des»
    sub: (place: string, date: string) => [place, date ? `blokkert ${date}` : ''].filter(Boolean).join(' · '),
    unblock: 'Opphev',
    unblockA11y: (name: string) => `Opphev blokkering av ${name}`,
    emptyTitle: 'Du har ikke blokkert noen',
    emptyBody: 'Du kan blokkere fra en profil eller en chat.',
    quiet: 'Vi sier ikke fra når du blokkerer eller opphever.',
    confirmTitle: (name: string) => `Oppheve blokkering av ${name}?`,
    // the same line as Profil › «Oppheve blokkeringen?» (G6)
    confirmBody: (first: string) => `${first} kan se profilen din og skrive til deg igjen.`,
    cancel: 'Avbryt',
    confirm: 'Opphev',
    unblocked: 'Blokkeringen er opphevet',
    undo: 'Angre',
  },

  // --- Ny-Personvern ---
  pv: {
    title: 'Personvern',
    lead: 'Du bestemmer over dataene dine.',
    see: 'Slik ser andre deg',
    seeSub: 'Navn, område og vurderinger',
    choices: 'Dine valg',
    off: 'Av',
    tips: 'Tips om oppdrag',
    tipsSub: 'Push og e-post',
    nabolag: 'Vis meg på Nabolag',
    nabolagSub: 'Du kan vises på Nabolag',
    top: 'Blant de mest hjelpsomme',
    topSub: 'Navnet ditt kan vises på Fellesskap',
    savedLog: 'Lagret i samtykkeloggen',
    // the other two switches are not consents, so they are not in the log
    saved: 'Lagret',
    data: 'Dine data',
    export: 'Last ned dataene mine',
    exportSub: 'Profil, avtaler og vurderinger',
    exportBusy: 'Forbereder …',
    exportReady: 'Klar, lagret der du valgte',
    exportToast: 'Eksporten er klar',
    log: 'Samtykkelogg',
    logSub: 'Det du har godtatt, og når',
    logCountA11y: (n: number) => `Samtykkelogg, ${n} oppføringer`,
    retention: 'Hvor lenge lagrer vi data?',
    terms: 'Vilkår for bruk',
    deleteAccount: 'Slett konto',
    // «Slik ser andre deg»
    othersSee: 'Andre ser',
    othersNever: 'Andre ser aldri',
    seeName: (name: string) => `${name} og profilbildet ditt`,
    seeArea: (place: string) => `${place} (omtrentlig område)`,
    seeAge: 'Alder bekreftet (18+)',
    seeAgeYouth: 'Alder bekreftet (under 18)',
    seeReviews: 'Vurderinger og fullførte jobber',
    seeAddress: 'Adresse ved «Del adresse» – bare den du deler med',
    neverId: 'Fødselsnummer',
    neverPhone: 'Telefonnummer, før dere har en avtale',
    neverNotes: 'Hjemmenotater, før dere har en avtale',
    seeProfile: 'Se profilen din',
  },
} as const;

export default xTrygg;
