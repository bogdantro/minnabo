/**
 * Copy for the Fellesskap sub-pages (final 2027 design, group G12: Ny-Oppslagstavle, Ny-Utlan, Ny-FellesskapSok,
 * Ny-Nabolag, Ny-NabolagInfo, Ny-Foreninger, Ny-Prosjekter, Ny-UkasBilde, Ny-Naboskap, Ny-Sesongsjekk).
 * Included in nb.ts as `nb.xFelles2`. Text is exactly as on the boards.
 */
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

const xFelles2 = {
  // ---------------------------------------------------------------- Oppslagstavla (Ny-Oppslagstavle)
  board: {
    title: 'Oppslagstavla',
    searchA11y: 'Søk i Fellesskap',
    newA11y: 'Nytt oppslag',
    filterGroup: 'Filtrer',
    scopeTitle: 'Vis oppslag fra',
    scopeAll: (kommune: string) => (kommune ? `Hele ${kommune}` : 'Hele kommunen'),
    scopeAllSub: 'Alle oppslag i kommunen',
    scopeNabolag: (place: string) => `${place} nabolag`,
    scopeNabolagSub: 'Bare der du bor',
    onMap: 'Vis på kart',
    onMapSub: 'Oppslagene i nærheten på kartet',
    scopeA11y: (label: string) => `Viser oppslag fra ${label}. Bytt`,
    pinned: 'Festet av nabolaget',
    menuA11y: (title: string) => `Valg for ${title}`,
    save: 'Lagre',
    unsave: 'Fjern fra lagrede',
    saved: 'Lagret',
    unsaved: 'Fjernet fra lagrede',
    seeSaved: 'Se lagrede',
    hide: 'Skjul dette oppslaget',
    hideSub: 'Du ser det ikke lenger',
    hidden: 'Oppslaget er skjult',
    undo: 'Angre',
    share: 'Del',
    report: 'Rapporter',
    emptyTitle: (kind: string) => `Ingen oppslag i ${kind.toLowerCase()} ennå`,
    emptyAll: 'Ingen oppslag her ennå',
    emptySub: 'Bli den første som legger ut noe her.',
    emptyBtn: 'Nytt oppslag',
    more: (n: number) => `Vis ${n} til`,
    fewer: 'Vis færre',
    likeA11y: 'Liker',
    unlikeA11y: 'Fjern liker',
    comments: (n: number) => plural(n, 'kommentar', 'kommentarer'),
    // the arrangement block
    evWhen: (day: string, time: string) => `${day} kl. ${time}`,
    going: 'Kommer',
    maybe: 'Kanskje',
    details: 'Detaljer',
    goingToast: 'Fint! Du står på lista.',
    maybeToast: 'Du står som «Kanskje»',
    leftToast: 'Du er tatt av lista',
    groupChat: 'Gruppechat',
    // «Jeg vil ha den» on «Gis bort»
    queueLine: (n: number) => `${n} i kø · første i køen får spørsmål først`,
    queueMine: (place: number, first: string) => `Du er nr. ${place} i køen. ${first} sier fra i chatten.`,
    queueFirst: (first: string) => `Du står først i køen. Svar på oppslaget, så avtaler du og ${first} henting.`,
    queueJoin: 'Jeg vil ha den',
    queueLeave: 'Gå ut av køen',
    queueJoined: (n: number) => `Du er nr. ${n} i køen`,
    queueLeft: 'Du er tatt ut av køen',
    // strømbrudd
    alertLine: (n: number, hours: number) => `${n} har det samme · avsluttes av seg selv etter ${hours} timer`,
    alertMetoo: 'Hos meg også',
    // a loan
    lendFree: 'Ledig i dag · gratis',
    lendAsk: 'Spør om lån',
    // a poll
    pollLine: (n: number, ends: string) => `${n} svar${ends ? ` · avsluttes ${ends}` : ''}`,
    pollVoted: (n: number, ends: string) => `Du stemte · ${n} svar${ends ? ` · avsluttes ${ends}` : ''}`,
    pollClosed: (n: number) => `${n} svar · avsluttet`,
    // mistet og funnet
    itsMine: 'Det er min',
    itsMinePrefill: 'Det er min! ',
  },

  // ---------------------------------------------------------------- Utlån (Ny-Utlan)
  lend: {
    title: 'Utlån',
    addA11y: 'Lån ut noe',
    out: 'Utlånt',
    asked: 'Du har spurt',
    emptyFilterTitle: 'Fant ingenting',
    emptyFilterBody: 'Prøv en annen kategori, eller velg «Alle».',
    mineEmptyTitle: 'Du låner ikke ut noe ennå',
    mineEmptyBody: 'Stige, tilhenger eller vaffeljern? Naboene spør i appen.',
    hiddenSub: 'Skjult – ingen kan spørre nå',
    visibleA11y: 'Synlig for naboene',
    shownToast: 'Synlig igjen',
    hiddenToast: 'Skjult for naboene',
    // there is no chat for utlån: pickup is agreed in the owner's answer (docs/LEFT_OUT.md, questions G12)
    note: 'Utlån er gratis. Avtal henting og tilbakelevering i svaret på forespørselen.',
    wantsTo: (name: string, thing: string) => `${name} vil låne ${thing}`,
    decline: 'Si nei',
    cancel: 'Trekk forespørselen',
    cancelSheet: 'Avbryt',
    reason: 'Kort grunn (valgfritt)',
  },
};

export default xFelles2;
