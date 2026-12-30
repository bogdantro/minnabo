import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { ListingsMap } from '@/components/ListingsMap';
import { specFromParams } from '@/domain/search';
import type { Listing } from '@/domain/types';
import { toast } from '@/lib/toast';
import { MapScreen } from '@/screens/MapScreen';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { renderWithProviders } from '../testUtils';

const YOUTH = { vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' };

const layout = async () =>
  fireEvent(await screen.findByTestId('listings-map'), 'layout', { nativeEvent: { layout: { width: 390, height: 844 } } });
const closeTip = async () => {
  const tip = screen.queryByText('Skjønner');
  if (tip) await fireEvent.press(tip);
};
const panel = () => within(screen.getByTestId('map-panel'));

beforeEach(() => noticeboardStore._reset());
afterEach(() => jest.restoreAllMocks());

test('Kart opens on «Trenger hjelp» with one area chosen, its cards, the privacy pill and the payment note', async () => {
  await renderWithProviders(<MapScreen />);
  await layout();
  expect(await screen.findByRole('link', { name: /^Klippe plen,/ })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /^Jeg kan klippe plenen din,/ })).toBeNull();
  expect(screen.getAllByLabelText(/, \d+ treff$/).length).toBeGreaterThan(0);
  expect(screen.getByLabelText(/^Alle oppdrag, .+\. Endre område$/)).toBeTruthy();
  expect(screen.getByText('Bare omtrentlige områder – aldri adresser')).toBeTruthy();
  expect(panel().getByText(/^\d+ i dette området · \d+ andre steder$/)).toBeTruthy();
  expect(screen.getByText(/Pris og betaling avtales direkte mellom dere\./)).toBeTruthy();
});

test('the map has exactly one header, hidden: «Kart» (change log › one screen title)', async () => {
  await renderWithProviders(<MapScreen />);
  await layout();
  await screen.findByRole('link', { name: /^Klippe plen,/ });
  const headers = screen.getAllByRole('header');
  expect(headers).toHaveLength(1);
  expect(headers[0].props.children).toBe('Kart');
  expect(StyleSheet.flatten(headers[0].props.style).opacity).toBe(0);
});

test('a tap on another area chooses it and lists only what is there', async () => {
  await renderWithProviders(<MapScreen />);
  await layout();
  await screen.findByRole('link', { name: /^Klippe plen,/ });
  await closeTip();
  const areas = screen.getAllByLabelText(/, \d+ treff$/);
  expect(areas.length).toBeGreaterThan(1);
  const chosen = areas.find((a) => !a.props.accessibilityState?.selected)!;
  const [place, n] = chosen.props.accessibilityLabel.match(/^(.+), (\d+) treff$/).slice(1);
  await fireEvent.press(chosen);
  await waitFor(() => expect(panel().getByText(place)).toBeTruthy());
  expect(panel().getByText(new RegExp(`^${n} i dette området · `))).toBeTruthy();
  expect(panel().getAllByRole('link')).toHaveLength(Number(n));
});

test('the search field opens «Vis på kartet» and picking a reach applies it', async () => {
  await renderWithProviders(<MapScreen />);
  await layout();
  await screen.findByRole('link', { name: /^Klippe plen,/ });
  await fireEvent.press(screen.getByTestId('map-area'));
  const sheet = within(screen.getByTestId('map-area-sheet'));
  await fireEvent.press(sheet.getByText('Hele Innlandet'));
  expect(await screen.findByLabelText('Alle oppdrag, Hele Innlandet. Endre område')).toBeTruthy();
});

test('«Tilbyr hjelp» shows naboer who offer help, and «Gis bort og funnet» the oppslag', async () => {
  await renderWithProviders(<MapScreen />);
  await layout();
  await screen.findByRole('link', { name: /^Klippe plen,/ });
  await fireEvent.press(screen.getByText('Tilbyr hjelp'));
  await waitFor(() => expect(screen.getByLabelText(/^Naboer som tilbyr hjelp, /)).toBeTruthy());
  expect(screen.queryByRole('link', { name: /^Klippe plen,/ })).toBeNull();
  await fireEvent.press(screen.getByText('Gis bort og funnet'));
  await waitFor(() => expect(screen.getByLabelText(/^Gis bort og funnet, /)).toBeTruthy());
  // only things given away and lost or found – never a lån
  expect(screen.queryByRole('link', { name: /^Låner ut/ })).toBeNull();
});

test('a youth account gets «Trenger hjelp» and «Gis bort og funnet», never helpers', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(YOUTH);
  await renderWithProviders(<MapScreen start={specFromParams({ type: 'tilbud' })} />);
  await layout();
  expect(await screen.findByText('Gis bort og funnet')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Tilbyr hjelp')).toBeNull());
  expect(screen.queryByText('Alle')).toBeNull();
  expect(await screen.findByRole('link', { name: /^Klippe plen,/ })).toBeTruthy();
});

test('«Liste» goes back to the list with the same search', async () => {
  await renderWithProviders(<MapScreen start={specFromParams({ q: 'plen' })} />);
  await layout();
  await fireEvent.press(await screen.findByText('Liste'));
  expect(router.dismissTo).toHaveBeenLastCalledWith('/oppdrag-liste?q=plen');
});

test('zooming in past a whole town says why, and the map never goes closer', async () => {
  const info = jest.spyOn(toast, 'info');
  const one = {
    id: 'a',
    type: 'TASK_REQUEST',
    title: 'Oppdrag a',
    status: 'PUBLISHED',
    priceMode: 'OFFERS',
    createdAt: '2026-11-01T10:00:00Z',
    owner: { id: 'u-other' },
    location: { municipality: 'Lillehammer', place: 'Nordre Ål' },
    images: [],
    category: { slug: 'hage' },
  } as unknown as Listing;
  await renderWithProviders(
    <ListingsMap
      items={[one]}
      mode="need"
      modes={['need']}
      onMode={() => undefined}
      title="Alle oppdrag"
      subtitle="Lillehammer"
      onBack={() => undefined}
      onList={() => undefined}
      onOpenArea={() => undefined}
    />,
  );
  await layout();
  await closeTip();
  for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByLabelText('Zoom inn'));
  expect(info).toHaveBeenCalledWith('Nærmere viser vi ikke. Aldri adresser.', expect.anything());
});

test('a mode with nothing in it says so instead of an empty rail', async () => {
  noticeboardStore._reset();
  jest.spyOn(apiClient, 'listNoticeboard').mockResolvedValue([]);
  await renderWithProviders(<MapScreen startMode="notice" />);
  await layout();
  expect(await screen.findByText('Ingenting gis bort eller er funnet her nå.')).toBeTruthy();
  expect(screen.getByText('Ingen her nå')).toBeTruthy();
});

