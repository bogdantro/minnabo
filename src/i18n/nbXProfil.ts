/**
 * Copy for a person's profile, starting a chat and the partner pages (final 2027 design, group G6:
 * Ny-StartSamtale, Ny-Profil, Ny-Partner, Ny-Partnere). Included in nb.ts as `nb.xProfil`.
 * Text is exactly as on the boards.
 */
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** ['a', 'b', 'c'] -> 'a, b og c' */
const listAnd = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} og ${items[items.length - 1]}`);

const xProfil = {
  // ---------------------------------------------------------------- Ny samtale
  start: {
    title: 'Ny samtale',
    sayHi: (first: string) => `Si hei til ${first}`,
    sentTo: (first: string) => `Melding sendt til ${first}`,
    /** «Bekreftet med Vipps · ★ 4,9 (18)» (copy standard: always «Bekreftet med Vipps») */
    vipps: 'Bekreftet med Vipps',
    rating: (avg: string, n: number) => `★ ${avg} (${n})`,
    suggestions: 'Forslag',
    /** a suggestion starts the message with «Hei!» when the field is empty */
    hello: 'Hei!',
    placeholder: (first: string) => `Melding til ${first} …`,
    inputLabel: (first: string) => `Melding til ${first}`,
    send: 'Send',
    sending: 'Sender …',
    sent: (first: string) => `Sendt · du får varsel når ${first} svarer`,
    failed: 'Kunne ikke sendes',
    retry: 'Prøv igjen',
    goToChat: 'Gå til samtalen',
    notFound: 'Fant ikke oppdraget.',
  },

  // ---------------------------------------------------------------- Profil
  prof: {
    shareA11y: 'Del profilen',
    moreA11y: 'Valg for profilen',
    verifiedA11y: 'Bekreftet informasjon',
    vippsPill: 'Vipps',
    /** «Søre Ål · medlem siden 2025» – the year the account was made (change log §3) */
    placeSince: (place: string, year: string) => (place ? `${place} · medlem siden ${year}` : `Medlem siden ${year}`),
    jobs: 'jobber',
    showsUp: 'møter opp',
    noRating: 'ingen vurderinger',
    percent: (n: number) => `${n} %`,
    sendMsg: 'Send melding',
    addFast: 'Legg til fast',
    isFast: 'Fast hjelper',
    fastA11y: 'Fast hjelper',
    addedFast: 'Lagt til i faste hjelpere',
    removedFast: 'Fjernet fra faste hjelpere',
    photosTitle: 'Bilder fra jobber',
    openBig: (caption: string) => `${caption}. Åpne stort`,
    // «Vurderinger»
    tabHelper: (n: number) => `Som hjelper · ${n}`,
    tabClient: (n: number) => `Som oppdragsgiver · ${n}`,
    helped: (first: string) => `${first} hjalp`,
    wasClient: (first: string) => `${first} var oppdragsgiver`,
    replyFrom: (first: string, reply: string) => `Svar fra ${first}: ${reply}`,
    allTitle: (n: number, avg: string) => (avg ? `${plural(n, 'vurdering', 'vurderinger')} · ★ ${avg}` : plural(n, 'vurdering', 'vurderinger')),
    allA11y: 'Alle vurderinger',
    tabsA11y: 'Vis vurderinger',
    noneInTab: 'Ingen vurderinger her ennå',
    starsA11y: (n: number) => `${n} av 5 stjerner`,
    // «Låner ut»
    lends: 'Låner ut',
    lendsLine: (items: string[]) => `${listAnd(items)}. Spør i melding.`,
    lendsA11y: (first: string) => `Se hva ${first} låner ut`,
    // «Merker og takk»
    badges: 'Merker og takk',
    badgesSub: (b: number, t: number) => `${plural(b, 'merke', 'merker')} · ${t} takk fra naboer`,
    badgeInfo: {
      first: 'Har fullført den første jobben',
      jobs: 'Fullførte oppdrag på MinNabo',
      reliable: '100 % over minst 5 avtaler',
      local: 'Har hjulpet naboer i kommunen din',
      fast: 'Svarer vanligvis innen en time',
      top: 'Snitt over 4,8 med minst 5 vurderinger',
      recruiter: 'Har invitert en nabo til MinNabo',
    } as Record<string, string>,
    thanksN: (n: number) => `${n} takk`,
    thanksFrom: (names: string[]) => `Fra ${listAnd(names)}`,
    // ⋯ menu
    recommend: (first: string) => `Anbefal ${first}`,
    recommended: 'Anbefalt ✓',
    recommendSub: (first: string) => `Vis naboene at ${first} er til å stole på`,
    recommendedToast: (first: string) => `Du anbefaler ${first}`,
    unrecommendedToast: 'Anbefalingen er fjernet',
    report: (first: string) => `Rapporter ${first}`,
    block: (first: string) => `Blokker ${first}`,
    unblockRow: 'Opphev blokkering',
    blockSub: (first: string) => `${first} kan ikke kontakte deg`,
    linkCopied: 'Lenke til profilen er kopiert',
    // the confirm sheet (the same as in Chat)
    blockTitle: (first: string) => `Blokkere ${first}?`,
    blockBody: (first: string) => `Dere kan ikke sende meldinger til hverandre. ${first} får ikke beskjed.`,
    blockLabel: 'Blokker',
    unblockTitle: 'Oppheve blokkeringen?',
    unblockBody: (first: string) => `${first} kan se profilen din og skrive til deg igjen.`,
    unblockLabel: 'Opphev',
    blockedToast: (first: string) => `${first} er blokkert`,
    unblockedToast: 'Blokkeringen er opphevet',
    // «Bekreftet informasjon»
    verTitle: 'Bekreftet informasjon',
    verName: 'Navn bekreftet med Vipps',
    verPhone: 'Telefonnummer bekreftet',
    verPhoneSub: 'Vises ikke til andre',
    verAdult: 'Over 18 år',
    verNever: 'Vi viser aldri adresse eller fødselsdato.',
    // «Pålitelighet»
    relTitle: 'Pålitelighet',
    relBox: (n: number) => `Møter opp ${n} %`,
    relBoxSub: (kept: number, total: number) => `${kept} av ${plural(total, 'avtale', 'avtaler')} siste 12 måneder`,
    relNone: 'Ingen avtaler ennå',
    relNote: 'Vi teller avtaler som ble gjennomført, avlyst eller der noen ikke møtte opp.',
  },

  // ---------------------------------------------------------------- Partner (a hovedpartner's page)
  part: {
    shareA11y: 'Del',
    copied: 'Lenke kopiert',
    mainIn: (kommune: string | null) => (kommune ? `Hovedpartner i ${kommune}` : 'Hovedpartner'),
    verified: (line: string) => (line ? `Verifisert bedrift · ${line}` : 'Verifisert bedrift'),
    contact: 'Kontakt',
    follow: 'Følg',
    following: 'Følger',
    followA11y: (name: string) => `Følg ${name}`,
    followed: 'Du får beskjed når de har nytt',
    unfollowed: 'Du følger ikke lenger',
    toNeighbours: 'Til naboene',
    about: 'Om oss',
    prices: 'Priser',
    /** the payment note on a partner's prices (rule 4) */
    priceNote: 'Du handler direkte med bedriften. MinNabo tar ikke betalt.',
    events: 'Arrangementer',
    eventSub: (date: string, place: string) => (place ? `${date} · ${place}` : date),
    ask: 'Spør fagfolk',
    askCount: (n: number) => `${n} spørsmål`,
    askOpen: 'Still et spørsmål',
    askSub: 'Svaret blir synlig for alle naboer. Du får varsel når det er svart.',
    askPh: 'Hva lurer du på?',
    askLabel: 'Spørsmål',
    askSend: 'Send spørsmål',
    askSent: 'Sendt. Du får beskjed når det er svart.',
    askEarlier: 'Spørsmål fra naboer',
    askWaiting: 'Venter på svar',
    supports: 'Støtter nabolaget',
    thanksN: (n: number) => (n === 0 ? 'Bli den første som takker' : n === 1 ? '1 nabo har takket' : `${n} naboer har takket`),
    thank: 'Takk',
    thanked: 'Takket',
    thankSent: 'Takken er sendt',
    hoursTitle: 'Kontakt og åpningstider',
    address: 'Adresse',
    contactTitle: 'Kontakt bedriften',
    call: 'Ring',
    mail: 'Send e-post',
    web: 'Besøk nettsiden',
    gallery: 'Bilder',
  },

  // ---------------------------------------------------------------- Lokale partnere
  partners: {
    /** «43 000 kr» / «gitt videre til lag og foreninger i 2026» */
    given: (year: number) => `gitt videre til lag og foreninger i ${year}`,
    heroSide: 'Ekstra innsats lokalt',
    emptyCat: 'Ingen i denne kategorien ennå',
  },
};

/** ['norsk', 'Engelsk'] -> 'Norsk, engelsk' (copy standard: only the first word capitalised). */
export const languagesLabel = (langs: string[]) => {
  const s = langs.map((l) => l.trim().toLocaleLowerCase('nb-NO')).filter(Boolean).join(', ');
  return s ? s[0].toLocaleUpperCase('nb-NO') + s.slice(1) : '';
};

export { listAnd, plural };
export default xProfil;
