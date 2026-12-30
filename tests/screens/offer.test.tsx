import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { repositories } from '@mocks/data/repositories';
import { profileRepository } from '@mocks/data/profileRepository';
import { chatRepository } from '@mocks/data/chatRepository';
import { apiClient } from '@/api/client';
import { TabBar, type TabBarProps } from '@/components/TabBar';
import { OfferWizard, offerError } from '@/screens/LeggUt/OfferWizard';
import { OfferDetailScreen } from '@/screens/OfferDetailScreen';
import { experienceText, offerAvailability, weekdaysLabel } from '@/domain/offer';
import type { Listing } from '@/domain/types';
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
test('Legg ut asks what to post: an oppdrag, or what you can help with', async () => {
  const props = (): TabBarProps => ({
    state: { index: 0, routes: [{ key: 'index', name: 'index' }, { key: 'fellesskap', name: 'fellesskap' }, { key: 'innboks', name: 'innboks' }] },
    navigation: { navigate: jest.fn(), emit: jest.fn(() => ({ defaultPrevented: false })) },
  } as unknown as TabBarProps);
  await renderWithProviders(<TabBar {...props()} />);
  await fireEvent.press(screen.getByLabelText('Legg ut'));
  expect(await screen.findByText('Hva vil du legge ut?')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/^Jeg kan hjelpe\./));
  expect(router.push).toHaveBeenCalledWith('/legg-ut/tilbyr');
  await fireEvent.press(screen.getByLabelText('Legg ut'));
  await fireEvent.press(await screen.findByLabelText(/^Jeg trenger hjelp\./));
  expect(router.push).toHaveBeenCalledWith('/legg-ut');
});

test('Legg ut for a youth account shows the oppdrag card locked, and «Slik fungerer det» comes back with «Skjønner»', async () => {
  const { LeggUtChooser } = jest.requireActual('@/components/LeggUtChooser');
  const onPick = jest.fn();
  await renderWithProviders(<LeggUtChooser visible youth onClose={jest.fn()} onPick={onPick} />);
  const locked = screen.getByLabelText('Jeg trenger hjelp. Ikke for kontoer under 18 år.');
  expect(locked.props.accessibilityState).toEqual({ disabled: true });
  await fireEvent.press(screen.getByLabelText(/^Jeg kan hjelpe\./));
  expect(onPick).toHaveBeenCalledWith('offer');
  await fireEvent.press(screen.getByText('Slik fungerer det'));
  expect(screen.getByText('Naboer i nærheten sender tilbud.')).toBeTruthy();
  expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Skjønner'));
  expect(screen.getByText('Hva vil du legge ut?')).toBeTruthy();
});

// ------------------------------------------------------------
describe('the offer wizard', () => {
  test('each step says what is missing before moving on', () => {
    const f = {
      cat: null, services: [], title: '', about: '', years: 0, months: 0, equipment: '', photos: [], price: 'FROM' as const,
      amount: '', days: [], when: '', kommune: 'Lillehammer', area: '', km: 5,
    };
    expect(offerError(1, f)?.field).toBe('cat');
    expect(offerError(2, f)?.message).toBe('Skriv en tittel.');
    expect(offerError(2, { ...f, title: 'Plen' })).toMatchObject({ field: 'title', button: 'Litt lengre tittel' });
    expect(offerError(2, { ...f, title: 'Plenklipp', about: 'Kort' })?.field).toBe('about');
    expect(offerError(3, f)?.field).toBe('amount');
    expect(offerError(3, { ...f, price: 'BY_AGREEMENT' })).toBeNull();
    expect(offerError(4, f)?.field).toBe('days');
    expect(offerError(4, { ...f, days: [6] })?.field).toBe('area');
  });

  test('walks all five steps with a live preview, publishes a «Tilbyr hjelp» post and opens Publisert', async () => {
    await renderWithProviders(<OfferWizard />);
    expect(screen.getByText('Hva hjelper du med?')).toBeTruthy();
    expect(screen.getByLabelText('Steg 1 av 5')).toBeTruthy();
    expect(screen.getByLabelText('Forhåndsvisning, tom')).toBeTruthy();
    await fireEvent.press(screen.getByText('Velg det du kan'));
    expect(screen.getByText('Velg hva du kan hjelpe med.')).toBeTruthy();
    // a tapped category moves on by itself
    await fireEvent.press(screen.getByRole('radio', { name: 'Hage' }));
    expect(await screen.findByText('Fortell om hjelpen', {}, { timeout: 3000 })).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Plenklipp og hekk');
    await fireEvent.press(screen.getByText('Fortell litt mer'));
    expect(screen.getByText('Skriv minst 20 tegn.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Om hjelpen'), 'Jeg har klipt plener i nabolaget i fem år.');
    await fireEvent.press(screen.getByText('Eget utstyr'));
    await fireEvent.press(screen.getByText('Neste: Pris'));

    // Pris opens on «Fra-pris» with 300 kr filled in
    expect(screen.getByText('Hva tar du?')).toBeTruthy();
    expect(screen.getByLabelText('Laveste pris i kroner').props.value).toBe('300');
    expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Neste: Når'));

    expect(screen.getByText('Når og hvor?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Velg dager'));
    expect(screen.getByText('Velg minst én dag.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Helg'));
    await fireEvent.press(screen.getByLabelText('Lengre reisevei'));
    await fireEvent.press((await screen.findAllByRole('radio', { name: 'Nordre Ål' }))[0]);
    expect(screen.getByLabelText(/^Forhåndsvisning: Hage, Plenklipp og hekk, Helg, Nordre Ål, Fra 300/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Se over'));

    expect(screen.getByText('Ser alt riktig ut?')).toBeTruthy();
    expect(screen.getByText('Klar til publisering')).toBeTruthy();
    expect(screen.getAllByText('Ledig helg').length).toBeGreaterThan(0);
    expect(screen.getByText('Nordre Ål, Lillehammer · inntil 6 km')).toBeTruthy();
    await fireEvent.press(screen.getByText('Publiser'));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/legg-ut\/publisert\?id=/)));
    const mine = repositories.listings.ownedBy(ME).find((l) => l.title === 'Plenklipp og hekk')!;
    expect(mine.type).toBe('SERVICE_OFFER');
    expect(mine.priceMode).toBe('FROM');
    expect(mine.price?.amountMinor).toBe(30000);
    expect(mine.offer).toMatchObject({
      availableWeekdays: [0, 6],
      maxDistanceKm: 6,
      about: 'Jeg har klipt plener i nabolaget i fem år. Jeg har med eget utstyr.',
    });
  });

  test('switching price type keeps what was typed, and «Etter avtale» needs no amount', async () => {
    await renderWithProviders(<OfferWizard />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Hage' }));
    await screen.findByText('Fortell om hjelpen', {}, { timeout: 3000 });
    await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Plenklipp');
    await fireEvent.changeText(screen.getByLabelText('Om hjelpen'), 'Jeg klipper plener hver uke om sommeren.');
    await fireEvent.press(screen.getByText('Neste: Pris'));
    await fireEvent.changeText(screen.getByLabelText('Laveste pris i kroner'), '450');
    await fireEvent.press(screen.getByRole('radio', { name: 'Timepris. Per time' }));
    expect(screen.getByLabelText('Pris per time i kroner').props.value).toBe('250');
    await fireEvent.press(screen.getByRole('radio', { name: 'Fra-pris. Laveste pris' }));
    expect(screen.getByLabelText('Laveste pris i kroner').props.value).toBe('450');
    await fireEvent.press(screen.getByRole('radio', { name: 'Etter avtale. Dere avtaler' }));
    expect(screen.getByText('Dere finner prisen sammen')).toBeTruthy();
    expect(screen.getByText('Neste: Når')).toBeTruthy();
  });

  test('closing asks first, and «Avslutt» leaves without posting', async () => {
    const create = jest.spyOn(apiClient, 'createListing');
    await renderWithProviders(<OfferWizard />);
    await fireEvent.press(screen.getByLabelText('Lukk'));
    expect(screen.getByText('Avslutte uten å publisere?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Avslutt'));
    expect(create).not.toHaveBeenCalled();
    create.mockRestore();
  });

  test('editing an offer opens on Se over and «Lagre endringer» shows «Til tilbudet»', async () => {
    const o = { ...anOffer(), owner: { ...anOffer().owner, id: ME } };
    repositories.listings.replace(o);
    expoRouter.useLocalSearchParams = () => ({ rediger: o.id });
    const update = jest.spyOn(apiClient, 'updateOffer');
    await renderWithProviders(<OfferWizard />);
    expect(await screen.findByText('Ser alt riktig ut?')).toBeTruthy();
    expect(screen.getByText('Rediger tilbudet')).toBeTruthy();
    await fireEvent.press(screen.getByText('Lagre endringer'));
    await waitFor(() => expect(update).toHaveBeenCalledWith(o.id, expect.objectContaining({ title: o.title })));
    await fireEvent.press(await screen.findByText('Til tilbudet'));
    expect(router.push).not.toHaveBeenCalledWith(expect.stringMatching(/publisert/));
    update.mockRestore();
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
    (router.canGoBack as jest.Mock).mockReturnValueOnce(false);
    await renderWithProviders(<Route />);
    await fireEvent.press((await screen.findAllByLabelText('Tilbake'))[0]);
    expect(router.replace).toHaveBeenCalledWith('/');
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
    await expect(apiClient.updateOffer(o.id, { ...o, offer: { ...o.offer!, about: 'Kort' } })).rejects.toThrow(/minst 20 tegn/);
    const saved = await apiClient.updateOffer(o.id, { ...o, title: 'Plenklipp hver uke' });
    expect(saved.title).toBe('Plenklipp hver uke');
    expect(chatRepository).toBeTruthy();
  });
});

// ------------------------------------------------------------
// Youth accounts may post «Tilbyr hjelp» in the youth categories only (0084)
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
