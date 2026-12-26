/** Hjem 2027 (design/2027/screens/Hjem.dc.html) on the mock data. */
import { screen, waitFor, fireEvent, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { OppdragScreen } from '@/screens/OppdragScreen';
import { setFlagOverride } from '@/config/featureFlags';
import { renderWithProviders } from '../testUtils';

beforeEach(() => {
  jest.clearAllMocks();
});
afterEach(() => setFlagOverride('forMeOnHome', true));

test('shows the greeting, the area button, map, bell, search and the category chips', async () => {
  await renderWithProviders(<OppdragScreen />);
  expect(screen.getByRole('header', { name: /^God (morgen|dag|kveld)/ })).toBeTruthy();
  expect(screen.getByLabelText('Kart')).toBeTruthy();
  expect(screen.getByLabelText(/^Varsler/)).toBeTruthy();
  expect(screen.getByText('Søk etter oppdrag')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Alle' })).toBeTruthy();
  // the area by name only; the label says what the reach is
  expect(await screen.findByLabelText('Lillehammer kommune, Bare min kommune. Endre område')).toBeTruthy();
  expect(screen.getByText('Lillehammer')).toBeTruthy();
});

test('lists open oppdrag (no service offers) as rows under «Nye i nærheten»', async () => {
  await renderWithProviders(<OppdragScreen />);
  expect(screen.getByText('Nye i nærheten')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  // the «Trenger hjelp» tab shows oppdrag only – offers live on their own tab (0076)
  expect(screen.queryByText('Jeg kan klippe plenen din')).toBeNull();
  expect(screen.getAllByLabelText(/^Lagre/).length).toBeGreaterThan(0);
});

test('category chips filter the list in place', async () => {
  await renderWithProviders(<OppdragScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Transport/levering' }));
  await waitFor(() => expect(screen.queryByText('Klippe plen')).toBeNull());
  expect(screen.getByText('Hjelp med flytting')).toBeTruthy();
  expect(router.push).not.toHaveBeenCalled();
});

test('a category with nothing in it says so, and «Vis alle» brings the list back', async () => {
  await renderWithProviders(<OppdragScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Snømåking' }));
  expect(await screen.findByText('Ingen snømåking akkurat nå')).toBeTruthy();
  expect(screen.getByText('Prøv en annen kategori.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Vis alle'));
  expect(await screen.findByText('Klippe plen')).toBeTruthy();
});

test('the count beside «Nye i nærheten» opens the full list', async () => {
  await renderWithProviders(<OppdragScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByText(/^\d+ oppdrag$/));
  expect(router.push).toHaveBeenCalledWith('/oppdrag-liste');
});

test('the search field opens Søk, and the bell opens Varsler', async () => {
  await renderWithProviders(<OppdragScreen />);
  await fireEvent.press(screen.getByLabelText('Søk etter oppdrag'));
  expect(router.push).toHaveBeenCalledWith('/sok');
  await fireEvent.press(screen.getByLabelText(/^Varsler/));
  expect(router.push).toHaveBeenCalledWith('/varsler');
});

test('with its flag off, the «Oppdrag for meg» card is hidden', async () => {
  setFlagOverride('forMeOnHome', false);
  await renderWithProviders(<OppdragScreen />);
  expect(screen.queryByText('Oppdrag for meg')).toBeNull();
});

test('the «Oppdrag for meg» card counts the småjobber that fit and opens Oppdrag for meg', async () => {
  await renderWithProviders(<OppdragScreen />);
  expect(await screen.findByText(/småjobb(er)? som passer det du kan$/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Oppdrag for meg'));
  expect(router.push).toHaveBeenCalledWith('/oppdrag-for-meg');
});

test('the payment note is shown', async () => {
  await renderWithProviders(<OppdragScreen />);
  // one card, read as one sentence (2026-11-14)
  expect(screen.getByLabelText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
});

describe('Haster nå', () => {
  const { repositories } = require('@mocks/data/repositories');
  const { profileRepository } = require('@mocks/data/profileRepository');
  afterEach(() => repositories.listings._reset());
  const oldestOther = () => {
    const feed = repositories.listings
      .list({ type: 'TASK_REQUEST' }, 'NEWEST')
      .filter((l: { owner: { id: string } }) => l.owner.id !== profileRepository.currentUserId);
    return feed[feed.length - 1];
  };

  test('a hasteoppdrag gets a card with a «Haster» flag in the rail, and leaves the list below', async () => {
    const oldest = oldestOther();
    repositories.listings.replace({ ...oldest, urgentUntil: new Date(Date.now() + 3600000).toISOString() });
    await renderWithProviders(<OppdragScreen />);
    const rail = await screen.findByTestId('rail-urgent');
    expect(within(rail).getByText('Haster nå')).toBeTruthy();
    expect(within(rail).getByText(oldest.title)).toBeTruthy();
    expect(within(rail).getByText('Haster')).toBeTruthy();
    expect(screen.getAllByText(oldest.title)).toHaveLength(1);
    await fireEvent.press(within(rail).getByText('Se alle'));
    // 2027: the hits live in Se alle
    expect(router.push).toHaveBeenCalledWith('/oppdrag-liste?urgent=1');
  });

  test('an expired haste is an ordinary oppdrag again, and the rail is gone', async () => {
    const oldest = oldestOther();
    repositories.listings.replace({ ...oldest, urgentUntil: new Date(Date.now() - 60000).toISOString() });
    await renderWithProviders(<OppdragScreen />);
    // (it may also show in one of the extra strips further down)
    expect((await screen.findAllByText(oldest.title)).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('rail-urgent')).toBeNull();
    expect(screen.queryByText('Haster')).toBeNull();
  });
});

test('«Tilbyr hjelp» shows naboer who can help, and the search asks for a nabo', async () => {
  await renderWithProviders(<OppdragScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getAllByText('Tilbyr hjelp')[0]);
  expect(await screen.findByText('Naboer som kan hjelpe')).toBeTruthy();
  expect(await screen.findByText('Jeg kan klippe plenen din')).toBeTruthy();
  expect(screen.queryByText('Klippe plen')).toBeNull();
  expect(screen.getByText('Søk etter en nabo som kan hjelpe')).toBeTruthy();
});
