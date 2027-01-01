/**
 * «Hva vil du legge ut?» (design/final-2027/source/Ny-LeggUtValg.html), Publisert (Ny-Publisert, + Tilbyr) and
 * «Til Fellesskap» opening the Fellesskap composer.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { LeggUtValgScreen, savedWhen } from '@/screens/LeggUt/LeggUtValgScreen';
import { PublishedScreen, publishedMeta, publishedPrice } from '@/screens/LeggUt/PublishedScreen';
import { FellesskapScreen } from '@/screens/FellesskapScreen';
import { emptyWizard, wizardDraft } from '@/screens/LeggUt/wizardModel';
import { emptyOffer, offerDraft } from '@/screens/LeggUt/offerModel';
import { repositories } from '@mocks/data/repositories';
import type { Listing } from '@/domain/types';
import { renderWithProviders } from '../testUtils';

const expoRouter = jest.requireMock('expo-router');
const realParams = expoRouter.useLocalSearchParams;
const youth = () =>
  jest
    .spyOn(apiClient, 'getMyAccount')
    .mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' } as never);

beforeEach(async () => {
  jest.clearAllMocks();
  await wizardDraft.clear();
  await offerDraft.clear();
});
afterEach(() => {
  expoRouter.useLocalSearchParams = realParams;
  jest.restoreAllMocks();
});

// ------------------------------------------------------------
// Hva vil du legge ut?
// ------------------------------------------------------------
describe('Hva vil du legge ut?', () => {
  test('«Jeg trenger hjelp» opens the oppdrag wizard and «Jeg kan hjelpe» the offer wizard, in place of the chooser', async () => {
    await renderWithProviders(<LeggUtValgScreen />);
    expect(screen.getByRole('header', { name: 'Hva vil du legge ut?' })).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Jeg trenger hjelp. Få tilbud fra naboer'));
    expect(router.replace).toHaveBeenCalledWith('/legg-ut');
    await fireEvent.press(screen.getByLabelText('Jeg kan hjelpe. Naboer tar kontakt med deg'));
    expect(router.replace).toHaveBeenCalledWith('/legg-ut/tilbyr');
  });

  test('a youth account sees «Jeg trenger hjelp» locked but can still offer help', async () => {
    youth();
    await renderWithProviders(<LeggUtValgScreen />);
    const locked = await screen.findByLabelText('Jeg trenger hjelp. Ikke for kontoer under 18 år.');
    expect(locked.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(locked);
    expect(router.replace).not.toHaveBeenCalledWith('/legg-ut');
    await fireEvent.press(screen.getByLabelText('Jeg kan hjelpe. Naboer tar kontakt med deg'));
    expect(router.replace).toHaveBeenCalledWith('/legg-ut/tilbyr');
  });

  test('the four «Til Fellesskap» tiles open the Fellesskap composer on their type', async () => {
    await renderWithProviders(<LeggUtValgScreen />);
    const kinds: [string, string][] = [['Innlegg', 'post'], ['Arrangement', 'ev'], ['Låne ut', 'lend'], ['Selge / gi bort', 'sale']];
    for (const [label, kind] of kinds) {
      await fireEvent.press(screen.getByText(label));
      expect(router.replace).toHaveBeenLastCalledWith(expect.stringMatching(new RegExp(`^/fellesskap\\?skriv=${kind}&n=\\d+$`)));
    }
  });

  test('«Slik fungerer det» shows three steps with the payment note and closes on «Skjønner»', async () => {
    await renderWithProviders(<LeggUtValgScreen />);
    await fireEvent.press(screen.getByText('Slik fungerer det'));
    expect(screen.getByText('Legg ut på et par minutter')).toBeTruthy();
    expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Skjønner'));
    await waitFor(() => expect(screen.queryByText('Legg ut på et par minutter')).toBeNull());
  });

  test('the newest draft shows on top; «Fortsett» opens it', async () => {
    await wizardDraft.save({ ...emptyWizard(), cat: 'hage', title: 'Rake løv' }, 3, 'main');
    await renderWithProviders(<LeggUtValgScreen />);
    expect(await screen.findByText('Rake løv · lagret i dag')).toBeTruthy();
    await fireEvent.press(screen.getByText('Fortsett'));
    expect(router.replace).toHaveBeenCalledWith('/legg-ut?utkast=main');
  });

  test('deleting the draft can be undone from the toast', async () => {
    await offerDraft.save({ ...emptyOffer('Lillehammer'), cat: 'hage', title: 'Plenklipp' }, 2);
    let undo: (() => void) | undefined;
    const success = jest.spyOn(toast, 'success').mockImplementation((_m, o) => {
      undo = o?.action?.onPress;
    });
    await renderWithProviders(<LeggUtValgScreen />);
    await fireEvent.press(await screen.findByLabelText('Slett utkastet'));
    expect(screen.queryByText(/^Plenklipp · lagret/)).toBeNull();
    expect(success).toHaveBeenCalledWith('Utkastet er slettet', expect.objectContaining({ action: expect.objectContaining({ label: 'Angre' }) }));
    expect(await offerDraft.load()).toBeNull();
    undo?.();
    expect(await screen.findByText('Plenklipp · lagret i dag')).toBeTruthy();
    await waitFor(async () => expect((await offerDraft.load())?.form.title).toBe('Plenklipp'));
  });

  test('a youth never sees an oppdrag draft they can\'t finish', async () => {
    youth();
    await wizardDraft.save({ ...emptyWizard(), cat: 'hage', title: 'Rake løv' }, 3, 'main');
    await renderWithProviders(<LeggUtValgScreen />);
    await screen.findByLabelText('Jeg trenger hjelp. Ikke for kontoer under 18 år.');
    expect(screen.queryByText(/^Rake løv · lagret/)).toBeNull();
  });

  test('«lagret i går», «for 3 dager siden»', () => {
    const now = new Date(2026, 11, 25, 9);
    expect(savedWhen(new Date(2026, 11, 25, 1).toISOString(), now)).toBe('i dag');
    expect(savedWhen(new Date(2026, 11, 24, 23).toISOString(), now)).toBe('i går');
    expect(savedWhen(new Date(2026, 11, 22, 12).toISOString(), now)).toBe('for 3 dager siden');
  });
});

// ------------------------------------------------------------
// Publisert
// ------------------------------------------------------------
describe('Publisert', () => {
  const base = (): Listing => repositories.listings.list({ type: 'TASK_REQUEST' })[0];

  test('the card line reads in lower case after the place', () => {
    const l = { ...base(), location: { municipality: 'Lillehammer', place: 'Søre Ål' }, priceMode: 'FIXED' as const, price: { amountMinor: 50000, currency: 'NOK' as const } };
    // no-break spaces keep the price on one line
    const sp = (x: string) => x.replace(/\u00a0/g, ' ');
    expect(sp(publishedPrice(l))).toBe('ca. 500 kr');
    expect(sp(publishedMeta({ ...l, task: { ...l.task, scheduledText: 'Innen ons 30. des · formiddag' } } as Listing))).toBe('Søre Ål · innen ons 30. des · ca. 500 kr');
    expect(publishedPrice({ ...l, priceMode: 'BY_AGREEMENT', price: undefined })).toBe('ønsker tilbud');
    const o = repositories.listings.list({ type: 'SERVICE_OFFER' })[0];
    expect(sp(publishedPrice({ ...o, priceMode: 'FROM', price: { amountMinor: 30000, currency: 'NOK' } }))).toBe('fra 300 kr');
    expect(publishedPrice({ ...o, priceMode: 'BY_AGREEMENT', price: undefined })).toBe('etter avtale');
  });

  test('an oppdrag says how many naboer hear about it, with «Ute nå» on the card', async () => {
    jest.spyOn(apiClient, 'postReach').mockResolvedValue({ count: 12, ids: [] });
    await renderWithProviders(<PublishedScreen listingId="l-klippe-plen" />);
    expect(await screen.findByText('12 naboer i nærheten får beskjed')).toBeTruthy();
    expect(screen.getByText('Ute nå')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Oppdraget er ute!' })).toBeTruthy();
  });

  test('«Kopier lenke» copies and says so', async () => {
    const success = jest.spyOn(toast, 'success');
    await renderWithProviders(<PublishedScreen listingId="l-klippe-plen" />);
    await fireEvent.press(await screen.findByText('Del oppdraget'));
    await fireEvent.press(screen.getByText('Kopier lenke'));
    await waitFor(() => expect(success).toHaveBeenCalledWith('Lenken er kopiert'));
  });

  test('a post that can\'t be loaded shows an error with «Prøv igjen»', async () => {
    jest.spyOn(apiClient, 'getListing').mockRejectedValue(new Error('nett'));
    await renderWithProviders(<PublishedScreen listingId="l-borte" />);
    expect(await screen.findByText('Kunne ikke hente oppføringen.', {}, { timeout: 5000 })).toBeTruthy();
  });
});

// ------------------------------------------------------------
// Fellesskap ?skriv=
// ------------------------------------------------------------
test('/fellesskap?skriv=ev opens the composer straight on «Nytt arrangement»', async () => {
  expoRouter.useLocalSearchParams = () => ({ skriv: 'ev', n: '1' });
  await renderWithProviders(<FellesskapScreen />);
  expect(await screen.findByText('Nytt arrangement')).toBeTruthy();
});
