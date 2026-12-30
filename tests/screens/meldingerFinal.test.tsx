/** Meldinger, final 2027 (Ny-Meldinger, -Valg, -Mangler): MinNabo's row, «Uleste», search hits, the row's sheet. */
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { useUnreadConversationCount } from '@/api/queries';
import { InnboksScreen } from '@/screens/InnboksScreen';
import { inbox } from '@mocks/mockInbox';
import { chatRepository } from '@mocks/data/chatRepository';
import { minnaboStore } from '@mocks/data/minnaboStore';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { inboxLocal } from '@/lib/inboxLocal';
import { toast } from '@/lib/toast';
import { renderWithProviders } from '../testUtils';

jest.mock('@/lib/nav', () => ({ safePush: jest.fn(), safeNavigate: jest.fn() }));

beforeEach(() => {
  inbox._reset();
  chatRepository._reset();
  noticeboardStore._reset();
  inboxLocal._reset();
  minnaboStore._reset();
});
afterEach(() => jest.restoreAllMocks());

const row = (name: string) => screen.getAllByLabelText(new RegExp(`^${name}, `)).filter((el) => el.props.accessibilityRole === 'link').pop()!;
const unreadThreads = async () => (await apiClient.listConversations({})).filter((c) => c.unread && !c.archived).length;

test('MinNabo has its own warm row under «Alle», but «Uleste» counts and lists conversations only', async () => {
  minnaboStore.adminSends({ title: 'Slik får du svar raskere på oppdraget ditt', body: 'Et bilde hjelper.' });
  await renderWithProviders(<InnboksScreen />);
  const official = await screen.findByTestId('official-row');
  expect(within(official).getByText('Offisiell konto')).toBeTruthy();
  const n = await unreadThreads();
  expect(n).toBeGreaterThan(0);
  const chip = screen.getByTestId('meld-chip-uleste');
  expect(within(chip).getByText(String(n))).toBeTruthy();
  await fireEvent.press(chip);
  await waitFor(() => expect(screen.queryByTestId('official-row')).toBeNull());
});

test('the tab badge counts the same unread threads as «Uleste», without MinNabo', async () => {
  minnaboStore.adminSends({ body: 'Velkommen!' });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const { result } = await act(async () => renderHook(() => useUnreadConversationCount(), { wrapper }));
  const n = await unreadThreads();
  await waitFor(() => expect(result.current).toBe(n));
});

test('search says «N treff for «…»» only when something matches', async () => {
  await renderWithProviders(<InnboksScreen />);
  await waitFor(() => expect(screen.getByText('Emma Larsen')).toBeTruthy());
  await fireEvent.changeText(screen.getByLabelText('Søk i meldinger'), 'verktøy');
  expect(await screen.findByText('1 treff for «verktøy»')).toBeTruthy();
  // one ✕ only
  expect(screen.getAllByLabelText('Tøm søket')).toHaveLength(1);
  await fireEvent.changeText(screen.getByLabelText('Søk i meldinger'), 'xyzzy');
  expect(screen.queryByTestId('meld-hits')).toBeNull();
  expect(screen.getByText('Ingen treff på «xyzzy»')).toBeTruthy();
});

test('the row sheet blocks after a confirm, and Angre unblocks', async () => {
  const block = jest.spyOn(apiClient, 'toggleBlock');
  let undo: (() => void) | undefined;
  const off = toast.subscribe((t) => (undo = t.action?.onPress));
  try {
    await renderWithProviders(<InnboksScreen />);
    await waitFor(() => expect(screen.getByText('Martin Solberg')).toBeTruthy());
    await fireEvent(row('Martin Solberg'), 'longPress');
    // Ny-Meldinger-Valg: Svar · Merk lest/ulest · Fest · Arkiver
    expect(await screen.findByTestId('qa-reply')).toBeTruthy();
    expect(screen.getByText('Fest')).toBeTruthy();
    expect(screen.getByText('Arkiver')).toBeTruthy();
    await fireEvent.press(screen.getByText('Blokker Martin'));
    expect(await screen.findByText('Blokkere Martin?')).toBeTruthy();
    expect(block).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('block-confirm'));
    await waitFor(() => expect(block).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(undo).toBeTruthy());
    await act(async () => undo?.());
    await waitFor(() => expect(block).toHaveBeenCalledTimes(2));
  } finally {
    off();
  }
});

test('«Rapporter samtalen» needs a reason, then reports the person with the conversation', async () => {
  const report = jest.spyOn(apiClient, 'submitReport');
  await renderWithProviders(<InnboksScreen />);
  await waitFor(() => expect(screen.getByText('Martin Solberg')).toBeTruthy());
  await fireEvent(row('Martin Solberg'), 'longPress');
  await fireEvent.press(await screen.findByTestId('row-report'));
  expect(await screen.findByText('Hva skjedde?')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('report-chat-send'));
  expect(screen.getByText('Velg en grunn')).toBeTruthy();
  expect(report).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Spam'));
  await fireEvent.press(screen.getByTestId('report-chat-send'));
  await waitFor(() => expect(report).toHaveBeenCalledWith(expect.objectContaining({ targetType: 'USER', reason: 'Spam', details: 'Samtale c-martin' })));
  expect(await screen.findByText('Takk for at du sa fra')).toBeTruthy();
});

test('the archive link sits under the list and opens «Arkivert» with a back arrow', async () => {
  // the in-memory client reads archived from the same flags as pins (0109)
  (inbox.flags as Record<string, object>)['c-martin'] = { archived: true };
  await renderWithProviders(<InnboksScreen />);
  await fireEvent.press(await screen.findByTestId('arch-link'));
  expect(await screen.findByText('Arkivert')).toBeTruthy();
  expect(screen.getByText('Martin Solberg')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('arch-back'));
  expect(await screen.findByText('Meldinger')).toBeTruthy();
});
