/**
 * Copy for «Hjem og utforsk» (final 2027 design, group G5): Alle oppdrag (Ny-SeAlle), Kart (Ny-Kart),
 * Varsler (Ny-Varsler), Forslag til deg (Ny-ForMeg) and Enkel visning (Ny-Enkel). Included in nb.ts as
 * `nb.xUtforsk`. Text is exactly as on the boards; what the boards don't show is marked «not on the board».
 */
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** ['Øyer', 'Gausdal', 'Ringsaker'] -> 'Øyer, Gausdal og Ringsaker' */
export const andList = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} og ${list[list.length - 1]}` : (list[0] ?? ''));

const xUtforsk = {
  // ---------------------------------------------------------------- the three reaches (Alle oppdrag, Kart)
  reach: {
    /** «Bare Lillehammer» / «Din kommune» */
    mine: (k: string) => `Bare ${k}`,
    mineSub: 'Din kommune',
    /** «Lillehammer + nabokommuner» / «Øyer, Gausdal og Ringsaker» */
    near: (k: string) => `${k} + nabokommuner`,
    nearSub: (others: string[]) => (others.length ? andList(others) : 'Kommunene rundt'),
    all: 'Hele Innlandet',
    allSub: 'Alle kommuner i fylket',
    // no kommune on the profile yet (not on the board)
    mineNone: 'Bare min kommune',
    nearNone: 'Min kommune + nabokommuner',
  },

  // ---------------------------------------------------------------- Alle oppdrag (Ny-SeAlle)
  seAlle: {
    titleNeed: 'Alle oppdrag',
    titleOffer: 'Naboer som tilbyr hjelp',
    back: 'Tilbake',
    map: 'Vis på kart',
    areaA11y: (title: string) => `Område: ${title}. Endre`,
    filterBadgeA11y: (n: number) => `${n} filter valgt`,
    modes: { need: 'Trenger hjelp', offer: 'Tilbyr hjelp' },
    countNeed: (n: number) => `${n} oppdrag`,
    countOffer: (n: number) => plural(n, 'nabo', 'naboer'),
    sortA11y: (s: string) => `Sorter: ${s}`,
    sortTitle: 'Sorter',
    sorts: { new: 'Nyeste først', urgent: 'Haster først', low: 'Lavest pris først', few: 'Færrest tilbud først', near: 'Nærmest først' },
    saveOff: 'Få varsel når det kommer nye oppdrag som passer dette søket.',
    saveOn: 'Du får varsel når det kommer nye oppdrag som dette.',
    saveBtn: 'Lagre søk',
    saveOffBtn: 'Slå av',
    savedToast: 'Lagret. Du får varsel om nye treff.',
    unsavedToast: 'Søket er ikke lagret lenger',
    urgent: 'Haster',
    offers: (n: number) => (n ? `${n} tilbud` : 'Ingen tilbud ennå'),
    dugnad: (n: number) => `${n} er med`,
    saveA11y: (t: string) => `Lagre ${t}`,
    unsaveA11y: (t: string) => `Fjern ${t}`,
    saved: 'Lagret',
    seeSaved: 'Se lagrede',
    unsaved: 'Fjernet fra lagrede',
    jobs: (r: string, n: number) => `${r} · ${n} jobber`,
    newHelper: 'Ny på MinNabo',
    emptyTitle: 'Ingen treff',
    emptyBody: 'Prøv færre filtre eller et større område.',
    reset: 'Nullstill filtre',
    more: 'Vis flere',
    areaTitle: 'Område',
    areaNote: 'Vi bruker bare kommunen – aldri adressen din.',
    apply: 'Vis oppdrag',
    // not on the board: the parts of a search made in Søk (word, categories, price) show as chips to remove,
    // and «Flere filtre» opens Søk with this search
    removeA11y: (what: string) => `Fjern ${what}`,
    word: (q: string) => `«${q}»`,
    moreFilters: 'Flere filtre',
    errorBody: 'Sjekk nettet og prøv igjen.',
  },

  // ---------------------------------------------------------------- Kart (Ny-Kart)
  kart: {
    title: 'Kart',
    back: 'Tilbake',
    titles: { need: 'Alle oppdrag', offer: 'Naboer som tilbyr hjelp', all: 'Alt i nærheten', notice: 'Gis bort og funnet' },
    pillA11y: (title: string, sub: string) => `${title}, ${sub}. Endre område`,
    approx: 'Bare omtrentlige områder – aldri adresser',
    /** «1 i dette området · 11 andre steder» */
    here: (n: number, rest: number) => `${n} i dette området · ${rest} andre steder`,
    noneHere: 'Ingen her nå',
    list: 'Liste',
    sheetTitle: 'Vis på kartet',
    areaA11y: (place: string, n: number) => `${place}, ${n} treff`,
    giveaway: 'Gis bort',
    found: 'Funnet',
    lost: 'Mistet',
    empty: { need: 'Ingen oppdrag her ennå.', offer: 'Ingen naboer tilbyr hjelp her ennå.', all: 'Ingenting her ennå.', notice: 'Ingenting gis bort eller er funnet her nå.' },
  },

  // ---------------------------------------------------------------- Varsler (Ny-Varsler)
  varsler: {
    title: 'Varsler',
    back: 'Tilbake',
    more: 'Flere valg',
    filterA11y: 'Filter',
    all: 'Alle',
    /** «Uleste · 4» – the same unread count as the bell dot and Enkel visning (change log §3) */
    unread: (n: number) => (n ? `Uleste · ${n}` : 'Uleste'),
    fresh: 'Nye',
    older: 'Tidligere',
    showOlder: (n: number) => `Vis eldre (${n})`,
    unreadLabel: 'Ulest',
    rowA11y: (sentence: string, time: string, unread: boolean) => `${sentence}, ${time}${unread ? ', ulest' : ''}`,
    seeOffer: 'Se tilbudet',
    emptyTitle: 'Du har lest alt',
    emptyBody: 'Nye varsler dukker opp her.',
    markAll: 'Merk alle som lest',
    prefs: 'Innstillinger for varsler',
    prefsSub: 'Velg hva du vil få beskjed om',
    markRead: 'Merk som lest',
    markUnread: 'Merk som ulest',
    remove: 'Fjern varselet',
    fewer: 'Færre varsler som dette',
    fewerSub: 'Endre i innstillinger for varsler',
    allMarked: 'Alt er merket som lest',
    markedRead: 'Merket som lest',
    markedUnread: 'Merket som ulest',
    removed: 'Varselet er fjernet',
    undo: 'Angre',
    yesterday: (time: string) => `I går ${time}`,
    failed: 'Kunne ikke lagre. Prøv igjen.',
    errorTitle: 'Noe gikk galt',
    errorBody: 'Vi fikk ikke hentet varslene. Sjekk nettet og prøv igjen.',
    retry: 'Prøv igjen',
    rowMenuA11y: 'Valg for varselet',
    menuA11y: 'Valg',
    minnabo: 'MinNabo',
  },

  // ---------------------------------------------------------------- Forslag til deg (Ny-ForMeg)
  forMeg: {
    title: 'Forslag til deg',
    back: 'Tilbake',
    edit: 'Endre forslagene',
    change: 'Endre',
    /** «Basert på snømåking, datahjelp og montering» */
    basis: (skills: string[]) => `Basert på ${andList(skills)}`,
    basisNone: 'Basert på det som er nær deg',
    progA11y: (i: number, n: number) => `${i} av ${n}`,
    progress: (i: number, n: number) => `${i} av ${n} forslag`,
    fits: (cat: string) => `Passer ${cat}`,
    near: 'I nærheten',
    urgent: 'Haster',
    skip: 'Hopp over',
    seeAndOffer: 'Se og gi tilbud',
    skipped: (title: string) => `Hoppet over: ${title}`,
    undo: 'Angre',
    // swipe right still saves, as before (not on the board)
    saved: 'Lagret',
    seeSaved: 'Se lagrede',
    doneTitle: 'Du har sett alle',
    doneBody: 'Vi sier fra når det kommer nye som passer deg.',
    again: 'Se igjen',
    allJobs: 'Alle oppdrag',
    emptyTitle: 'Ingen forslag nå',
    skillsLabel: 'Hva kan du hjelpe med?',
    pickOne: 'Velg minst én',
    whereLabel: 'Hvor?',
    reach: [
      { name: 'Bare min kommune', desc: (group: string) => group },
      { name: 'Nabokommuner', desc: (names: string) => names },
      { name: 'Hele Innlandet', desc: () => 'Alle kommuner i fylket' },
    ],
    apply: 'Vis forslag',
    updated: 'Forslagene er oppdatert',
  },

  // ---------------------------------------------------------------- Enkel visning (Ny-Enkel)
  enkel: {
    hello: (first: string) => (first ? `Hei, ${first}` : 'Hei'),
    ask: 'Hva vil du gjøre?',
    help: 'Be om hjelp',
    helpSub: 'Naboer i nærheten svarer',
    messages: 'Meldinger',
    agreements: 'Mine avtaler',
    agreementsNone: 'Ingen avtaler nå',
    /** «Lør kl. 10:00 · Måke innkjørsel», «I dag kl. 14:30 · …» (copy standard: kl. 09:00) */
    next: (day: string, time: string, title: string) => `${day} kl. ${time} · ${title}`,
    today: 'I dag',
    tomorrow: 'I morgen',
    notifications: 'Varsler',
    /** «3 nye» – unread conversations / unread varsler, from the same counts as the tab badge and the bell */
    fresh: (n: number) => (n === 1 ? '1 ny' : n ? `${n} nye` : 'Ingen nye'),
    countA11y: (label: string, n: number) => (n === 1 ? `${label}, 1 ny` : n ? `${label}, ${n} nye` : label),
    helpCentre: 'Hjelp',
    helpCentreSub: 'Spør oss om hva som helst',
    toNormal: 'Bytt til vanlig visning',
    sheetTitle: 'Hva trenger du hjelp med?',
    other: 'Noe annet',
    normalTitle: 'Bytte til vanlig visning?',
    normalBody: 'Du får hele appen med alle valg. Du kan bytte tilbake under Meg.',
    normalYes: 'Ja, bytt',
    normalNo: 'Nei, bli her',
    profile: 'Profil',
  },
};

export default xUtforsk;
