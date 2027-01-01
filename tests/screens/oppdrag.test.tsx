/** Hjem, final 2027 (design/final-2027/source/Ny-Hjem.html) on the mock data. */
import { screen, waitFor, fireEvent, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { OppdragScreen } from '@/screens/OppdragScreen';
import { setFlagOverride } from '@/config/featureFlags';
import { apiClient } from '@/api/client';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

const { repositories } = require('@mocks/data/repositories');
const { profileRepository } = require('@mocks/data/profileRepository');

beforeEach(() => {
  jest.clearAllMocks();
});
afterEach(() => {
  setFlagOverride('forMeOnHome', true);
  repositories.listings._reset();
});

const byTitle = (title: string) =>
  repositories.listings.list({ type: 'TASK_REQUEST' }, 'NEWEST').find((l: { title: string }) => l.title === title);

test('has one hidden header «Hjem» with the sections as level-2 headings, the kind toggle, map, bell and the search pill with the area', async () => {
  await renderWithProviders(<OppdragScreen />);
  // no visible title: screen readers get «Hjem», and it is the only level-1 header (change log › a11y headers)
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByRole('header', { name: 'Hjem' })).toBeTruthy();
  // the sections under it are level 2 (change log › Section headings)
  expect(screen.getByRole('header', { name: 'Nye i nærheten' }).props['aria-level']).toBe(2);
  expect(screen.getByLabelText('Kart')).toBeTruthy();
  expect(screen.getByLabelText(/^Varsler/)).toBeTruthy();
  expect(screen.getAllByText('Trenger hjelp').length).toBeGreaterThan(0);
  expect(screen.getByText('Søk etter oppdrag')).toBeTruthy();
  expect(await screen.findByText('Lillehammer · bare min kommune')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Alle' })).toBeTruthy();
});

test('lists open oppdrag as photo cards under «Nye i nærheten», and offers only in the helper rail', async () => {
  await renderWithProviders(<OppdragScreen />);
  expect(screen.getByText('Nye i nærheten')).toBeTruthy();
  const near = await screen.findByTestId('near');
  await waitFor(() => expect(within(near).getAllByLabelText(/^Valg for /).length).toBeGreaterThan(0));
  expect(within(near).queryByText('Jeg kan klippe plenen din')).toBeNull();
  expect(screen.getAllByLabelText(/^Lagre /).length).toBeGreaterThan(0);
  // the offers are «Naboer som kan hjelpe», further down
  expect(within(await screen.findByTestId('rail-helpers')).getByText('Jeg kan klippe plenen din')).toBeTruthy();
});

test('category tabs filter the list in place', async () => {
  await renderWithProviders(<OppdragScreen />);
  const near = await screen.findByTestId('near');
  await waitFor(() => expect(within(near).getAllByLabelText(/^Valg for /).length).toBeGreaterThan(0));
  await fireEvent.press(screen.getByRole('radio', { name: 'Transport' }));
  expect(await within(screen.getByTestId('near')).findByText('Hjelp med flytting')).toBeTruthy();
  expect(within(screen.getByTestId('near')).queryByText('Klippe plen')).toBeNull();
  expect(screen.getByText('1 transport-oppdrag')).toBeTruthy();
  expect(router.push).not.toHaveBeenCalled();
});

test('a category with nothing in it says so, and «Alle kategorier» brings the list back (round 13)', async () => {
  await renderWithProviders(<OppdragScreen />);
  await screen.findAllByLabelText(/^Valg for /);
  await fireEvent.press(screen.getByRole('radio', { name: 'Snømåking' }));
  expect(await screen.findByText('Ingen snømåking akkurat nå')).toBeTruthy();
  expect(screen.getByText('Prøv en annen kategori, eller legg ut et oppdrag selv.')).toBeTruthy();
  expect(screen.queryByText('Vis alle')).toBeNull();
  await fireEvent.press(screen.getByText('Alle kategorier'));
  expect(await screen.findByText('For deg')).toBeTruthy();
});

test('when «Haster nå» has the category but «Nye i nærheten» has none, a compact note replaces the empty state (round 13)', async () => {
  const move = byTitle('Hjelp med flytting');
  repositories.listings.replace({ ...move, urgentUntil: new Date(Date.now() + 3600000).toISOString() });
  await renderWithProviders(<OppdragScreen />);
  await screen.findAllByLabelText(/^Valg for /);
  await fireEvent.press(screen.getByRole('radio', { name: 'Transport' }));
  expect(await screen.findByTestId('near-none-note')).toBeTruthy();
  expect(screen.getByText('Flere oppdrag i nærheten ligger i andre kategorier.')).toBeTruthy();
  expect(screen.getByText('Ingen andre akkurat nå')).toBeTruthy();
  expect(screen.queryByText(/^Ingen transport/)).toBeNull();
  await fireEvent.press(screen.getByText('Alle kategorier'));
  expect(await screen.findByText('For deg')).toBeTruthy();
});

test('«Se alle» beside «Nye i nærheten» opens the full list', async () => {
  await renderWithProviders(<OppdragScreen />);
  const near = await screen.findByTestId('near');
  await fireEvent.press(within(near).getByText('Se alle'));
  expect(router.push).toHaveBeenCalledWith('/oppdrag-liste');
});

test('the search pill opens Søk, and the bell opens Varsler', async () => {
  await renderWithProviders(<OppdragScreen />);
  await fireEvent.press(screen.getByTestId('home-search'));
  expect(router.push).toHaveBeenCalledWith('/sok');
  await fireEvent.press(screen.getByLabelText(/^Varsler/));
  expect(router.push).toHaveBeenCalledWith('/varsler');
});

describe('Filtre', () => {
  test('«Nullstill» is dimmed and does nothing at the defaults, and wakes up once a filter is changed (§1)', async () => {
    await renderWithProviders(<OppdragScreen />);
    await screen.findAllByLabelText(/^Valg for /);
    await fireEvent.press(screen.getByTestId('home-filter'));
    const reset = await screen.findByTestId('filter-reset');
    expect(reset.props.accessibilityState).toEqual({ disabled: true });
    await fireEvent.press(screen.getByRole('radio', { name: 'I morgen' }));
    expect(screen.getByTestId('filter-reset').props.accessibilityState).toEqual({ disabled: false });
    await fireEvent.press(screen.getByTestId('filter-reset'));
    expect(screen.getByTestId('filter-reset').props.accessibilityState).toEqual({ disabled: true });
    expect(screen.getByRole('radio', { name: 'Når som helst' }).props.accessibilityState).toEqual({ checked: true });
  });

  test('«Vis N oppdrag» counts what the choice shows, and using it puts a count on the filter button', async () => {
    await renderWithProviders(<OppdragScreen />);
    await screen.findAllByLabelText(/^Valg for /);
    expect(screen.queryByTestId('home-filter-count')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-filter'));
    expect(await screen.findByText(/^Vis \d+ oppdrag$/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Med pris' }));
    await fireEvent.press(screen.getByTestId('filter-apply'));
    expect(await screen.findByTestId('home-filter-count')).toBeTruthy();
    expect(within(screen.getByTestId('home-filter-count')).getByText('1')).toBeTruthy();
  });
});

test('with its flag off, the «Oppdrag for meg» tile is hidden', async () => {
  setFlagOverride('forMeOnHome', false);
  await renderWithProviders(<OppdragScreen />);
  expect(screen.queryByText('Oppdrag for meg')).toBeNull();
});

test('the «Oppdrag for meg» tile counts the småjobber that fit and opens Oppdrag for meg', async () => {
  await renderWithProviders(<OppdragScreen />);
  expect(await screen.findByText(/^\d+ passer det du kan$/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Oppdrag for meg'));
  expect(router.push).toHaveBeenCalledWith('/oppdrag-for-meg');
});

test('the payment note is shown', async () => {
  await renderWithProviders(<OppdragScreen />);
  // one card, read as one sentence (2026-11-14)
  expect(screen.getByLabelText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
});

describe('Haster nå', () => {
  const oldestOther = () => {
    const feed = repositories.listings
      .list({ type: 'TASK_REQUEST' }, 'NEWEST')
      .filter((l: { owner: { id: string } }) => l.owner.id !== profileRepository.currentUserId);
    return feed[feed.length - 1];
  };

  test('a hasteoppdrag gets a photo card with its day in the rail, and leaves the list below', async () => {
    const oldest = oldestOther();
    repositories.listings.replace({ ...oldest, urgentUntil: new Date(Date.now() + 60_000).toISOString() });
    await renderWithProviders(<OppdragScreen />);
    const rail = await screen.findByTestId('rail-urgent');
    expect(within(rail).getByText('Haster nå')).toBeTruthy();
    expect(within(rail).getByText('I dag og i morgen')).toBeTruthy();
    expect(within(rail).getByText(oldest.title)).toBeTruthy();
    expect(within(rail).getByText('I dag')).toBeTruthy();
    expect(within(screen.getByTestId('near')).queryByText(oldest.title)).toBeNull();
    await fireEvent.press(within(rail).getByText('Se alle'));
    // 2027: the hits live in Se alle
    expect(router.push).toHaveBeenCalledWith('/oppdrag-liste?urgent=1');
  });

  test('an expired haste is an ordinary oppdrag again, and the rail is gone', async () => {
    const oldest = oldestOther();
    repositories.listings.replace({ ...oldest, urgentUntil: new Date(Date.now() - 60000).toISOString() });
    await renderWithProviders(<OppdragScreen />);
    await screen.findAllByLabelText(/^Valg for /);
    expect(screen.queryByTestId('rail-urgent')).toBeNull();
  });
});

test('«Tilbyr hjelp» lists naboer who can help with the same rating as their profile, and asks what you can do', async () => {
  await renderWithProviders(<OppdragScreen />);
  await screen.findAllByLabelText(/^Valg for /);
  await fireEvent.press(screen.getAllByText('Tilbyr hjelp')[0]);
  const list = await screen.findByTestId('helper-list');
  expect(within(list).getByText('Jeg kan klippe plenen din')).toBeTruthy();
  expect(screen.queryByTestId('near')).toBeNull();
  expect(screen.getByText('Søk etter en nabo som kan hjelpe')).toBeTruthy();
  expect(screen.getByText('Kan du noe naboene trenger?')).toBeTruthy();
  // one source for ratings (change log §3): the row reads the owner's own record
  const offer = repositories.listings.list({ type: 'SERVICE_OFFER' }, 'NEWEST').find((l: { title: string }) => l.title === 'Jeg kan klippe plenen din');
  const record = profileRepository.getProfile(offer.owner.id) ?? offer.owner;
  if (record.rating?.count) {
    const r = record.rating.average.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const jobs = record.completedTasks != null ? ` · ${record.completedTasks} jobb${record.completedTasks === 1 ? '' : 'er'}` : '';
    expect(await within(list).findAllByText(`${r}${jobs}`)).not.toHaveLength(0);
  }
  await fireEvent.press(screen.getByText('Tilby hjelp'));
  expect(router.push).toHaveBeenCalledWith('/legg-ut/tilbyr');
});

test('a «Tilbyr hjelp» row shows the photo the helper chose for the offer, not their profile picture', async () => {
  const offer = repositories.listings.list({ type: 'SERVICE_OFFER' }, 'NEWEST').find((l: { title: string }) => l.title === 'Jeg kan klippe plenen din');
  repositories.listings.replace({
    ...offer,
    owner: { ...offer.owner, avatarUrl: 'https://example.test/profil.jpg' },
    images: [{ id: 'img-offer', url: 'https://example.test/plen.jpg' }],
  });
  await renderWithProviders(<OppdragScreen />);
  await screen.findAllByLabelText(/^Valg for /);
  await fireEvent.press(screen.getAllByText('Tilbyr hjelp')[0]);
  // expo-image is mocked to React Native's Image (jest-setup.ts), so the source it got can be read back
  const photo = await screen.findByTestId(`helper-row-photo-${offer.id}`);
  expect(photo.props.source).toEqual({ uri: 'https://example.test/plen.jpg' });
});

describe('the ⋯ menu on a card', () => {
  test('«Skjul oppdraget» hides it with «Angre», and the note brings everything back', async () => {
    await renderWithProviders(<OppdragScreen />);
    const menus = await screen.findAllByLabelText(/^Valg for /);
    const title = String(menus[0].props.accessibilityLabel).replace('Valg for ', '');
    await fireEvent.press(menus[0]);
    await fireEvent.press(await screen.findByTestId('menu-hide'));
    await waitFor(() => expect(within(screen.getByTestId('near')).queryByText(title)).toBeNull());
    expect(await screen.findByText('1 oppdrag er skjult')).toBeTruthy();
    await fireEvent.press(screen.getByText('Vis alle igjen'));
    expect(await within(screen.getByTestId('near')).findByText(title)).toBeTruthy();
  });

  test('«Rapporter» asks for a reason before it sends, then thanks and hides the oppdrag', async () => {
    const spy = jest.spyOn(apiClient, 'submitReport');
    await renderWithProviders(<OppdragScreen />);
    const menus = await screen.findAllByLabelText(/^Valg for /);
    await fireEvent.press(menus[0]);
    await fireEvent.press(await screen.findByTestId('menu-report'));
    await fireEvent.press(await screen.findByTestId('report-send'));
    expect(screen.getByText('Velg en grunn')).toBeTruthy();
    expect(spy).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Ser ut som svindel' }));
    await fireEvent.press(screen.getByTestId('report-send'));
    expect(await screen.findByText('Takk for at du sa fra')).toBeTruthy();
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ targetType: 'LISTING', reason: 'Ser ut som svindel' }));
    expect(await screen.findByText('1 oppdrag er skjult')).toBeTruthy();
  });
});

test('a category from Søk opens Hjem on that category', async () => {
  await renderWithProviders(<OppdragScreen category="transport" />);
  expect(await within(await screen.findByTestId('near')).findByText('Hjelp med flytting')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Transport' }).props.accessibilityState).toEqual({ checked: true });
});
