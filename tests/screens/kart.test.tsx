import { fireEvent, screen, waitFor } from '@testing-library/react-native';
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

beforeEach(() => noticeboardStore._reset());
afterEach(() => jest.restoreAllMocks());

test('Kart opens on «Trenger hjelp» with approximate areas, a card per oppdrag and the payment note', async () => {
  await renderWithProviders(<MapScreen />);
  await layout();
  expect(await screen.findByRole('link', { name: /^Klippe plen,/ })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /^Jeg kan klippe plenen din,/ })).toBeNull();
  expect(screen.getAllByLabelText(/, omtrentlig område$/).length).toBeGreaterThan(0);
  expect(screen.getByLabelText(/^Endre søket: Alle oppdrag, /)).toBeTruthy();
  expect(screen.getByText('Bare omtrentlige områder')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
});

test('a tap on an area lists only that area, and its pill shows everything again', async () => {
  await renderWithProviders(<MapScreen />);
  await layout();
  await screen.findByRole('link', { name: /^Klippe plen,/ });
  await closeTip();
  const all = screen.getAllByRole('link').length;
  await fireEvent.press(screen.getAllByLabelText(/, omtrentlig område$/)[0]);
  const pill = await screen.findByLabelText(/^\d+ i .+\. Vis alle$/);
  expect(screen.getAllByRole('link').length).toBeLessThanOrEqual(all);
  await fireEvent.press(pill);
  await waitFor(() => expect(screen.queryByLabelText(/^\d+ i .+\. Vis alle$/)).toBeNull());
  expect(screen.getAllByRole('link')).toHaveLength(all);
});

test('«Tilbyr hjelp» shows naboer who offer help, and «Gis bort og funnet» the oppslag', async () => {
  await renderWithProviders(<MapScreen />);
  await layout();
  await screen.findByRole('link', { name: /^Klippe plen,/ });
  await fireEvent.press(screen.getByText('Tilbyr hjelp'));
  expect(await screen.findByRole('link', { name: /^Jeg kan klippe plenen din,/ })).toBeTruthy();
  expect(screen.getByLabelText(/^Endre søket: Naboer som tilbyr hjelp, /)).toBeTruthy();
  await fireEvent.press(screen.getByText('Gis bort og funnet'));
  expect(await screen.findByRole('link', { name: /^Gis bort: barnesykkel 16"/ })).toBeTruthy();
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
  expect(screen.queryByRole('link', { name: /^Jeg kan klippe plenen din,/ })).toBeNull();
});

test('«Liste» goes back to the list with the same search, and the pill edits it in Søk', async () => {
  await renderWithProviders(<MapScreen start={specFromParams({ q: 'plen' })} />);
  await layout();
  await fireEvent.press(await screen.findByLabelText('Liste'));
  expect(router.dismissTo).toHaveBeenLastCalledWith('/oppdrag-liste?q=plen');
  await fireEvent.press(screen.getByLabelText(/^Endre søket: /));
  expect(router.push).toHaveBeenLastCalledWith('/sok?edit=1&q=plen');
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
      onEditSearch={() => undefined}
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
});
