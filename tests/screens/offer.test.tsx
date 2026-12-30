import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { repositories } from '@mocks/data/repositories';
import { profileRepository } from '@mocks/data/profileRepository';
import { chatRepository } from '@mocks/data/chatRepository';
import { apiClient } from '@/api/client';
import { TabBar, type TabBarProps } from '@/components/TabBar';
import { OfferWizard, offerError } from '@/screens/LeggUt/OfferWizard';
import { daysLabel, emptyOffer, offerDraft, offerFromListing, offerListing, offerPriceText, offerWhenText, type Form } from '@/screens/LeggUt/offerModel';
import { OfferDetailScreen } from '@/screens/OfferDetailScreen';
import { experienceText, offerAvailability, weekdaysLabel } from '@/domain/offer';
import type { Listing } from '@/domain/types';
import { groupThousands } from '@/domain/price';
import { renderWithProviders } from '../testUtils';

const ME = profileRepository.currentUserId;
const expoRouter = jest.requireMock('expo-router');
const realParams = expoRouter.useLocalSearchParams;
beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  expoRouter.useLocalSearchParams = realParams;
  jest.restoreAllMocks();
});

const anOffer = (): Listing => repositories.listings.list({ type: 'SERVICE_OFFER' })[0];

// ------------------------------------------------------------
describe('days and price read naturally', () => {
  test('weekdays', () => {
    expect(weekdaysLabel([1, 2, 3, 4, 5])).toBe('Hverdager');
    expect(weekdaysLabel([6, 0])).toBe('Helg');
    expect(weekdaysLabel([0, 1, 2, 3, 4, 5, 6])).toBe('Alle dager');
    expect(weekdaysLabel([1, 3])).toBe('Man, ons');
    expect(weekdaysLabel([])).toBeNull();
  });
  test('experience in years and months', () => {
    expect(experienceText(0)).toBeNull();
    expect(experienceText(8)).toBe('8 mnd');
    expect(experienceText(12)).toBe('1 år');
    expect(experienceText(18)).toBe('1 år og 6 mnd');
  });
  test('the line under an offer card', () => {
    expect(offerAvailability({ offer: { about: '', services: [], availableWeekdays: [6, 0], availabilityText: 'Etter kl. 16' } })).toBe('Ledig helg · Etter kl. 16');
    expect(offerAvailability({ offer: { about: '', services: [], availableWeekdays: [1, 2, 3, 4, 5] } })).toBe('Ledig hverdager');
  });
});

// ------------------------------------------------------------
test('the raised «+» opens «Hva vil du legge ut?»', async () => {
  const props = (): TabBarProps => ({
    state: { index: 0, routes: [{ key: 'index', name: 'index' }, { key: 'fellesskap', name: 'fellesskap' }, { key: 'innboks', name: 'innboks' }] },
    navigation: { navigate: jest.fn(), emit: jest.fn(() => ({ defaultPrevented: false })) },
  } as unknown as TabBarProps);
  await renderWithProviders(<TabBar {...props()} />);
  await fireEvent.press(screen.getByLabelText('Legg ut'));
  expect(router.push).toHaveBeenCalledWith('/legg-ut/velg');
});

// ------------------------------------------------------------
describe('the offer form', () => {
  const blank = (): Form => ({ ...emptyOffer('Lillehammer') });

  test('each step says what is missing, with the final design\'s words', () => {
    const f = blank();
    expect(offerError(1, f)?.field).toBe('cat');
    expect(offerError(1, { ...f, cat: 'hage' })).toMatchObject({ field: 'sug', message: 'Velg minst én tjeneste du tilbyr.' });
    expect(offerError(2, f)).toMatchObject({ field: 'title', message: 'Tittelen trenger minst 5 tegn.' });
    expect(offerError(2, { ...f, title: 'Plenklipp', about: 'Kort' })).toMatchObject({ field: 'desc', message: 'Skriv minst 10 tegn. Du har 4.' });
    expect(offerError(2, { ...f, title: 'Plenklipp', about: 'Klipper plen' })).toBeNull();
    expect(offerError(3, f)?.message).toBe('Velg minst én dag.');
    expect(offerError(4, f)?.message).toBe('Velg et område.');
    expect(offerError(5, f)?.message).toBe('Velg en pristype.');
    expect(offerError(5, { ...f, price: 'FROM' })?.field).toBe('amount');
    expect(offerError(5, { ...f, price: 'BY_AGREEMENT' })).toBeNull();
  });

  test('the price and the days read as in the design', () => {
    expect(offerPriceText({ price: 'FROM', amount: '300' })).toBe('Fra 300 kr');
    expect(offerPriceText({ price: 'HOURLY', amount: '450' })).toBe('450 kr/t');
    expect(offerPriceText({ price: 'FIXED', amount: '1200' })).toBe(`${groupThousands(1200)} kr`);
    expect(offerPriceText({ price: 'BY_AGREEMENT', amount: '' })).toBe('Etter avtale');
    expect(offerPriceText({ price: 'FROM', amount: '' })).toBe('');
    expect(daysLabel([1, 2, 3, 4, 5])).toBe('Hverdager');
    expect(daysLabel([6, 0])).toBe('Helg');
    expect(offerWhenText({ days: [1, 2, 3, 4, 5], ot: ['Før kl. 8'], kv: true })).toBe('Hverdager · før kl. 8 · kort varsel');
  });

  test('chips, areas and older free text survive a save and an edit', () => {
    const f: Form = {
      ...blank(), cat: 'hage', services: ['Hagearbeid'], title: 'Plenklipp', about: 'Klipper plener hver uke.',
      exp: ['Har bil'], equipment: 'Gressklipper med oppsamler', days: [6, 0], ot: ['Dagtid'], kv: true, when: 'Ikke i juli',
      price: 'FROM', amount: '300', areas: ['Nordre Ål', 'Søre Ål'], km: 5,
    };
    const l = offerListing(f, repositories.listings.list({ type: 'SERVICE_OFFER' })[0].owner);
    expect(l.location.place).toBe('Nordre Ål, Søre Ål');
    expect(l.offer).toMatchObject({ equipmentText: 'Har bil · Gressklipper med oppsamler', availabilityText: 'Dagtid, kort varsel · Ikke i juli', maxDistanceKm: 5 });
    const back = offerFromListing(l);
    expect(back).toMatchObject({ exp: ['Har bil'], equipment: 'Gressklipper med oppsamler', ot: ['Dagtid'], kv: true, when: 'Ikke i juli', areas: ['Nordre Ål', 'Søre Ål'], price: 'FROM', amount: '300' });
  });
});

/** Step 1 → 2: Hage, «Hagearbeid», «Neste: Om hjelpen». */
async function toAbout() {
  await fireEvent.press(screen.getAllByRole('radio', { name: 'Hage' })[0]);
  await fireEvent.press(screen.getByText('Hagearbeid'));
  await fireEvent.press(screen.getByText('Neste: Om hjelpen'));
  expect(screen.getByText('Fortell om hjelpen')).toBeTruthy();
}

describe('the offer wizard', () => {
  beforeEach(async () => {
    await offerDraft.clear();
  });

  test('walks all six steps, publishes a «Tilbyr hjelp» post and opens Publisert', async () => {
    await renderWithProviders(<OfferWizard />);
    expect(screen.getByText('Hva kan du hjelpe med?')).toBeTruthy();
    expect(screen.getByText('Steg 1 av 6 · Kategori')).toBeTruthy();
    await fireEvent.press(screen.getByText('Neste: Om hjelpen'));
    expect(screen.getByText('Velg en kategori.')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('radio', { name: 'Hage' })[0]);
    await fireEvent.press(screen.getByText('Neste: Om hjelpen'));
    expect(screen.getByText('Velg minst én tjeneste du tilbyr.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Hagearbeid'));
    await fireEvent.press(screen.getByText('Neste: Om hjelpen'));

    await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Plenklipp og hekk');
    await fireEvent.changeText(screen.getByLabelText('Beskrivelse'), 'Kort');
    await fireEvent.press(screen.getByText('Neste: Når'));
    expect(screen.getByText('Skriv minst 10 tegn. Du har 4.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Beskrivelse'), 'Jeg klipper plener i nabolaget.');
    await fireEvent.press(screen.getByText('Har med eget utstyr'));
    await fireEvent.press(screen.getByText('Neste: Når'));

    expect(screen.getByText('Når kan du?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Neste: Område'));
    expect(screen.getByText('Velg minst én dag.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Helg'));
    await fireEvent.press(screen.getByText('Neste: Område'));

    expect(screen.getByText('Hvor kan du hjelpe?')).toBeTruthy();
    await fireEvent.press(await screen.findByText('Nordre Ål'));
    await fireEvent.press(screen.getByRole('radio', { name: '5 km' }));
    await fireEvent.press(screen.getByText('Neste: Pris'));

    expect(screen.getByText('Hva tar du?')).toBeTruthy();
    expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Se over'));
    expect(screen.getByText('Velg en pristype.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Fra-pris' }));
    await fireEvent.changeText(screen.getByLabelText('Laveste pris i kroner'), '300');
    await fireEvent.press(screen.getByText('Se over'));

    expect(screen.getByText('Se over før du legger ut')).toBeTruthy();
    expect(screen.getByText('Klar til publisering')).toBeTruthy();
    expect(screen.getByText('Hage · hagearbeid')).toBeTruthy();
    expect(screen.getByText('Helg')).toBeTruthy();
    expect(screen.getByText('Nordre Ål · 5 km')).toBeTruthy();
    expect(screen.getAllByText('Fra 300 kr').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText('Publiser'));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/legg-ut\/publisert\?id=/)));
    const mine = repositories.listings.ownedBy(ME).find((l) => l.title === 'Plenklipp og hekk')!;
    expect(mine.type).toBe('SERVICE_OFFER');
    expect(mine.priceMode).toBe('FROM');
    expect(mine.price?.amountMinor).toBe(30000);
    expect(mine.location.place).toBe('Nordre Ål');
    expect(mine.offer).toMatchObject({ availableWeekdays: [0, 6], maxDistanceKm: 5, services: ['Hagearbeid'], about: 'Jeg klipper plener i nabolaget.' });
  });

  test('«Neste» with an error scrolls to the field and puts the cursor in it', async () => {
    const MockNative = jest.requireActual('@react-native/jest-preset/jest/MockNativeMethods').default;
    const scrollTo = (ScrollView.prototype as unknown as { scrollTo: jest.Mock }).scrollTo;
    await renderWithProviders(<OfferWizard />);
    await toAbout();
    await fireEvent(screen.getByLabelText('Beskrivelse'), 'layout', { nativeEvent: { layout: { x: 0, y: 380, width: 350, height: 140 } } });
    await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Plenklipp');
    scrollTo.mockClear();
    MockNative.focus.mockClear();
    await fireEvent.press(screen.getByText('Neste: Når'));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 380 - 96, animated: true }));
    expect(MockNative.focus).toHaveBeenCalled();
  });

  test('«Endre» on Se over goes to that step and «Tilbake til oversikten» comes back', async () => {
    const o = { ...anOffer(), owner: { ...anOffer().owner, id: ME } };
    repositories.listings.replace(o);
    expoRouter.useLocalSearchParams = () => ({ rediger: o.id });
    await renderWithProviders(<OfferWizard />);
    expect(await screen.findByRole('header', { name: 'Rediger tilbudet' }, { timeout: 3000 })).toBeTruthy();
    // The header shows while the offer is still loading; Se over only has its buttons once it has.
    await fireEvent.press(await screen.findByLabelText('Endre pris', {}, { timeout: 5000 }));
    expect(screen.getByText('Hva tar du?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Tilbake til oversikten'));
    expect(screen.getByText('Lagre endringer')).toBeTruthy();
  });

  test('switching price type keeps what was typed, and «Avtale» needs no amount', async () => {
    const o = { ...anOffer(), owner: { ...anOffer().owner, id: ME } };
    repositories.listings.replace(o);
    expoRouter.useLocalSearchParams = () => ({ rediger: o.id });
    await renderWithProviders(<OfferWizard />);
    await screen.findByText('Lagre endringer', {}, { timeout: 3000 });
    await fireEvent.press(screen.getByLabelText(/^(Endre|Fyll inn) pris$/));
    await fireEvent.press(screen.getByRole('radio', { name: 'Fra-pris' }));
    await fireEvent.changeText(screen.getByLabelText('Laveste pris i kroner'), '450');
    await fireEvent.press(screen.getByRole('radio', { name: 'Per time' }));
    await fireEvent.changeText(screen.getByLabelText('Pris per time i kroner'), '250');
    await fireEvent.press(screen.getByRole('radio', { name: 'Fra-pris' }));
    expect(screen.getByLabelText('Laveste pris i kroner').props.value).toBe('450');
    await fireEvent.press(screen.getByRole('radio', { name: 'Avtale' }));
    expect(screen.queryByLabelText('Laveste pris i kroner')).toBeNull();
    await fireEvent.press(screen.getByText('Tilbake til oversikten'));
    expect(screen.getAllByText('Etter avtale').length).toBeGreaterThan(0);
  });

  test('«Lagre» keeps one draft on the phone', async () => {
    await renderWithProviders(<OfferWizard />);
    await toAbout();
    await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Plenklipp');
    await fireEvent.press(screen.getByText('Lagre'));
    await waitFor(async () => expect((await offerDraft.load())?.form).toMatchObject({ cat: 'hage', title: 'Plenklipp', services: ['Hagearbeid'] }));
    expect((await offerDraft.load())?.step).toBe(2);
  });

  test('?utkast=1 opens the saved draft on its step', async () => {
    await offerDraft.save({ ...emptyOffer('Lillehammer'), cat: 'hage', services: ['Hagearbeid'], title: 'Plenklipp' }, 2);
    expoRouter.useLocalSearchParams = () => ({ utkast: '1' });
    await renderWithProviders(<OfferWizard />);
    expect(await screen.findByText('Fortell om hjelpen')).toBeTruthy();
    expect(screen.getByLabelText('Tittel').props.value).toBe('Plenklipp');
  });

  test('closing asks first; «Forkast» leaves without posting or saving', async () => {
    const create = jest.spyOn(apiClient, 'createListing');
    await renderWithProviders(<OfferWizard />);
    await fireEvent.press(screen.getByLabelText('Lukk'));
    expect(screen.getByText('Lukke uten å publisere?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Forkast'));
    expect(create).not.toHaveBeenCalled();
    expect(await offerDraft.load()).toBeNull();
  });

  test('editing an offer opens on Se over and «Lagre endringer» shows «Til tilbudet»', async () => {
    const o = { ...anOffer(), owner: { ...anOffer().owner, id: ME } };
    repositories.listings.replace(o);
    expoRouter.useLocalSearchParams = () => ({ rediger: o.id });
    const update = jest.spyOn(apiClient, 'updateOffer');
    await renderWithProviders(<OfferWizard />);
    expect(await screen.findByRole('header', { name: 'Rediger tilbudet' }, { timeout: 3000 })).toBeTruthy();
    await fireEvent.press(await screen.findByText('Lagre endringer', {}, { timeout: 5000 }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(o.id, expect.objectContaining({ title: o.title })));
    await fireEvent.press(await screen.findByText('Til tilbudet'));
    expect(router.push).not.toHaveBeenCalledWith(expect.stringMatching(/publisert/));
  });

  test('an offer that can\'t be loaded for editing says so and can try again', async () => {
    expoRouter.useLocalSearchParams = () => ({ rediger: 'missing-offer' });
    jest.spyOn(apiClient, 'getListing').mockRejectedValue(new Error('nett'));
    await renderWithProviders(<OfferWizard />);
    expect(await screen.findByText('Kunne ikke hente oppføringen.', {}, { timeout: 5000 })).toBeTruthy();
  });
});

// ------------------------------------------------------------
describe('the offer page', () => {
  test('a nabo asks for help: «Ny samtale» opens with the helper (the chat starts with the first message)', async () => {
    const o = anOffer();
    await renderWithProviders(<OfferDetailScreen listing={o} onBack={() => undefined} />);
    expect(screen.getByText(o.title)).toBeTruthy();
    expect(screen.getAllByText('Tilbyr hjelp').length).toBeGreaterThan(0);
    expect(screen.getByText(/Pris og betaling avtales direkte/)).toBeTruthy();
    expect(screen.getByText('Bekreftet med Vipps')).toBeTruthy();
    await fireEvent.press(screen.getByText('Spør om hjelp'));
    expect(router.push).toHaveBeenCalledWith(`/chat/start?listing=${o.id}`);
  });

  test('the job count comes from the helper’s profile record, not a number stored on the offer', async () => {
    const base = anOffer();
    const o: Listing = { ...base, owner: { ...base.owner, completedTasks: 23 }, offer: { ...base.offer!, completedJobs: 38 } };
    await renderWithProviders(<OfferDetailScreen listing={o} onBack={() => undefined} />);
    expect(screen.getByLabelText(/^23 /)).toBeTruthy();
    expect(screen.queryByLabelText(/^38 /)).toBeNull();
  });

  test('a youth account sees «Kun for voksne» instead of «Spør om hjelp»', async () => {
    jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' } as never);
    await renderWithProviders(<OfferDetailScreen listing={anOffer()} onBack={() => undefined} />);
    expect(await screen.findByText('Kun for voksne')).toBeTruthy();
    expect(screen.getByText('Med ungdomskonto kan du ikke bestille hjelp.')).toBeTruthy();
    expect(screen.queryByText('Spør om hjelp')).toBeNull();
  });

  test('on my own offer: Rediger, no «Spør om hjelp», no report row', async () => {
    const o = { ...anOffer(), owner: { ...anOffer().owner, id: ME } };
    await renderWithProviders(<OfferDetailScreen listing={o} onBack={() => undefined} />);
    expect(screen.getByText('Dette er tilbudet ditt')).toBeTruthy();
    expect(screen.queryByText('Spør om hjelp')).toBeNull();
    await fireEvent.press(screen.getByText('Rediger'));
    expect(router.push).toHaveBeenCalledWith(`/legg-ut/tilbyr?rediger=${o.id}`);
    expect(screen.queryByTestId('report-link')).toBeNull();
    expect(screen.queryByLabelText('Lagre oppføringen')).toBeNull();
  });

  test('the ⋯ menu shares, opens the helper\'s profile and reports – the report has five reasons and no free text', async () => {
    const o = anOffer();
    const first = o.owner.displayName.split(' ')[0];
    await renderWithProviders(<OfferDetailScreen listing={o} onBack={() => undefined} />);
    await fireEvent.press(screen.getAllByLabelText('Flere valg')[0]);
    expect(await screen.findByText('Del oppføringen')).toBeTruthy();
    await fireEvent.press(screen.getByText(`Se profilen til ${first}`));
    expect(router.push).toHaveBeenCalledWith(`/profil/${o.owner.id}`);
    await fireEvent.press(screen.getByTestId('report-link'));
    expect(await screen.findByText('Hva er galt?')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(screen.queryByText('Fortell mer (valgfritt)')).toBeNull();
    await fireEvent.press(screen.getByText('Send rapport'));
    expect(screen.getByText('Velg en grunn')).toBeTruthy();
  });

  test('«Trygt for begge» opens three tips in an information sheet with ✕', async () => {
    await renderWithProviders(<OfferDetailScreen listing={anOffer()} onBack={() => undefined} />);
    await fireEvent.press(screen.getByTestId('safe-link'));
    expect(await screen.findByText('Avtal alt i MinNabo')).toBeTruthy();
    expect(screen.getByText('Da har dere det skriftlig.')).toBeTruthy();
    expect(screen.getByText('Del aldri koder fra Vipps eller banken')).toBeTruthy();
    expect(screen.getAllByLabelText('Lukk').length).toBeGreaterThan(0);
    expect(screen.queryByText('Flere råd')).toBeNull();
  });

  test('the price row and the bar read the post\'s one price, with the payment note', async () => {
    const o = { ...anOffer(), priceMode: 'FROM' as const, price: { amountMinor: 30000, currency: 'NOK' as const } };
    await renderWithProviders(<OfferDetailScreen listing={o} onBack={() => undefined} />);
    expect(screen.getByText('Fra 300 kr')).toBeTruthy();
    expect(screen.getByText('300 kr')).toBeTruthy();
    expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
  });

  test('a deep link with no history goes back to Hjem', async () => {
    const o = anOffer();
    const { default: Route } = jest.requireActual('../../app/oppdrag/[id]');
    expoRouter.useLocalSearchParams = () => ({ id: o.id });
    // for the whole test, not once: renders before the press may ask canGoBack too
    const canGoBack = router.canGoBack as jest.Mock;
    const before = canGoBack.getMockImplementation();
    canGoBack.mockImplementation(() => false);
    try {
      await renderWithProviders(<Route />);
      // wait for the loaded page: under a full test run the loading skeleton's own back button can still be there
      await screen.findAllByText(o.title);
      await fireEvent.press((await screen.findAllByLabelText('Tilbake'))[0]);
      await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    } finally {
      canGoBack.mockImplementation(before ?? (() => true));
    }
  });
});

// ------------------------------------------------------------
describe('the rules (as in 0076)', () => {
  test('on an offer only the helper sends a tilbud; the one asking writes a message', async () => {
    const o = anOffer();
    const conv = await apiClient.startConversationForListing(o.id);
    await expect(
      apiClient.sendProposal({ conversationId: conv.id, listingId: o.id, priceAmountMinor: 30000 } as never),
    ).rejects.toThrow('Det er den som tilbyr hjelpen som sender tilbud her.');
  });

  test('an avtale never closes an offer: it stays open for the next nabo', () => {
    const o = anOffer();
    repositories.listings.setStatus(o.id, 'AGREED');
    repositories.listings.setStatus(o.id, 'COMPLETED');
    expect(repositories.listings.get(o.id)?.status).toBe(o.status);
    // pausing still works
    repositories.listings.setStatus(o.id, 'PAUSED');
    expect(repositories.listings.get(o.id)?.status).toBe('PAUSED');
  });

  test('editing an offer keeps its rules', async () => {
    const o = { ...anOffer(), owner: { ...anOffer().owner, id: ME } };
    repositories.listings.replace(o);
    await expect(apiClient.updateOffer(o.id, { ...o, offer: { ...o.offer!, about: 'Kort' } })).rejects.toThrow(/minst 10 tegn/);
    const saved = await apiClient.updateOffer(o.id, { ...o, title: 'Plenklipp hver uke' });
    expect(saved.title).toBe('Plenklipp hver uke');
    expect(chatRepository).toBeTruthy();
  });
});

// ------------------------------------------------------------
// Youth accounts may post «Tilbyr hjelp» in every category (changed 2026-11-07)
// ------------------------------------------------------------
test('a youth sees every category in «Tilby hjelp» (changed 2026-11-07)', async () => {
  jest
    .spyOn(apiClient, 'getMyAccount')
    .mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '+47 ••• •• 518' });
  await renderWithProviders(<OfferWizard />);
  await fireEvent.press(await screen.findByText(/^Alle \d+ kategorier$/));
  for (const c of ['Rengjøring', 'Hage', 'Dyrepass', 'Datahjelp', 'Snømåking', 'Montering', 'Barnevakt']) expect(screen.getAllByRole('radio', { name: c }).length).toBeGreaterThan(0);
  jest.restoreAllMocks();
});
