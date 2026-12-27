import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import type { AppNotification } from '@/domain/types';
import { toast } from '@/lib/toast';
import { NotificationsScreen } from '@/screens/NotificationsScreen';
import { renderWithProviders } from '../testUtils';

const HOUR = 60 * 60 * 1000;
const ago = (h: number) => new Date(Date.now() - h * HOUR).toISOString();
const note = (id: string, over: Partial<AppNotification>): AppNotification => ({
  id,
  kind: 'NEW_MESSAGE',
  title: `Varsel ${id}`,
  body: '',
  createdAt: ago(1),
  read: true,
  ...over,
});

afterEach(() => jest.restoreAllMocks());

test('today is under «Nye», older under «Tidligere» with four rows before «Vis eldre»', async () => {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  jest.spyOn(apiClient, 'listNotifications').mockResolvedValue([
    note('a', { title: 'Nytt tilbud fra Emma Larsen', kind: 'NEW_OFFER', read: false, createdAt: midnight }),
    ...[1, 2, 3, 4, 5, 6].map((d) => note(`o${d}`, { createdAt: ago(24 * d + 30) })),
  ]);
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Nye')).toBeTruthy());
  expect(screen.getByText('Tidligere')).toBeTruthy();
  expect(screen.getByText('Nytt tilbud fra Emma Larsen')).toBeTruthy();
  expect(screen.getByText('Varsel o4')).toBeTruthy();
  expect(screen.queryByText('Varsel o5')).toBeNull();
  await fireEvent.press(screen.getByText('Vis eldre (2)'));
  expect(screen.getByText('Varsel o6')).toBeTruthy();
  expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
});

test('the «Vis» sheet narrows to Tilbud, and the chip under the header shows all again', async () => {
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Ny melding fra Sara Ahmed')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Vis og innstillinger'));
  // two of the seed notifications are unread
  expect(screen.getByText('Uleste · 2')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Tilbud' }));
  expect(screen.queryByText('Ny melding fra Sara Ahmed')).toBeNull();
  expect(screen.getByText('Tilbud godtatt')).toBeTruthy();
  expect(screen.getByLabelText('Vis, tilbud valgt')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Viser tilbud. Vis alle'));
  expect(screen.getByText('Ny melding fra Sara Ahmed')).toBeTruthy();
});

test('«Uleste» with nothing unread says «Du har lest alt» and «Vis alle» brings the list back', async () => {
  jest.spyOn(apiClient, 'listNotifications').mockResolvedValue([note('r', { title: 'Lest varsel', createdAt: ago(48) })]);
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Lest varsel')).toBeTruthy());
  // nothing unread: no «Merk alle som lest»
  expect(screen.queryByText('Merk alle som lest')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Vis og innstillinger'));
  await fireEvent.press(screen.getByRole('radio', { name: 'Uleste' }));
  expect(screen.getByText('Du har lest alt')).toBeTruthy();
  await fireEvent.press(screen.getByText('Vis alle'));
  expect(screen.getByText('Lest varsel')).toBeTruthy();
});

test('«Merk alle som lest» clears the unread dots, and Angre makes them unread again on the server', async () => {
  const unread = jest.spyOn(apiClient, 'markNotificationsUnread');
  let undo: (() => void) | undefined;
  const off = toast.subscribe((t) => (undo = t.action?.onPress));
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByLabelText(/^Ulest: Nytt tilbud fra Emma Larsen/)).toBeTruthy());
  await fireEvent.press(screen.getByText('Merk alle som lest'));
  await waitFor(() => expect(screen.queryByLabelText(/^Ulest: /)).toBeNull());
  expect(undo).toBeDefined();
  undo?.();
  await waitFor(() => expect(unread).toHaveBeenCalledWith(['n1', 'n2']));
  await waitFor(() => expect(screen.getByLabelText(/^Ulest: Nytt tilbud fra Emma Larsen/)).toBeTruthy());
  off();
});

test('the row sheet marks a read notification as unread', async () => {
  const unread = jest.spyOn(apiClient, 'markNotificationsUnread');
  jest.spyOn(apiClient, 'listNotifications').mockResolvedValue([note('x', { title: 'Ny vurdering', body: 'Du har fått en vurdering.', createdAt: ago(30) })]);
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Ny vurdering')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Valg for varselet'));
  await fireEvent.press(screen.getByText('Merk som ulest'));
  await waitFor(() => expect(unread).toHaveBeenCalledWith(['x']));
  expect(screen.getByLabelText(/^Ulest: Ny vurdering: Du har fått en vurdering\./)).toBeTruthy();
});

test('a failed load shows «Noe gikk galt» with «Prøv igjen»', async () => {
  jest.spyOn(apiClient, 'listNotifications').mockRejectedValue(new Error('offline'));
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Noe gikk galt')).toBeTruthy());
  expect(screen.getByText('Sjekk nettet og prøv igjen.')).toBeTruthy();
  expect(screen.getByText('Prøv igjen')).toBeTruthy();
});

test('no notifications at all shows the empty state without the payment note', async () => {
  jest.spyOn(apiClient, 'listNotifications').mockResolvedValue([]);
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Ingen varsler her')).toBeTruthy());
  expect(screen.getByText('Tilbud, meldinger og avtaler dukker opp her.')).toBeTruthy();
  expect(screen.queryByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeNull();
});
