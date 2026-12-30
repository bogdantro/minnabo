import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import type { AppNotification } from '@/domain/types';
import { toast } from '@/lib/toast';
import { NotificationsScreen } from '@/screens/NotificationsScreen';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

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
const midnight = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 1).toISOString();
};

afterEach(() => jest.restoreAllMocks());

test('one header, today under the level-2 «Nye», older under «Tidligere» with four rows before «Vis eldre»', async () => {
  jest.spyOn(apiClient, 'listNotifications').mockResolvedValue([
    note('a', { title: 'Nytt tilbud fra Emma Larsen', kind: 'NEW_OFFER', read: false, createdAt: midnight() }),
    ...[1, 2, 3, 4, 5, 6].map((d) => note(`o${d}`, { createdAt: ago(24 * d + 30) })),
  ]);
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Nye')).toBeTruthy());
  expect(levelOneHeaders()).toHaveLength(1);
  // «Nye» and «Tidligere» are level-2 headings (change log › Section headings)
  expect(screen.getByRole('header', { name: 'Nye' }).props['aria-level']).toBe(2);
  expect(screen.getByRole('header', { name: 'Tidligere' }).props['aria-level']).toBe(2);
  expect(screen.getByText('Nytt tilbud fra Emma Larsen')).toBeTruthy();
  expect(screen.getByText('Varsel o4')).toBeTruthy();
  expect(screen.queryByText('Varsel o5')).toBeNull();
  await fireEvent.press(screen.getByText('Vis eldre (2)'));
  expect(screen.getByText('Varsel o6')).toBeTruthy();
  // an offer is mentioned, so the payment note is there
  expect(screen.getByText(/Pris og betaling avtales direkte mellom dere/)).toBeTruthy();
});

test('«Uleste · n» counts the unread ones and shows only them', async () => {
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Ny melding fra Sara Ahmed')).toBeTruthy());
  // two of the seed notifications are unread
  await fireEvent.press(screen.getByRole('radio', { name: 'Uleste · 2' }));
  expect(screen.queryByText('Ny melding fra Sara Ahmed')).toBeNull();
  expect(screen.getByText('Tilbud godtatt')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Alle' }));
  expect(screen.getByText('Ny melding fra Sara Ahmed')).toBeTruthy();
});

test('a notification from a neighbour shows their initials; MinNabo\'s own has no person', async () => {
  jest.spyOn(apiClient, 'listNotifications').mockResolvedValue([
    note('p', { title: 'Ny melding fra Emma Larsen', actor: { id: 'u-emma', name: 'Emma Larsen', initials: 'EL' } }),
    note('s', { kind: 'MODERATION', title: 'Oppføringen din er godkjent' }),
  ]);
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('EL')).toBeTruthy());
  expect(screen.getByText('Oppføringen din er godkjent')).toBeTruthy();
});

test('«Uleste» with nothing unread says «Du har lest alt»', async () => {
  jest.spyOn(apiClient, 'listNotifications').mockResolvedValue([note('r', { title: 'Lest varsel', createdAt: ago(48) })]);
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Lest varsel')).toBeTruthy());
  await fireEvent.press(screen.getByRole('radio', { name: 'Uleste' }));
  expect(screen.getByText('Du har lest alt')).toBeTruthy();
  expect(screen.getByText('Nye varsler dukker opp her.')).toBeTruthy();
});

test('«Flere valg» › «Merk alle som lest» clears the dots, and Angre makes them unread again on the server', async () => {
  const unread = jest.spyOn(apiClient, 'markNotificationsUnread');
  let undo: (() => void) | undefined;
  const off = toast.subscribe((x) => (undo = x.action?.onPress));
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByLabelText(/^Nytt tilbud fra Emma Larsen.*, ulest$/)).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  const sheet = screen.getByTestId('varsler-more');
  // a menu sheet: no ✕
  expect(within(sheet).queryByLabelText('Lukk')).toBeNull();
  await fireEvent.press(within(sheet).getByText('Merk alle som lest'));
  await waitFor(() => expect(screen.queryByLabelText(/, ulest$/)).toBeNull());
  expect(undo).toBeDefined();
  undo?.();
  await waitFor(() => expect(unread).toHaveBeenCalledWith(['n1', 'n2']));
  await waitFor(() => expect(screen.getByLabelText(/^Nytt tilbud fra Emma Larsen.*, ulest$/)).toBeTruthy());
  off();
});

test('«Flere valg» › «Innstillinger for varsler» opens the settings', async () => {
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Ny melding fra Sara Ahmed')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  await fireEvent.press(screen.getByText('Innstillinger for varsler'));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/varslinger'));
});

test('holding a row marks a read notification as unread', async () => {
  const unread = jest.spyOn(apiClient, 'markNotificationsUnread');
  jest.spyOn(apiClient, 'listNotifications').mockResolvedValue([note('x', { title: 'Ny vurdering', body: 'Du har fått en vurdering.', createdAt: ago(30) })]);
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Ny vurdering')).toBeTruthy());
  await fireEvent(screen.getByLabelText(/^Ny vurdering: Du har fått en vurdering\./), 'longPress');
  await fireEvent.press(screen.getByText('Merk som ulest'));
  await waitFor(() => expect(unread).toHaveBeenCalledWith(['x']));
  expect(screen.getByLabelText(/^Ny vurdering: Du har fått en vurdering\..*, ulest$/)).toBeTruthy();
});

test('«Fjern varselet» removes the row on the server, and Angre puts the same one back', async () => {
  const del = jest.spyOn(apiClient, 'deleteNotification');
  const back = jest.spyOn(apiClient, 'restoreNotification');
  let undo: (() => void) | undefined;
  const off = toast.subscribe((x) => (undo = x.action?.onPress));
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Ny melding fra Sara Ahmed')).toBeTruthy());
  await fireEvent(screen.getByLabelText(/^Ny melding fra Sara Ahmed/), 'longPress');
  await fireEvent.press(screen.getByText('Fjern varselet'));
  await waitFor(() => expect(screen.queryByText('Ny melding fra Sara Ahmed')).toBeNull());
  expect(del).toHaveBeenCalledWith('n3');
  undo?.();
  await waitFor(() => expect(back).toHaveBeenCalledWith(expect.objectContaining({ id: 'n3' })));
  await waitFor(() => expect(screen.getByText('Ny melding fra Sara Ahmed')).toBeTruthy());
  off();
});

test('an unread offer has «Se tilbudet», which opens it and marks it read', async () => {
  const read = jest.spyOn(apiClient, 'markNotificationRead');
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Se tilbudet')).toBeTruthy());
  await fireEvent.press(screen.getByText('Se tilbudet'));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/chat/c-emma'));
  expect(read).toHaveBeenCalledWith('n1');
});

test('a failed load shows «Noe gikk galt» with «Prøv igjen»', async () => {
  jest.spyOn(apiClient, 'listNotifications').mockRejectedValue(new Error('offline'));
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Noe gikk galt')).toBeTruthy());
  expect(screen.getByText('Prøv igjen')).toBeTruthy();
});

test('no notifications at all shows «Du har lest alt» without the payment note', async () => {
  jest.spyOn(apiClient, 'listNotifications').mockResolvedValue([]);
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Du har lest alt')).toBeTruthy());
  expect(screen.queryByText(/Pris og betaling/)).toBeNull();
});
