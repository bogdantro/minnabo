/**
 * Copy for the shared UI kit of the final 2027 design (group F: Ny-Komponenter, Ny-Tilstander).
 * Included in nb.ts as `nb.ui`. Screen copy lives in each screen group's own file.
 */
const ui = {
  // Tilstander «Uten nett» (`.ts-off`) and the «sist oppdatert» line under a list (`.ts-up`)
  offline: 'Uten nett. Du ser det som var lagret.',
  retry: 'Prøv igjen',
  retrying: 'Prøver …',
  stillOffline: 'Fortsatt ingen kontakt. Vi prøver igjen av oss selv.',
  backOnline: 'Tilkoblet igjen',
  updatedAt: (time: string) => `Sist oppdatert kl. ${time}`,
  updatedNow: 'Oppdatert nå',
  // Tilstander «Feil»
  errorTitle: 'Noe gikk galt',
  errorBody: 'Vi fikk ikke hentet innholdet. Det er ikke din feil.',
  // confirm sheet («Avbryt» + red button)
  cancel: 'Avbryt',
  close: 'Lukk',
  back: 'Tilbake',
  // the «Legg ut» button in the tab bar
  tabPost: 'Legg ut',
  unread: (n: number) => (n === 1 ? '1 ulest' : `${n} uleste`),
  loading: 'Laster',
  // the official Vipps login button: «Fortsett med» / «Logg inn med» + the Vipps wordmark
  vippsContinue: 'Fortsett med',
  vippsLogin: 'Logg inn med',
  vippsContinueA11y: 'Fortsett med Vipps',
  vippsLoginA11y: 'Logg inn med Vipps',
  // Komponenter (dev reference page)
  galleryTitle: 'Komponenter',
} as const;

export default ui;
