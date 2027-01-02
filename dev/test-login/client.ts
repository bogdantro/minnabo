/**
 * Stands in for src/api/client.ts under `npm run test-login`: the in-memory demo data from the Jest
 * tests, plus examples of the newest features, so there is something to look at on every screen.
 * Everything you do lasts until you reload the page.
 */
import type { MyAccount } from '../../src/api/ApiClient';
import type { AgreedSum, Listing } from '../../src/domain/types';
import { chatRepository } from '../../tests/mocks/data/chatRepository';
import { noticeboardStore } from '../../tests/mocks/data/noticeboardStore';
import { profileRepository } from '../../tests/mocks/data/profileRepository';
import { categories, listings as seedListings, profiles } from '../../tests/mocks/data/seed';
import { safetyStore } from '../../tests/mocks/data/safetyStore';
import { savedStore } from '../../tests/mocks/data/savedStore';
import { savedSearchStore } from '../../tests/mocks/data/savedSearchStore';
import { emptyWizard } from '../../src/screens/LeggUt/wizardModel';
import { actorOf } from '../../tests/mocks/data/seedProfile';
import { repositories } from '../../tests/mocks/data/repositories';
import { MockApiClient, extras } from '../../tests/mocks/mockClient';
import { partners } from '../../tests/mocks/data/seedCommunity';
import { community } from '../../tests/mocks/mockCommunity';
import { inbox } from '../../tests/mocks/mockInbox';
import { chatDrafts } from '../../src/lib/chatDrafts';
import { neighbourhoodStore } from '../../tests/mocks/data/neighbourhoodStore';
import { minnaboStore } from '../../tests/mocks/data/minnaboStore';
import { testPerson, TEST_USER_ID } from './store';
import { router } from 'expo-router';
import { setFlagOverride, featureFlags, type FeatureFlag } from '../../src/config/featureFlags';

const HOUR = 60 * 60 * 1000;
const hours = (h: number) => new Date(Date.now() + h * HOUR).toISOString();
const day = (d: number) => new Date(Date.now() + d * 24 * HOUR).toISOString().slice(0, 10);

/** Microlink reads a page's title and picture and allows browsers to ask (CORS). Test login only. */
const PREVIEW_SERVICE = 'https://api.microlink.io/?url=';
const PREVIEW_TIMEOUT_MS = 6000;

class TestClient extends MockApiClient {
  /** Real cards for any link in the test login; the app itself uses the link-preview edge function. */
  async linkPreview(url: string) {
    const demo = await super.linkPreview(url);
    if (demo) return demo;
    try {
      const res = await fetch(PREVIEW_SERVICE + encodeURIComponent(url), { signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS) });
      const body = (await res.json()) as { status?: string; data?: { title?: string; description?: string; publisher?: string; url?: string; image?: { url?: string } } };
      const d = body.status === 'success' ? body.data : undefined;
      if (!d?.title) return null;
      const final = d.url || url;
      return {
        url: final,
        host: new URL(final).hostname.replace(/^www\./, ''),
        title: d.title.slice(0, 160),
        description: d.description ? d.description.slice(0, 240) : null,
        site: d.publisher ?? null,
        image: d.image?.url?.startsWith('https://') ? d.image.url : null,
      };
    } catch {
      return null;
    }
  }

  /** Last year too, so the year chips on «Avtalt sum i år» have something to show. */
  async getAgreedSum(year: number): Promise<AgreedSum> {
    if (year !== new Date().getFullYear() - 1) return super.getAgreedSum(year);
    return { year, totalMinor: 220000, jobs: 5, people: [{ name: 'Kari Holm', minor: 220000, jobs: 5, items: [{ title: 'Måke innkjørsel', count: 5, minor: 220000 }] }] };
  }

  /** As the server (0165): a youth sees how many naboer hear about it, never their faces. */
  async postReach(type: 'TASK_REQUEST' | 'SERVICE_OFFER', categorySlug: string) {
    const r = await super.postReach(type, categorySlug);
    return testPerson.get() === 'youth' ? { ...r, ids: [] } : r;
  }

  async getMyAccount(): Promise<MyAccount> {
    const youth = testPerson.get() === 'youth';
    return {
      vipps: true,
      youth,
      age: youth ? 16 : 34,
      birthYear: youth ? 2010 : 1992,
      fullName: 'Marius Berg',
      phoneMasked: '+47 ••• •• 234',
      emailMasked: 'm•••@gmail.com',
    };
  }
}

extras.questions = [
  { id: 'q1', listingId: 'l-tilbyr-gressklipping', authorId: 'u-emma', body: 'Hvor stor er plenen omtrent?', answer: 'Rundt 300 m². Klipperen står i garasjen.', answeredAt: hours(-3), createdAt: hours(-5) },
  { id: 'q2', listingId: 'l-tilbyr-gressklipping', authorId: 'u-martin', body: 'Må gresset samles opp?', createdAt: hours(-1) },
];
// The job count now comes only from the helper's profile (change log › one source). The seed kept the demo helpers'
// counts on their offers, so lift them onto the profiles; otherwise the preview shows «12 vurderinger · 0 jobber».
for (const l of repositories.listings.list({ type: 'SERVICE_OFFER' })) {
  const jobs = l.offer?.completedJobs ?? 0;
  if (!jobs || (l.owner.completedTasks ?? 0) >= jobs) continue;
  repositories.listings.replace({ ...l, owner: { ...l.owner, completedTasks: jobs } });
  const profile = profileRepository.getProfile(l.owner.id);
  if (profile && (profile.completedTasks ?? 0) < jobs) Object.assign(profile, { completedTasks: jobs });
}
const moving = repositories.listings.get('l-flytting');
if (moving) moving.helpersNeeded = 2;
extras.slots['l-flytting'] = { needed: 2, taken: 1 };
extras.recap = { year: new Date().getFullYear(), helped: 14, gotHelp: 3, neighbours: 11, thanks: 6, topCategory: 'hage', topCategoryJobs: 6, stars: 4.9 };
extras.agreedSum = {
  year: new Date().getFullYear(),
  totalMinor: 985000,
  jobs: 9,
  people: [
    // the job lines under each person (0155)
    { name: 'Kari Holm', minor: 720000, jobs: 5, items: [{ title: 'Måke innkjørsel', count: 4, minor: 160000 }, { title: 'Beise terrassen', count: 1, minor: 560000 }] },
    { name: 'Per Olsen', minor: 180000, jobs: 3, items: [{ title: 'Rake løv', count: 2, minor: 90000 }, { title: 'Henge opp julelys', count: 1, minor: 90000 }] },
    { name: 'Emma Larsen', minor: 85000, jobs: 1, items: [{ title: 'Sette opp ny iPad', count: 1, minor: 85000 }] },
  ],
};
extras.thanks = [{ id: 't1', proposalId: 'p', fromProfileId: 'u-emma', toProfileId: TEST_USER_ID, card: 'SAVED', message: 'Tusen takk for hjelpen!', createdAt: hours(-30) }];

// a chat that shows the warnings, a link, a reply and a deleted message
const link = chatRepository.sendMessage('c-emma', 'Se finn.no/123 for bilder, eller ring 912 34 567.');
link.authorProfileId = 'u-emma';
const scam = chatRepository.sendMessage('c-emma', 'Bare send forskudd på 300 kr til kontonummer 1234.56.78903 først.');
scam.authorProfileId = 'u-emma';
const reply = chatRepository.sendMessage('c-emma', 'Hmm, det høres rart ut.');
reply.replyToId = scam.id;
chatRepository.sendMessage('c-emma', '').deletedAt = hours(0);

const dugnad = noticeboardStore.create({ kind: 'GENERAL', title: 'Dugnad i Kirkegata', body: 'Vi raker løv og rydder fellesarealet. Kaffe og vafler til alle.', place: 'Sentrum', municipality: 'Lillehammer' } as never);
Object.assign(dugnad, { isDugnad: true, eventAt: hours(50), authorProfileId: 'u-emma' });
extras.signups[dugnad.id] = ['u-emma', 'u-martin', 'u-andreas'];
const tool = noticeboardStore.create({ kind: 'TOOL_LEND', title: 'Låner ut høytrykksspyler', body: 'Kärcher, fungerer fint. Hentes på Stampesletta.', place: 'Stampesletta', municipality: 'Lillehammer' } as never);
Object.assign(tool, { authorProfileId: TEST_USER_ID });

// the board as a real group: photos, hearts and answers
const bike = noticeboardStore.list().find((p) => p.title.startsWith('Gis bort: barnesykkel'));
if (bike) Object.assign(noticeboardStore.get(bike.id) ?? {}, { imageUrl: 'https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=900', likes: 7 });
if (bike) noticeboardStore.addComment(bike.id, 'Er den fortsatt ledig? Passer perfekt til datteren min.', 'u-martin');
Object.assign(dugnad, { likes: 12 });

// 2026-11-09 batch: several photos, a reply to a reply, «Er dette fortsatt aktuelt?», link cards, review photos
if (bike) {
  Object.assign(noticeboardStore.get(bike.id) ?? {}, {
    imageUrls: [
      'https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=900',
      'https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?w=900',
      'https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?w=900',
      'https://images.unsplash.com/photo-1511994298241-608e28f14fde?w=900',
      'https://images.unsplash.com/photo-1576435728678-68d0fbf94e91?w=900',
    ],
  });
  const asked = noticeboardStore.comments(bike.id)[0];
  if (asked) noticeboardStore.addComment(bike.id, 'Ja, den er ledig! Du kan hente i kveld.', 'u-emma', asked.id);
}
const sofa = noticeboardStore.create({ kind: 'GIVEAWAY', title: 'Gis bort: grå sofa', body: 'Tre-seter, litt slitt men god. Må hentes.', place: 'Nordre Ål', municipality: 'Lillehammer' } as never);
Object.assign(sofa, { authorProfileId: TEST_USER_ID, createdAt: hours(-15 * 24), stillAskedAt: hours(-2) });
const yr = chatRepository.sendMessage('c-emma', 'Det er meldt fint vær: https://www.yr.no/nb/værvarsel/daglig-tabell/1-2297810/Norge/Innlandet/Lillehammer/Lillehammer');
yr.authorProfileId = 'u-emma';
const myReviews = profileRepository.listReviewsForProfile(TEST_USER_ID);
if (myReviews[0]) Object.assign(myReviews[0], { imageUrls: ['https://images.unsplash.com/photo-1558904541-efa843a96f01?w=600', 'https://images.unsplash.com/photo-1599685315640-4a9ba2613f46?w=600'] });

// 2026-11-11 batch (0101): fast avtale, arrangementer, avstemning, kø, utlån, ferdigheter, fordeler, husstand, foresatt
extras.settings = { ...extras.settings, aiEnabled: true };
// Mine avtaler › Kommende (G8): upcoming avtaler for the preview, made like real instant bookings so the
// seeded tilbud other screens show stay untouched
const at = (days: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
for (const [listingId, when, text, confirmed] of [
  ['l-tilbyr-transport', at(1, 10), 'i morgen kl. 10:00', false],
  ['l-tilbyr-gressklipping', at(4, 17), 'kl. 17:00', true],
] as const) {
  try {
    const { proposalId } = chatRepository.instantBook(listingId);
    chatRepository.patchProposal(proposalId, { scheduledAt: when, scheduledText: text });
    chatRepository.patchAgreement(proposalId, { scheduledAt: when, scheduledText: text, ...(confirmed ? { helperConfirmedAt: hours(-2) } : {}) });
  } catch {
    // the listing changed or is my own: Kommende just shows fewer rows
  }
}
const flytt = chatRepository.getAgreement('p-martin-flytting');
if (flytt) Object.assign(flytt, { scheduledAt: hours(-6 * 24 + 2), repeatEveryDays: 14, repeatUntil: day(60) });
const lopp = noticeboardStore.create({
  kind: 'GENERAL',
  title: 'Loppemarked i Storgata',
  body: 'Rydd boden og ta med det du vil selge! Bord står klare fra kl. 11. Kaffe og kake til alle.',
  place: 'Sentrum',
  municipality: 'Lillehammer',
  eventType: 'LOPPEMARKED',
  eventAt: hours(4 * 24 + 3),
});
Object.assign(lopp, { id: 'n-loppis', authorProfileId: 'u-emma', imageUrl: 'https://images.unsplash.com/photo-1532635241-17e820acc59f?w=900', imageUrls: ['https://images.unsplash.com/photo-1532635241-17e820acc59f?w=900'] });
extras.rsvp[lopp.id] = { 'u-martin': 'GOING', 'u-andreas': 'GOING', 'u-jonas': 'MAYBE', [TEST_USER_ID]: 'GOING' };
extras.eventMessages = [
  { id: 'em-1', noticeId: lopp.id, authorProfileId: 'u-emma', body: 'Hei alle! Jeg har med to bord ekstra hvis noen trenger.', createdAt: hours(-20) },
  { id: 'em-2', noticeId: lopp.id, authorProfileId: 'u-martin', body: 'Supert, jeg tar ett. Kommer litt før 11.', createdAt: hours(-19) },
];
const quiz = noticeboardStore.create({ kind: 'GENERAL', title: 'Quizkveld i grendehuset', body: 'Lag på 2–4. Premie til vinnerne!', place: 'Nordre Ål', municipality: 'Lillehammer', eventType: 'QUIZ', eventAt: hours(9 * 24 + 8) });
Object.assign(quiz, { authorProfileId: 'u-andreas' });
const poll = noticeboardStore.create({
  kind: 'GENERAL',
  title: 'Når passer vårdugnaden best?',
  body: 'Styret i velforeningen vil gjerne vite hvilken helg flest kan.',
  place: 'Sentrum',
  municipality: 'Lillehammer',
  pollOptions: ['Lørdag 25. april', 'Søndag 26. april', 'Helgen etter'],
});
Object.assign(poll, { authorProfileId: 'u-martin', createdAt: hours(-30) });
extras.votes[poll.id] = { 'u-emma': 0, 'u-andreas': 0, 'u-jonas': 1 };
if (bike) {
  extras.queues[bike.id] = [{ profileId: 'u-andreas', status: 'OFFERED', createdAt: hours(-4) }];
  extras.reactions[bike.id] = [
    { profileId: 'u-martin', emoji: '👍' },
    { profileId: 'u-andreas', emoji: '👍' },
    { profileId: 'u-jonas', emoji: '🎉' },
  ];
}
extras.queues[sofa.id] = [
  { profileId: 'u-martin', status: 'OFFERED', createdAt: hours(-10) },
  { profileId: 'u-jonas', status: 'QUEUED', createdAt: hours(-8) },
];
extras.lendItems = [
  { id: 'li-1', ownerId: 'u-emma', title: 'Stige 3 meter', category: 'VERKTOY', note: 'Aluminium. Hentes på Stampesletta.', imageUrl: 'https://images.unsplash.com/photo-1597484661643-2f5fef640dd1?w=600', municipality: 'Lillehammer', active: true, createdAt: hours(-50) },
  { id: 'li-2', ownerId: 'u-martin', title: 'Tilhenger 750 kg', category: 'TRANSPORT', note: 'Med presenning og lysbrett. Vanlig førerkort holder.', municipality: 'Lillehammer', active: true, createdAt: hours(-80) },
  { id: 'li-3', ownerId: 'u-andreas', title: 'Høytrykksspyler', category: 'HAGE', municipality: 'Lillehammer', active: true, createdAt: hours(-90) },
  { id: 'li-4', ownerId: 'u-emma', title: 'Telt for fire', category: 'FRITID', municipality: 'Lillehammer', active: true, createdAt: hours(-100) },
  { id: 'li-5', ownerId: TEST_USER_ID, title: 'Vaffeljern', category: 'KJOKKEN', note: 'Hjerteformet. Ta det med tilbake rent.', municipality: 'Lillehammer', active: true, createdAt: hours(-40) },
];
extras.lendRequests = [
  { id: 'lr-1', itemId: 'li-5', itemTitle: 'Vaffeljern', ownerId: TEST_USER_ID, borrowerId: 'u-jonas', fromDate: day(3), toDate: day(4), note: 'Til bursdagen til datteren min!', status: 'PENDING', createdAt: hours(-3) },
  // my own loan of Emma's ladder: accepted, with where to pick it up (0104)
  { id: 'lr-2', itemId: 'li-1', itemTitle: 'Stige 3 meter', ownerId: 'u-emma', borrowerId: TEST_USER_ID, fromDate: day(2), toDate: day(3), note: 'Skal rense takrennene.', status: 'ACCEPTED', reply: 'Hentes i garasjen etter kl. 17. Den står til venstre for døra.', createdAt: hours(-20) },
  // the trailer is out today
  { id: 'lr-3', itemId: 'li-2', itemTitle: 'Tilhenger 750 kg', ownerId: 'u-martin', borrowerId: 'u-andreas', fromDate: day(0), toDate: day(1), status: 'ACCEPTED', createdAt: hours(-30) },
  // asked on the board: a «Lån ut» oppslag is a thing on Utlån too (0107)
  { id: 'lr-4', itemId: `li-${tool.id}`, itemTitle: tool.title, ownerId: TEST_USER_ID, borrowerId: 'u-emma', fromDate: day(5), toDate: day(7), note: 'Skal male gjerdet', status: 'PENDING', createdAt: hours(-1) },
];
extras.categoryJobs[TEST_USER_ID] = [
  { categorySlug: 'hage', jobs: 7 },
  { categorySlug: 'snomaking', jobs: 3 },
  { categorySlug: 'flytting', jobs: 1 },
];
extras.categoryJobs['u-andreas'] = [
  { categorySlug: 'montering', jobs: 12 },
  { categorySlug: 'maling', jobs: 5 },
];
const fjellbygg = partners.find((p) => p.id === 'p-main-2');
// the hovedpartner page (final 2027) shows its offer, about text, prices, hours and address
if (fjellbygg) Object.assign(fjellbygg, {
  helperOffer: '15 % på verktøy og maling for naboer som hjelper',
  helperOfferUntil: day(45),
  offer: '10 % på arbeid for MinNabo-brukere\nVis appen når du bestiller. Gjelder ut året.',
  about: 'Vi er et lite byggfirma fra Lillehammer som tar alt fra terrasser og tilbygg til små reparasjoner. Vi har fagbrev, gir fast pris før jobben starter og rydder etter oss.',
  address: 'Storgata 12, 2609 Lillehammer',
  phone: '+4761234567',
  email: 'post@fjellbygg.no',
  openingHours: 'Man–fre 07–16\nLør etter avtale',
  prices: [
    { name: 'Befaring', price: 'Gratis' },
    { name: 'Timepris snekker', price: '750 kr' },
    { name: 'Terrasse per m²', price: 'fra 2 400 kr' },
  ],
});
const bank = partners.find((p) => p.id === 'p-main-1');
if (bank) Object.assign(bank, { helperOffer: 'Gratis kaffe i kundesenteret' });
extras.partnerCodes = { 'p-main-2': 'NABO15', 'p-main-1': 'KAFFE' };
// the adult test person follows one youth, so «Ungdom jeg følger» shows in Meny
if (testPerson.get() !== 'youth') extras.guardian = { ...extras.guardian, youths: [{ id: 'link-1', name: 'Ola N.', age: 16 }] };
// the youth test person (G14) has a foresatt, so Meg › Foresatt and «Fjern koblingen» can be tried
if (testPerson.get() === 'youth') extras.guardian = { ...extras.guardian, youth: true, guardians: [{ id: 'link-g1', name: 'Frida Nordmann' }] };
extras.guardianYouths = [
  {
    id: 'u-ola',
    linkId: 'link-1',
    name: 'Ola Nordmann',
    age: 16,
    agreements: [
      { title: 'Måke snø i oppkjørselen', with: 'Kari Holm', scheduledAt: hours(26), place: 'Nordre Ål' },
      { title: 'Koble opp skriver og wifi', with: 'Kari Holm', scheduledAt: hours(74), place: 'Stampesletta' },
    ],
    trip: { startedAt: hours(-0.2), dueAt: hours(1) },
  },
];
// a review about the youth that waits for a moderator: Meg › Vurderinger shows «Til kontroll» without the words
extras.pendingReviews = [{ id: 'rv-wait-1', fromProfileId: 'u-emma', listingId: 'l-klippe-plen', createdAt: hours(-3) }];
// «Vis på norsk»: a message in English from Emma
const english = chatRepository.sendMessage('c-emma', 'Hi! I can bring my own lawn mower if that helps. Is Saturday morning okay?');
english.authorProfileId = 'u-emma';

// --- Fellesskap (0108) ---
// the test person is in Sentrum, and is a vert there, so «Nye naboer», husregler and «Fest» can be tried
neighbourhoodStore.joinById('nb-1', TEST_USER_ID);
community.hosts['nb-1'] = [TEST_USER_ID, 'u-emma'];
community.rules['nb-1'] = 'Hold det vennlig og lokalt. Ingen reklame.\nDel aldri full adresse – skriv omtrentlig område.\nHunder i bånd rundt lekeplassen.';
community.intros['nb-1'] = {
  'u-jonas': { intro: 'Jonas, flyttet hit i oktober med kona og to katter.', showAsNew: true, joinedAt: hours(-5 * 24) },
  'u-andreas': { intro: 'Andreas – snekker, hjelper gjerne med små reparasjoner.', showAsNew: true, joinedAt: hours(-12 * 24) },
};
community.myOrgs = ['org-lil-il'];
community.followedOrgs = ['org-lil-vel'];
const pet = noticeboardStore.create({ kind: 'GENERAL', topic: 'PET', title: 'Grå katt savnet ved Søre Ål', body: 'Pus har vært borte siden i går kveld. Grå med hvit pote, veldig snill.', place: 'Søre Ål', municipality: 'Lillehammer' });
Object.assign(pet, { authorProfileId: 'u-emma', createdAt: hours(-2) });
const outage = noticeboardStore.create({ kind: 'GENERAL', topic: 'OUTAGE', title: 'Strømmen er borte på Nordre Ål', body: 'Gikk for en halvtime siden. Noen andre?', place: 'Nordre Ål', municipality: 'Lillehammer' });
Object.assign(outage, { authorProfileId: 'u-martin', createdAt: hours(-1) });
community.metoo[outage.id] = ['u-jonas', 'u-andreas'];
const rec = noticeboardStore.create({ kind: 'GENERAL', topic: 'RECOMMEND', title: 'Beste frisør i sentrum?', body: 'Ny i byen og trenger en god frisør. Tips?', place: 'Sentrum', municipality: 'Lillehammer' });
Object.assign(rec, { authorProfileId: 'u-jonas', createdAt: hours(-26) });
const c1 = noticeboardStore.addComment(rec.id, 'Salong Hår i Storgata – alltid fornøyd!', 'u-emma');
noticeboardStore.addComment(rec.id, 'Prøv Klipp & Co ved Lilletorget.', 'u-andreas');
community.commentLikes[c1.id] = ['u-martin', 'u-andreas', 'u-jonas'];
const ride = noticeboardStore.create({ kind: 'GENERAL', topic: 'RIDE', title: 'Kjører til Hamar lørdag kl. 10', body: 'Plass til to. Tilbake rundt kl. 15.', place: 'Sentrum', municipality: 'Lillehammer' });
Object.assign(ride, { authorProfileId: 'u-andreas', createdAt: hours(-5) });
community.items[lopp.id] = [
  { id: 'ei-1', label: 'Bord og stoler', needed: 3, createdBy: 'u-emma', takers: [], takersIds: ['u-martin'] },
  { id: 'ei-2', label: 'Kaffe og kake', needed: null, createdBy: 'u-emma', takers: [], takersIds: ['u-andreas'] },
  { id: 'ei-3', label: 'Skjøteledning', needed: null, createdBy: 'u-emma', takers: [], takersIds: [] },
];
const neighbourOffer = partners.find((p) => p.id === 'p-main-2');
if (neighbourOffer) Object.assign(neighbourOffer, { offer: '10 % på maling og beis for alle naboer i november.\nSi at du kommer fra MinNabo.' });
// «Lokale partnere» (final 2027): lines of business make the category chips, and one lokal helt shows the middle rail
const partnerCats: Record<string, string> = { 'p-main-1': 'annet', 'p-main-2': 'montering', 'p-local-1': 'snekring', 'p-local-2': 'hage', 'p-local-3': 'transport', 'p-local-4': 'snekring' };
partners.forEach((p) => Object.assign(p, { categorySlug: partnerCats[p.id] ?? null }));
// The seed's local partners sit in other kommuner, and Fellesskap only shows partners in your own, so the test
// person in Lillehammer saw only the «Bli en lokal helt» / «Din bedrift?» cards. These are local to Lillehammer.
partners.push(
  { id: 'p-lil-hero-1', name: 'Bakeriet i Storgata', tagline: 'Gratis kaffe til dugnader i sentrum', url: null, logoUrl: null, municipality: 'Lillehammer', featured: false, localHero: true, categorySlug: 'annet', about: 'Lite familiebakeri som stiller med kaffe og boller når naboene rydder sammen.', offer: 'Gratis kaffe og boller til dugnader i sentrum.', address: 'Storgata 40, 2609 Lillehammer', openingHours: 'Man–lør 07–17' },
  { id: 'p-lil-hero-2', name: 'Lågen Sykkelverksted', tagline: 'Fikser barnesykler gratis hver vår', url: null, logoUrl: null, municipality: 'Lillehammer', featured: false, localHero: true, categorySlug: 'sykkel', about: 'Vi reparerer barnesykler gratis på vårdugnaden, og låner ut verktøy til naboer.', address: 'Mesnadalen 2, 2610 Lillehammer', openingHours: 'Tir–fre 10–17' },
  { id: 'p-lil-sup-1', name: 'Nordre Ål Maling', tagline: 'Maling og beis', url: null, logoUrl: null, municipality: 'Lillehammer', featured: false, categorySlug: 'maling' },
  { id: 'p-lil-sup-2', name: 'Kanten Rørservice', tagline: 'Rørlegger i Lillehammer', url: null, logoUrl: null, municipality: 'Lillehammer', featured: false, categorySlug: 'montering' },
  { id: 'p-lil-sup-3', name: 'Hage & Hekk Lillehammer', tagline: 'Hekkeklipp og plen', url: null, logoUrl: null, municipality: 'Lillehammer', featured: false, categorySlug: 'hage' },
);
const hero = partners.find((p) => p.id === 'p-local-2');
if (hero) Object.assign(hero, { localHero: true });

// --- Innboks (0109) ---
inbox.flags['c-fjellbygg'] = { pinnedAt: hours(-1) };
inbox.status['u-martin'] = { awayUntil: day(4), hideOnline: false, readReceipts: true };
inbox.scheduled.push({ id: 'sm-1', conversationId: 'c-emma', text: 'God morgen! Jeg er klar kl. 17 som avtalt.', sendAt: hours(16) });
chatDrafts.set('c-sara', 'Ja, jeg har drill og vater');

// --- Varsler 2027: something from today, so «Nye» shows ---
profileRepository.addNotifications([
  { id: 'n-t1', kind: 'NEW_MESSAGE', title: 'Ny melding fra Emma Larsen', body: '«Jeg er på vei, er der om 10 min»', createdAt: hours(-0.5), read: false, route: '/chat/c-emma', actor: actorOf(profiles.emma) },
  { id: 'n-t4', kind: 'NEW_OFFER', title: 'Nytt tilbud fra Emma Larsen', body: 'Emma har sendt et tilbud på «Klippe plen».', createdAt: hours(-1), read: false, route: '/tilbud/p-emma-klippe', actor: actorOf(profiles.emma) },
  { id: 'n-t2', kind: 'NEW_MATCH', title: 'Nytt oppdrag som passer deg', body: '«Klippe plen» i Nordre Ål', createdAt: hours(-1.5), read: false, route: '/oppdrag/l-klippe-plen' },
  { id: 'n-t3', kind: 'JOB_DAY', title: 'I morgen er det jobbdag', body: 'Hjelp med flytting kl. 10:00', createdAt: hours(-2), read: true, route: '/avtaler' },
  { id: 'n-y1', kind: 'COMPLETION_REQUESTED', title: 'Bekreft at jobben er gjort', body: 'Martin Solberg ba deg bekrefte «Hjelp med flytting».', createdAt: hours(-26), read: false, route: '/avtaler', actor: actorOf(profiles.martin) },
  { id: 'n-y2', kind: 'MODERATION', title: 'Oppføringen din er godkjent', body: '', createdAt: hours(-30), read: true, route: '/mine' },
]);

// --- G3: «Tilbud du har sendt» and the Oppdrag states – tilbud I gave, one of each kind ---
const giveDemo = (listingId: string, amountKr: number, message: string, priceKind: 'APPROX' | 'FIXED' = 'APPROX') => {
  const conv = chatRepository.findOrCreateConversationForListing(listingId);
  return chatRepository.sendProposal({ conversationId: conv.id, listingId, priceAmountMinor: amountKr * 100, priceKind, message });
};
giveDemo('l-vaskehjelp', 850, 'Jeg har vasket mange leiligheter før visning. Kan komme i morgen kl. 17.');
const accepted = giveDemo('l-montere-garderobe', 500, 'Har montert mange PAX-skap. Tar med verktøy.', 'FIXED');
chatRepository.patchProposal(accepted.id, { status: 'ACCEPTED', respondedAt: hours(-20) });
// Generated ids change on every page load; screenshot scripts read the ones they need here (preview only).
(globalThis as { __previewIds?: Record<string, string> }).__previewIds = { helperJobDay: accepted.id };
// …and open them inside the app: page.goto reloads, which makes new ids again.
(globalThis as { __previewNavigate?: (path: string) => void }).__previewNavigate = (path) => router.push(path as never);
const declined = giveDemo('l-beis-terrasse', 300, 'Kan komme lørdag formiddag.');
chatRepository.patchProposal(declined.id, { status: 'DECLINED', respondedAt: hours(-40), createdAt: hours(-60) });
// --- Final 2027 Hjem and Meldinger: «Haster nå» on Hjem, MinNabo's own row on top of Meldinger ---
const urgentJob = repositories.listings
  .list({ type: 'TASK_REQUEST' }, 'NEWEST')
  .find((l: { owner: { id: string } }) => l.owner.id !== TEST_USER_ID);
if (urgentJob) repositories.listings.replace({ ...urgentJob, urgentUntil: hours(20) });
minnaboStore.adminSends({ title: 'Slik får du svar raskere på oppdraget ditt', body: 'Et bilde og en pris gjør at naboene svarer før. Prøv på ditt neste oppdrag!' });

// --- 2027-01-02: something on every list, so everything can be tried ---
// Lists the app keeps on the phone are only filled when the key has never been written, so what you clear or add
// yourself stays that way after a reload.
const seedStorage = (key: string, value: unknown) => {
  if (typeof localStorage === 'undefined' || localStorage.getItem(key) !== null) return;
  localStorage.setItem(key, JSON.stringify(value));
};
// Lagrede: the saved stores are in memory in the preview (nothing reads them back from the phone)
for (const id of ['l-tilbyr-gressklipping', 'l-montere-garderobe', 'l-flytting']) if (!savedStore.has(id)) savedStore.toggle(id);
if (!savedSearchStore.list().length) {
  savedSearchStore.add('Snømåking', { type: 'TASK_REQUEST', query: 'snø' }, 'DISTANCE');
  savedSearchStore.add('Hagearbeid i Lillehammer', { type: 'TASK_REQUEST', categorySlug: 'hage' }, 'NEWEST', true);
}
seedStorage('minnabo.trustedContacts.v1', [
  { id: 'tc-1', name: 'Frida Berg', phone: '+4790011223', relation: 'Partner' },
  { id: 'tc-2', name: 'Ole Berg', phone: '+4791122334', relation: 'Bror' },
]);
seedStorage('minnabo.fellesSearch.recent.v1', ['dugnad', 'frisør', 'loppemarked']);
// «Du har et utkast» on Hjem and Mine › Utkast
seedStorage('minnabo.leggUt.drafts.v1', [
  { id: 'demo-draft', v: 2, step: 3, updatedAt: hours(-20), state: { ...emptyWizard('Lillehammer'), cat: 'snomaking', title: 'Måke innkjørselen', desc: 'Innkjørsel og trapp, ca. 40 m².', area: 'Nordre Ål' } },
]);

// Blokkerte: an extra demo person, so blocking hides no one the other screens need
profiles.tor = { ...profiles.jonas, id: 'u-tor', displayName: 'Tor Haugen', initials: 'TH', avatarUrl: undefined, completedTasks: 0 };
if (!safetyStore.isBlocked('u-tor')) safetyStore.toggleBlock('u-tor');

// Saved oppslag on Lagrede
if (bike && !noticeboardStore.savedIds().includes(bike.id)) noticeboardStore.toggleSaved(bike.id);
if (!noticeboardStore.savedIds().includes(lopp.id)) noticeboardStore.toggleSaved(lopp.id);

// Vurderinger on the helpers' profiles (their stats said 9 and 12 but the list was empty). Older than the
// 10-day reveal window, so they show without a review back.
const oldReview = (to: string, from: string, listingId: string, rating: number, comment: string, tags: string[], daysAgo: number) => {
  const r = profileRepository.submitReview({ agreementProposalId: `p-demo-${to}-${daysAgo}`, listingId, fromProfileId: from, toProfileId: to, rating, comment, tags });
  Object.assign(r, { createdAt: hours(-daysAgo * 24) });
  return r;
};
const emmaTop = oldReview('u-emma', 'u-martin', 'l-klippe-plen', 5, 'Emma klippet plenen og raket løv uten at jeg ba om det. Anbefales!', ['Punktlig', 'Grundig'], 14);
Object.assign(emmaTop, { reply: 'Tusen takk, Martin! Hjelper gjerne igjen.', repliedAt: hours(-13 * 24) });
oldReview('u-emma', TEST_USER_ID, 'l-male-gjerdet', 5, 'Kjempehyggelig og effektiv. Alt var ryddet etterpå.', ['Ryddig', 'Hyggelig'], 30);
oldReview('u-emma', 'u-andreas', 'l-vaskehjelp', 4, 'Bra jobb, kom litt senere enn avtalt men sa fra i god tid.', ['Grundig'], 60);
oldReview('u-andreas', 'u-emma', 'l-montere-garderobe', 5, 'Monterte tre PAX-skap på to timer. Proft!', ['Punktlig', 'Proff'], 20);
oldReview('u-andreas', 'u-martin', 'l-beis-terrasse', 5, 'Terrassen ser ny ut. Tok med eget verktøy.', ['Grundig'], 45);
oldReview('u-martin', 'u-emma', 'l-flytting', 4, 'Sterk og blid, flyttingen gikk raskt.', ['Hyggelig'], 25);

// Mine oppføringer: one of each state, not only «Male gjerdet»
const mine = (over: Partial<Listing> & Pick<Listing, 'id' | 'title' | 'type' | 'status'>): Listing => ({
  ...(repositories.listings.get('l-male-gjerdet') as Listing),
  createdAt: hours(-5 * 24),
  ...over,
});
seedListings.push(
  mine({
    id: 'l-mb-tilbyr',
    type: 'SERVICE_OFFER',
    title: 'Jeg kan hjelpe med data og mobil',
    status: 'ACTIVE',
    category: categories.find((c) => c.slug === 'data') ?? categories[0],
    priceMode: 'FROM',
    price: { amountMinor: 30000, currency: 'NOK' },
    images: [],
    task: undefined,
    offer: { about: 'Setter opp ny telefon, nettbrett, skriver og wifi. Tålmodig og forklarer gjerne.', experienceYears: 5, completedJobs: 4, services: ['Ny mobil', 'Skriver og wifi', 'Nettbank-hjelp'], availabilityText: 'Ettermiddager', availableWeekdays: [1, 3, 5] },
  }),
  mine({ id: 'l-mb-snomaking', title: 'Måke snø i oppkjørselen', type: 'TASK_REQUEST', status: 'AGREED', images: [], task: { description: 'Oppkjørsel og trapp, ca. 40 m². Spade og strøsand står ved døra.', scheduledText: 'Når det har snødd' }, category: categories.find((c) => c.slug === 'snomaking') ?? categories[0], createdAt: hours(-3 * 24) }),
  mine({ id: 'l-mb-rake', title: 'Rake løv i hagen', type: 'TASK_REQUEST', status: 'COMPLETED', images: [], task: { description: 'Løvet rakes i sekker. Rive finnes.', scheduledText: 'I oktober' }, category: categories.find((c) => c.slug === 'hage') ?? categories[0], createdAt: hours(-40 * 24) }),
  mine({ id: 'l-mb-utlopt', title: 'Bære ut gammel sofa', type: 'TASK_REQUEST', status: 'EXPIRED', images: [], task: { description: 'Tre-seter fra 2. etasje og ned til tilhengeren. Trenger to.', scheduledText: 'En kveld' }, category: categories.find((c) => c.slug === 'flytting') ?? categories[0], createdAt: hours(-60 * 24) }),
);

// «Selges» on Oppslagstavla (0191): for sale, given away, sold, and a buyer's chat with the item card
const chair = noticeboardStore.create({
  kind: 'GENERAL',
  title: 'Selges: Stokke Tripp Trapp',
  body: 'Hvit, med babysett. Noen små merker, ellers fin.',
  place: 'Nordre Ål',
  municipality: 'Lillehammer',
  sale: { price: 900, free: false, negotiable: true, condition: 'GOOD', category: 'KIDS', delivery: 'PICKUP' },
});
Object.assign(chair, { authorProfileId: 'u-emma', createdAt: hours(-6), imageUrl: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=900', imageUrls: ['https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=900'] });
noticeboardStore.addComment(chair.id, 'Er prisen fast?', 'u-martin');
// screenshot scripts open this sale's page directly (ids change on every load)
Object.assign((globalThis as { __previewIds?: Record<string, string> }).__previewIds ?? {}, { saleNotice: chair.id });
const skis = noticeboardStore.create({
  kind: 'GENERAL',
  title: 'Langrennski 170 cm',
  body: 'Fischer, brukt to sesonger. Bindinger NNN.',
  place: 'Sentrum',
  municipality: 'Lillehammer',
  sale: { price: 500, free: false, negotiable: false, condition: 'USED', category: 'SPORT', delivery: 'BOTH' },
});
Object.assign(skis, { authorProfileId: 'u-andreas', createdAt: hours(-30), imageUrl: 'https://images.unsplash.com/photo-1551524559-8af4e6624178?w=900' });
const plants = noticeboardStore.create({
  kind: 'GENERAL',
  title: 'Gis bort: stiklinger av monstera',
  body: 'Har mange. Ta med en pose.',
  place: 'Søre Ål',
  municipality: 'Lillehammer',
  sale: { free: true, negotiable: false, condition: 'NEW', category: 'HOME', delivery: 'PICKUP' },
});
Object.assign(plants, { authorProfileId: 'u-martin', createdAt: hours(-50) });
const myBike = noticeboardStore.create({
  kind: 'GENERAL',
  title: 'Selges: sparkesykkel',
  body: 'Lite brukt. Lader følger med.',
  place: 'Stampesletta',
  municipality: 'Lillehammer',
  sale: { price: 1500, free: false, negotiable: true, condition: 'LIKE_NEW', category: 'VEHICLE', delivery: 'PICKUP' },
});
Object.assign(myBike, { authorProfileId: TEST_USER_ID, createdAt: hours(-4 * 24), soldAt: hours(-20) });
try {
  const saleChat = chatRepository.findOrCreateConversationForNotice({ id: chair.id, title: chair.title, place: chair.place }, profiles.emma);
  chatRepository.sendMessage(saleChat.id, 'Hei! Er stolen fortsatt til salgs? Kan hente i kveld.');
  const answer = chatRepository.sendMessage(saleChat.id, 'Ja, den er ledig. Passer det etter kl. 18?');
  answer.authorProfileId = 'u-emma';
} catch {
  // the youth test person may not start every chat: the oppslag still shows
}

// Ukas bilde: a fuller week
community.areaPhotos.push(
  { id: 'ap-3', url: 'https://images.unsplash.com/photo-1477346611705-65d1883cee1e?w=1200', caption: 'Første snøen i Kanten', by: 'Martin', profileId: 'u-martin', likes: 3, mine: false, createdAt: hours(-24) },
  { id: 'ap-4', url: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=1200', caption: 'Solnedgang fra Nordseter', by: 'Andreas', profileId: 'u-andreas', likes: 5, mine: false, createdAt: hours(-3 * 24) },
  { id: 'ap-5', url: 'https://images.unsplash.com/photo-1418985991508-e47386d96a71?w=1200', caption: 'Rimfrost i hagen', by: 'Marius', profileId: TEST_USER_ID, likes: 2, mine: true, createdAt: hours(-5 * 24) },
);

// Preview only: «?previewFlags=businessRegistration,businessForm» turns flags on for this page load, so the boards
// behind a flag (For bedrifter) can be seen and screenshotted. Store builds never bundle this file.
if (typeof location !== 'undefined') {
  const wanted = new URLSearchParams(location.search).get('previewFlags')?.split(',') ?? [];
  for (const f of wanted) if (f in featureFlags) setFlagOverride(f as FeatureFlag, true);
}

export const apiClient = new TestClient();
export type { ApiClient } from '../../src/api/ApiClient';
