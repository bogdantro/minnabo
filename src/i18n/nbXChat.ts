/**
 * Copy for the chats (final 2027 design, group G9: Ny-Chat, Ny-MinNabo, Ny-ArrangementChat).
 * Included in nb.ts as `nb.xChat`. Text is exactly as on the boards.
 */

import { midLine } from '@/lib/midLine';

const xChat = {
  // ---------------------------------------------------------------- shared by the three chats
  back: 'Tilbake',
  inputLabel: 'Melding',
  send: 'Send',
  today: 'I dag',
  yesterday: 'I går',
  now: 'nå',
  /** «09:14 · Lest» under my last message */
  timeStatus: (time: string, status: string) => `${time} · ${status}`,
  typing: (name: string) => `${name} skriver`,

  // ---------------------------------------------------------------- Chat (Ny-Chat)
  chat: {
    options: 'Valg for samtalen',
    status: { active: 'Aktiv nå', typing: 'skriver …', blocked: 'Blokkert' },
    vipps: 'Bekreftet med Vipps',
    /** the line under the name when the person isn't active: same numbers as on Profil */
    facts: (rating: { average: number; count: number } | undefined, jobs: number) =>
      [
        rating && rating.count ? `★ ${rating.average.toFixed(1).replace('.', ',')} · ${rating.count === 1 ? '1 vurdering' : `${rating.count} vurderinger`}` : 'Ingen vurderinger ennå',
        jobs ? (jobs === 1 ? '1 jobb' : `${jobs} jobber`) : null,
      ]
        .filter(Boolean)
        .join(' · '),
    whoA11y: (name: string, status: string) => (status ? `${name}, ${status}. Se profilen` : `${name}. Se profilen`),
    safe: 'Hold praten her i appen. MinNabo ber aldri om koder eller betaling.',
    placeholder: 'Skriv en melding …',
    attach: 'Legg til',
    mic: 'Ta opp talemelding',
    quickReplies: 'Hurtigsvar',
    replyingTo: (t: string) => `Svarer på: ${t}`,
    cancelReply: 'Avbryt svar',
    imageA11y: 'Bilde. Åpne stort',
    ctx: {
      newOffer: (price: string) => `Nytt tilbud · ${price}`,
      sentOffer: (price: string) => `Tilbud sendt · ${price}`,
      agreed: (when?: string) => (when ? `Avtalt · ${midLine(when)}` : 'Avtalt'),
      declined: 'Tilbudet er avslått',
      seeOffer: 'Se tilbud',
      agreement: 'Avtale',
    },
    offer: {
      from: (first: string) => `Tilbud fra ${first}`,
      fromMe: 'Tilbud fra deg',
      waitingYou: 'Venter på deg',
      waitingThem: 'Venter på svar',
      accepted: 'Godtatt',
      declined: 'Avslått',
      withdrawn: 'Trukket',
      decline: 'Avslå',
      accept: 'Godta',
      seeAgreement: 'Se avtalen',
    },
    // «Legg til»
    att: {
      title: 'Legg til',
      image: 'Bilde',
      time: 'Foreslå tid',
      address: 'Del adresse',
      listing: 'Del oppdrag',
      addressLocked: 'Adressen kan deles når et tilbud er godtatt.',
      more: 'Mer',
    },
    // «Del adressen»
    address: {
      title: 'Del adressen',
      body: (first: string) => `Bare ${first} ser den. Du kan trekke den tilbake.`,
      label: 'Adresse',
      placeholder: 'F.eks. Storgata 12',
      note: 'Beskjed (valgfritt)',
      notePlaceholder: 'F.eks. Ring på hos Haugen',
      send: 'Del adressen',
      shared: 'Adressen er delt',
      mine: (address: string) => `Du delte adressen: ${address}`,
      theirs: (first: string, address: string) => `${first} delte adressen: ${address}`,
      revoke: 'Trekk tilbake',
    },
    // «Foreslå tid»
    time: {
      title: 'Foreslå tid',
      send: 'Send forslag',
      tonight: 'I kveld kl. 18',
      tomorrow: 'I morgen kl. 08',
      message: (when: string) => `Foreslår: ${when}. Passer det?`,
    },
    // a message's sheet
    msg: {
      label: 'Meldingsvalg',
      react: 'Reager',
      reply: 'Svar',
      copy: 'Kopier',
      saveReply: 'Lagre som hurtigsvar',
      report: 'Rapporter meldingen',
      reacted: 'Reaksjon sendt',
      copied: 'Kopiert',
      savedReply: 'Lagret som hurtigsvar',
    },
    // ⋯
    more: {
      profile: (first: string) => `Se profilen til ${first}`,
      pdf: 'Last ned samtalen som PDF',
      report: 'Rapporter',
      block: (first: string) => `Blokker ${first}`,
      unblock: (first: string) => `Opphev blokkeringen av ${first}`,
      pdfDone: 'Lastet ned som PDF',
    },
    block: {
      title: (first: string) => `Blokkere ${first}?`,
      body: (first: string) => `Dere kan ikke sende meldinger til hverandre. ${first} får ikke beskjed.`,
      cancel: 'Avbryt',
      confirm: 'Blokker',
      // the same copy as Profil (nbXProfil): unblocking asks too
      unblockTitle: 'Oppheve blokkeringen?',
      unblockBody: (first: string) => `${first} kan se profilen din og skrive til deg igjen.`,
      unblockConfirm: 'Opphev',
    },
    accept: {
      title: 'Godta tilbudet?',
      body: (summary: string) => `${summary}. Dette lagres i avtalen. De andre får beskjed.`,
      check: (first: string) => `Jeg forstår at pris og betaling avtales direkte med ${first}.`,
      confirm: 'Godta',
      done: (when?: string) => (when ? `Avtalt · ${midLine(when)}` : 'Avtalt'),
    },
    decline: {
      title: 'Avslå tilbudet?',
      body: (first: string) => `${first} får beskjed. Dere kan fortsatt skrive sammen.`,
      cancel: 'Avbryt',
      confirm: 'Avslå',
      done: 'Du avslo tilbudet',
    },
    voice: {
      play: 'Spill av talemelding',
      pause: 'Pause',
      speed: (x: string) => `Hastighet ${x}×`,
    },
  },

  // ---------------------------------------------------------------- MinNabo (Ny-MinNabo)
  minnabo: {
    name: 'MinNabo',
    official: 'Offisiell konto',
    sub: 'Hjelp og nyheter · svarer på hverdager',
    options: 'Valg',
    tipTitle: 'Trygt på MinNabo',
    tipSub: 'Vi ber aldri om koder eller betaling',
    tipHide: 'Skjul',
    placeholder: 'Skriv til MinNabo …',
    news: 'Nyhet',
    poll: 'Spørsmål',
    pollClosed: (n: number) => `Avsluttet · ${n} svar`,
    pollVoted: (n: number) => `Du svarte · ${n} svar`,
    pollOpen: (n: number) => `Åpent · ${n} svar`,
    voted: 'Takk for svaret!',
    faq: 'Lurer du på noe? Velg et tema under, eller skriv til oss.',
    notSent: 'Ikke sendt',
    retry: 'Prøv igjen',
    sent: 'Sendt',
    empty: 'Ingen meldinger ennå.',
    mute: 'Demp nyheter og tips',
    unmute: 'Slå på varsler for nyheter',
    muteSub: 'Viktige beskjeder om kontoen får du alltid',
    help: 'Hjelp og spørsmål',
    safety: 'Tips om trygghet',
    muted: 'Nyheter er dempet',
    unmuted: 'Varsler er på',
  },

  // ---------------------------------------------------------------- Arrangementchat (Ny-ArrangementChat)
  event: {
    placeholder: 'Skriv til gruppen …',
    mute: 'Demp varsler',
    unmute: 'Slå på varsler',
    muted: 'Varsler er dempet',
    unmuted: 'Varsler er på',
    see: 'Se',
    host: 'Arrangør',
    rsvp: {
      GOING: (time: string) => (time ? `Du kommer · ${time}` : 'Du kommer'),
      MAYBE: (time: string) => (time ? `Kanskje · ${time}` : 'Kanskje'),
      NO: (time: string) => (time ? `Kommer ikke · ${time}` : 'Kommer ikke'),
      host: (time: string) => (time ? `Du arrangerer · ${time}` : 'Du arrangerer'),
    },
    join: 'Svar «Kommer» eller «Kanskje» for å skrive i chatten.',
    closedLead: 'Chatten er stengt.',
    closedBody: ' Den stenger en uke etter arrangementet.',
    youth: 'Gruppechat er ikke tilgjengelig for ungdomskontoer.',
    info: 'Om gruppen',
    infoLead: (when: string) => `${when ? `${when}. ` : ''}Alle som har svart «Kommer» eller «Kanskje» er med.`,
    yourAnswer: 'Ditt svar',
    going: 'Kommer',
    maybe: 'Kanskje',
    cant: 'Kan ikke',
    sum: (going: number, maybe: number) => [`Kommer · ${going}`, `Kanskje · ${maybe}`],
    members: (n: number) => `Med i chatten · ${n}`,
    you: '(deg)',
    personGoing: 'Kommer',
    personMaybe: 'Kanskje',
    personNo: 'Kommer ikke',
    hostSub: 'Arrangør · kommer',
    showAll: (n: number) => `Vis alle ${n}`,
    showFewer: 'Vis færre',
    report: 'Rapporter noe i chatten',
    seeEvent: 'Se arrangementet',
    toast: { GOING: 'Du kommer! Du er med i chatten.', MAYBE: 'Du har svart «Kanskje»', NO: 'Du har svart «Kan ikke»' },
    pinned: (first: string) => `${first} festet arrangementet`,
    empty: 'Ingen meldinger ennå. Si hei til de som kommer!',
  },
};

export default xChat;
