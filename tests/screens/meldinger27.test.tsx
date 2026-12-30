/** Meldinger 2027: kinds of chat, «Merk som ulest», «Slett samtalen», group chats and the folders. */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { InnboksScreen } from '@/screens/InnboksScreen';
import { inbox } from '@mocks/mockInbox';
import { chatRepository } from '@mocks/data/chatRepository';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { inboxLocal } from '@/lib/inboxLocal';
import { toast } from '@/lib/toast';
import { safePush } from '@/lib/nav';
import { renderWithProviders } from '../testUtils';

jest.mock('@/lib/nav', () => ({ safePush: jest.fn(), safeNavigate: jest.fn() }));

beforeEach(() => {
  inbox._reset();
  chatRepository._reset();
  noticeboardStore._reset();
  inboxLocal._reset();
  (safePush as jest.Mock).mockClear();
});

// the conversation row, not the face at the top (both start with the name)
// (faces come first in the tree, so the row is the last link with that name)
const row = (name: string) => screen.getAllByLabelText(new RegExp(`^${name}, `)).filter((el) => el.props.accessibilityRole === 'link').pop()!;

test('a row shows the job status from the tilbud, and «Oppdrag» keeps only chats about an oppdrag', async () => {
  await renderWithProviders(<InnboksScreen />);
  await waitFor(() => expect(screen.getByText('Emma Larsen')).toBeTruthy());
  // Emma sent me a tilbud on my oppdrag; Martin's was accepted
  expect(row('Emma Larsen').props.accessibilityLabel).toMatch(/Nytt tilbud/);
  expect(row('Martin Solberg').props.accessibilityLabel).toMatch(/Avtalt/);
  await fireEvent.press(screen.getByText('Tilbyr hjelp'));
  expect(await screen.findByText('Ingen samtaler om «Tilbyr hjelp»')).toBeTruthy();
  await fireEvent.press(screen.getByText('Oppdrag'));
  expect(await screen.findByText('Emma Larsen')).toBeTruthy();
});

test('«Merk som ulest» brings the unread badge back until the chat is opened', async () => {
  await renderWithProviders(<InnboksScreen />);
  await waitFor(() => expect(screen.getByText('Martin Solberg')).toBeTruthy());
  expect(row('Martin Solberg').props.accessibilityLabel).not.toMatch(/ulest/);
  await fireEvent(row('Martin Solberg'), 'longPress');
  await fireEvent.press(await screen.findByText('Merk ulest'));
  await waitFor(() => expect(row('Martin Solberg').props.accessibilityLabel).toMatch(/1 ulest/));
  await fireEvent.press(row('Martin Solberg'));
  expect(safePush).toHaveBeenCalledWith('/chat/c-martin');
  await waitFor(() => expect(row('Martin Solberg').props.accessibilityLabel).not.toMatch(/ulest/));
});

test('«Slett samtalen» hides it only for me, and Angre brings it back', async () => {
  let undo: (() => void) | undefined;
  const off = toast.subscribe((t) => (undo = t.action?.onPress));
  try {
    await renderWithProviders(<InnboksScreen />);
    await waitFor(() => expect(screen.getAllByText('Andreas').length).toBeGreaterThan(0));
    await fireEvent(row('Andreas'), 'longPress');
    // Ny-Meldinger-Valg: «Slett samtalen» is one step in, under «Flere valg»
    await fireEvent.press(await screen.findByTestId('row-more'));
    await fireEvent.press(await screen.findByText('Slett samtalen'));
    await waitFor(() => expect(screen.queryAllByText('Andreas')).toHaveLength(0));
    // nothing is deleted on the server
    expect(chatRepository.getConversation('c-sara')).toBeTruthy();
    undo?.();
    expect((await screen.findAllByText('Andreas')).length).toBeGreaterThan(0);
  } finally {
    off();
  }
});

test('a deleted conversation comes back when a new message arrives', async () => {
  const sara = chatRepository.getConversation('c-sara')!;
  inboxLocal.hide('c-sara', sara.lastMessageAt);
  chatRepository._receive('c-sara', 'Er du der?', sara.counterpart.id);
  await renderWithProviders(<InnboksScreen />);
  expect((await screen.findAllByText('Andreas')).length).toBeGreaterThan(0);
});

test('the arrangement I made has its group chat under «Grupper», with its last message', async () => {
  const post = noticeboardStore.create({
    kind: 'GENERAL',
    title: 'Dugnad: skøytebane',
    body: 'Vi måker isen.',
    place: 'Fåberg',
    municipality: 'Lillehammer',
    eventType: 'DUGNAD',
    eventAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
  });
  await apiClient.postEventMessage(post.id, 'Kan noen ta med en ekstra spade?');
  await renderWithProviders(<InnboksScreen />);
  await fireEvent.press(await screen.findByText('Grupper'));
  expect(await screen.findByText('Dugnad: skøytebane')).toBeTruthy();
  expect(await screen.findByText('Du: Kan noen ta med en ekstra spade?')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/^Dugnad: skøytebane, /));
  expect(safePush).toHaveBeenCalledWith(`/arrangement/${post.id}/chat`);
});

test('with no group chats, «Grupper» says how to join one', async () => {
  await renderWithProviders(<InnboksScreen />);
  await fireEvent.press(await screen.findByText('Grupper'));
  expect(await screen.findByText('Ingen gruppechatter')).toBeTruthy();
  expect(screen.getByText('Svar «Kommer» på et arrangement for å bli med.')).toBeTruthy();
});

test('a folder from «Mapper» shows as a chip that clears it', async () => {
  await renderWithProviders(<InnboksScreen />);
  await waitFor(() => expect(screen.getByText('Emma Larsen')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Flere valg for meldinger'));
  await fireEvent.press(await screen.findByText('Mapper'));
  await fireEvent.press(await screen.findByLabelText(/^Mine oppdrag/));
  const chip = await screen.findByLabelText('Mine oppdrag. Fjern filteret');
  await fireEvent.press(chip);
  await waitFor(() => expect(screen.queryByLabelText('Mine oppdrag. Fjern filteret')).toBeNull());
});

test('the list fails calmly and can be tried again', async () => {
  const spy = jest.spyOn(apiClient, 'listConversations').mockRejectedValue(new Error('offline'));
  try {
    await renderWithProviders(<InnboksScreen />);
    expect(await screen.findByText('Ingen forbindelse')).toBeTruthy();
    spy.mockRestore();
    await fireEvent.press(screen.getByText('Prøv igjen'));
    expect(await screen.findByText('Emma Larsen')).toBeTruthy();
  } finally {
    spy.mockRestore();
  }
});
