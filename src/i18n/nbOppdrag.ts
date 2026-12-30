/** Copy for the Oppdrag tab features of migration 0110 (docs/IDEAS.md part 4). Included in nb.ts as `nb.op`. */
import { plural } from './plural';

const op = {
  greeting: {
    morning: 'God morgen',
    day: 'Hei',
    evening: 'God kveld',
    line: (hello: string, first: string) => (first ? `${hello}, ${first}` : hello),
    weather: { sun: (k: string) => `sol i ${k} i dag`, rain: (k: string) => `regn i ${k} i dag`, snow: (k: string) => `snø i ${k} i dag`, cloud: (k: string) => `skyet i ${k} i dag` },
  },
  sort: { label: 'Sorter', near: 'Nærmest', newest: 'Nyeste', urgent: 'Haster først' },
  view: { compact: 'Kompakt liste', cards: 'Store kort' },
  map: (n: number) => (n === 1 ? 'Se 1 oppdrag på kartet' : `Se ${n} oppdrag på kartet`),
  mapSub: 'Bare omtrentlige områder',
  sections: {
    urgent: 'Haster nå',
    urgentSub: 'Naboer som trenger hjelp snart',
    soon: 'I dag og i morgen',
    soonSub: 'Jobber som skal gjøres snart',
    weekend: (n: number) => `Fint vær i helgen – ${n} ${n === 1 ? 'utejobb' : 'utejobber'}`,
    weekendSub: 'Meldt sol lørdag eller søndag',
    lastChance: 'Siste sjanse',
    lastChanceSub: 'Datoen er nær',
    helpedBefore: 'Fra folk du har hjulpet før',
    combine: (n: number, day: string) => `${n} oppdrag i samme område ${day}`,
    combineSub: (place: string) => `Ta dem samme tur – ${place}`,
    heroes: 'Månedens hjelpere',
    heroesSub: (k: string) => `De som har hjulpet flest i ${k} denne måneden`,
  },
  tags: {
    noOffers: 'Ingen tilbud ennå – vær først',
    nabolag: 'I nabolaget ditt',
    fast: 'Svarer raskt',
    senior: 'Hjelp for eldre',
    duration: (min: number) => (min <= 60 ? 'Under 1 time' : min <= 240 ? `Ca. ${plural(Math.round(min / 60), 'time', 'timer')}` : 'Halv dag eller mer'),
    equipment: (e: string) => (/^utstyr\b/i.test(e) ? e : `Utstyr: ${e}`),
    price: (low: string, high: string) => `Typisk ${low}–${high}`,
  },
  menu: {
    title: 'Oppdraget',
    save: 'Lagre',
    unsave: 'Fjern fra lagrede',
    share: 'Del',
    hide: 'Ikke vis meg dette',
    hideCat: (c: string) => `Skjul all ${c.toLowerCase()}`, // design 2027: «Skjul all snømåking»
    report: 'Rapporter',
    hidden: 'Oppdraget er skjult',
    hiddenCat: (c: string) => `${c} er skjult fra lista`,
    undo: 'Angre',
  },
  hiddenCats: (n: number) => (n === 1 ? '1 kategori er skjult' : `${n} kategorier er skjult`),
  hiddenItems: (n: number) => (n === 1 ? '1 oppdrag er skjult' : `${n} oppdrag er skjult`),
  showHidden: 'Vis alle igjen',
  emptyCat: (c: string) => `Ingen ${c.toLowerCase()} akkurat nå`,
  emptyCatSub: 'Prøv en annen kategori, eller utvid rekkevidden.',
  more: 'Vis flere',
  offline: 'Viser lagret liste – du er uten nett',
  invite: {
    title: 'Få flere oppdrag her',
    body: (k: string) => `Det er få oppdrag i ${k} ennå. Del MinNabo med en nabo, så blir det mer å hjelpe med.`,
    cta: 'Del MinNabo',
  },
  // for people who need help
  rehire: {
    title: (name: string) => `Trenger du ${name} igjen?`,
    bodyFor: (name: string, title: string) => `For ett år siden hjalp ${name} deg med «${title}».`,
    cta: 'Spør igjen',
  },
  askHelp: 'Spør om hjelp',
  // search
  search: {
    popular: 'Populære søk',
    history: 'Siste søk',
    voice: 'Søk med stemmen',
    listening: 'Lytter …',
    voiceDenied: 'MinNabo trenger tilgang til mikrofonen for å søke med stemmen.',
    voiceFailed: 'Fikk ikke med meg det. Prøv igjen.',
    afterWork: 'Etter jobb',
    weekend: 'Helg',
    fuzzy: (q: string) => `Viser treff for noe som ligner «${q}»`,
    postThis: (q: string) => `Legg ut et oppdrag om «${q}»`,
  },
  dailyPush: 'Én oppsummering om dagen',
  dailyPushSub: 'Ett varsel om kvelden med antall nye oppdrag, i stedet for ett per oppdrag.',
} as const;

export default op;
