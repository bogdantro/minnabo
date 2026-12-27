/**
 * Copy for the 2027 Hjem group: Varsler, Oppdrag for meg and Enkel visning
 * (design/2027/screens/Varsler.dc.html, ForMeg.dc.html, EnkelVisning.dc.html).
 */
const nb27Hjem = {
  varsler: {
    title: 'Varsler',
    fresh: 'Nye',
    older: 'Tidligere',
    markAll: 'Merk alle som lest',
    allMarked: 'Alt er merket som lest',
    undo: 'Angre',
    showOlder: (n: number) => `Vis eldre (${n})`,
    filters: { all: 'Alle', unread: 'Uleste', offer: 'Tilbud', msg: 'Meldinger', deal: 'Avtaler', other: 'Annet' },
    /** «Uleste · 3» in the sheet when there is something unread */
    unreadCount: (label: string, n: number) => `${label} · ${n}`,
    filterA11y: (name: string | null) => (name ? `Vis, ${name.toLowerCase()} valgt` : 'Vis og innstillinger'),
    clearA11y: (name: string) => `Viser ${name.toLowerCase()}. Vis alle`,
    sheetTitle: 'Vis',
    sheetA11y: 'Vis varsler',
    prefs: 'Varslingsinnstillinger',
    rowSheetA11y: 'Valg for varselet',
    moreA11y: 'Valg for varselet',
    markRead: 'Merk som lest',
    markUnread: 'Merk som ulest',
    markedRead: 'Merket som lest',
    markedUnread: 'Merket som ulest',
    likeThis: 'Endre varsler som dette',
    unreadPrefix: 'Ulest: ',
    yesterday: (time: string) => `I går ${time}`,
    errorTitle: 'Noe gikk galt',
    errorBody: 'Sjekk nettet og prøv igjen.',
    retry: 'Prøv igjen',
    retrying: 'Prøver …',
    emptyTitle: 'Ingen varsler her',
    emptyRead: 'Du har lest alt',
    emptyBody: 'Tilbud, meldinger og avtaler dukker opp her.',
    showAll: 'Vis alle',
    failed: 'Kunne ikke lagre. Prøv igjen.',
  },

  forMeg: {
    title: 'Forslag til deg',
    edit: 'Endre forslagene',
    /** «Basert på snømåking, datahjelp og montering»; more than three: «Basert på snømåking, datahjelp og 2 til» */
    basis: (skills: string[]) =>
      `Basert på ${
        skills.length > 3
          ? `${skills.slice(0, 2).join(', ')} og ${skills.length - 2} til`
          : skills.length > 1
            ? `${skills.slice(0, -1).join(', ')} og ${skills[skills.length - 1]}`
            : skills[0]
      }`,
    counter: (i: number, n: number) => `${i} av ${n}`,
    fits: (cat: string) => `Passer ${cat}`,
    veryNear: 'Like i nærheten',
    near: 'I nærheten',
    save: 'Lagre',
    skip: 'Hopp over',
    skipItem: (title: string) => `Hopp over: ${title}`,
    seeAndOffer: 'Se og gi tilbud',
    undo: 'Angre',
    saved: 'Lagret',
    seeSaved: 'Se lagrede',
    hidden: 'Skjult',
    doneTitle: 'Du har sett alle',
    emptyTitle: 'Ingen forslag nå',
    doneBody: 'Vi sier fra når det kommer nye.',
    restart: 'Start på nytt',
    widen: 'Utvid rekkevidde',
    viewLabel: 'Visning',
    oneByOne: 'Én og én',
    list: 'Liste',
    skillsLabel: 'Hva kan du hjelpe med?',
    pickOne: 'Velg minst én',
    reachLabel: 'Hvor langt unna?',
    reach: [
      { name: 'Bare min kommune', desc: (group: string) => group },
      { name: 'Nabokommuner', desc: (k: string) => `${k} og kommunene rundt` },
      { name: 'Hele Innlandet', desc: () => 'Alle kommuner i fylket' },
    ],
    editProfile: 'Rediger profilen',
    apply: (n: number) => `Vis ${n} forslag`,
    /** «Lillehammer, Øyer og Gausdal» */
    names: (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} og ${list[list.length - 1]}` : (list[0] ?? '')),
  },

  enkel: {
    hello: (first: string) => (first ? `Hei, ${first}` : 'Hei'),
    ask: 'Hva vil du gjøre?',
    help: 'Be om hjelp',
    messages: 'Meldinger',
    messagesA11y: (n: number) => (n ? `Meldinger, ${n} uleste` : 'Meldinger'),
    agreements: 'Mine avtaler',
    /** «Lør kl. 10», «I dag kl. 14:30» */
    when: (day: string, time: string) => `${day} kl. ${time}`,
    today: 'I dag',
    tomorrow: 'I morgen',
    notifications: 'Varsler',
    notificationsA11y: (n: number) => (n ? `Varsler, ${n} nye` : 'Varsler'),
    helpCentre: 'Hjelp',
    normal: 'Vanlig visning',
    normalA11y: 'Bytt til vanlig visning',
    sheetTitle: 'Hva trenger du hjelp med?',
    sheetA11y: 'Kategorier',
    other: 'Noe annet',
    profile: 'Profil',
  },
};

export default nb27Hjem;
