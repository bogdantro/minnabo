import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { chatKeys } from '@/api/queries';
import { router } from 'expo-router';
import { StartChatScreen } from '@/screens/StartChatScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { repositories } from '@mocks/data/repositories';
import { renderWithProviders } from '../testUtils';

beforeEach(() => {
  jest.clearAllMocks();
  chatRepository._reset();
  repositories.listings._reset();
});

const convFor = (listingId: string) =>
  chatRepository.listConversations().filter((c) => c.listing.id === listingId);

test('a fresh conversation shows the pinned oppdrag, intro, safety note and openers – nothing is created yet', async () => {
  const before = convFor('l-vaskehjelp').length;
  await renderWithProviders(<StartChatScreen listingId="l-vaskehjelp" />);
  await waitFor(() => expect(screen.getByText('Si hei til Emma')).toBeTruthy());
  expect(screen.getByText('Vaskehjelp før visning')).toBeTruthy();
  expect(screen.getByText(/Del aldri koder fra Vipps/)).toBeTruthy();
  expect(screen.getByLabelText('Forslag')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  expect(convFor('l-vaskehjelp')).toHaveLength(before);
});

test('a suggestion starts the message with «Hei!»; sending creates the conversation, then «Gå til samtalen»', async () => {
  await renderWithProviders(<StartChatScreen listingId="l-vaskehjelp" />);
  await waitFor(() => expect(screen.getByText('Si hei til Emma')).toBeTruthy());
  expect(screen.getByLabelText('Send')).toBeDisabled();
  // the keyboard's return key sends (change log: every chat field)
  expect(screen.getByLabelText('Melding til Emma').props.returnKeyType).toBe('send');
  expect(screen.getByLabelText('Melding til Emma').props.placeholder).toBe('Melding til Emma …');

  await fireEvent.press(screen.getByText('Kan du fortelle litt mer?'));
  expect(screen.getByLabelText('Melding til Emma').props.value).toBe('Hei! Kan du fortelle litt mer?');
  // a second suggestion is added after what is written
  await fireEvent.press(screen.getByText('Skal jeg ta med utstyr?'));
  expect(screen.getByLabelText('Melding til Emma').props.value).toBe('Hei! Kan du fortelle litt mer? Skal jeg ta med utstyr?');
  await fireEvent.press(screen.getByLabelText('Send'));

  await waitFor(() => expect(screen.getByText('Sendt · du får varsel når Emma svarer')).toBeTruthy());
  expect(screen.getByText('Melding sendt til Emma')).toBeTruthy();
  // one message from here; the suggestions are gone and the button stays off
  expect(screen.queryByText('Kan du fortelle litt mer?')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Melding til Emma'), 'En til');
  expect(screen.getByLabelText('Send')).toBeDisabled();
  const conv = convFor('l-vaskehjelp')[0];
  expect(chatRepository.getMessages(conv.id).some((m) => m.text === 'Hei! Kan du fortelle litt mer? Skal jeg ta med utstyr?')).toBe(true);

  await fireEvent.press(screen.getByText('Gå til samtalen'));
  expect(router.replace).toHaveBeenCalledWith(`/chat/${conv.id}`);
});

test('the greeting uses the same rating and Vipps line as the profile', async () => {
  await renderWithProviders(<StartChatScreen listingId="l-vaskehjelp" />);
  await waitFor(() => expect(screen.getByText(/^Bekreftet med Vipps/)).toBeTruthy());
});

test('an offer shows offer openers and links back to the offer', async () => {
  await renderWithProviders(<StartChatScreen listingId="l-tilbyr-gressklipping" />);
  await waitFor(() => expect(screen.getByText('Har du ledig i helgen?')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText(/Se oppføringen:/));
  expect(router.push).toHaveBeenCalledWith('/oppdrag/l-tilbyr-gressklipping');
});

// The saved query cache survives a restart. A conversation in it can be gone (deleted, or new ids after a reload in the
// preview), and following it ended on «Noe gikk galt» instead of letting the person write.
test('a conversation that is only in the saved cache does not send you away from Ny samtale', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, gcTime: Infinity } } });
  const listing = repositories.listings.get('l-vaskehjelp')!;
  const first = chatRepository.listConversations()[0];
  const gone = { ...first, id: 'c-gone', listing: { ...first.listing, id: listing.id }, lastMessagePreview: 'Hei!' };
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={qc}>
        <StartChatScreen listingId="l-vaskehjelp" />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  // like PersistQueryClientProvider: the saved list arrives after mount, with the time it was saved
  await act(async () => {
    qc.setQueryData(chatKeys.conversations(undefined, undefined), [gone], { updatedAt: Date.now() - 60 * 60 * 1000 });
  });
  await waitFor(() => expect(screen.getByText('Si hei til Emma')).toBeTruthy());
  await waitFor(() => expect(qc.getQueryState(chatKeys.conversations(undefined, undefined))?.dataUpdatedAt).toBeGreaterThan(Date.now() - 10 * 1000));
  expect(router.replace).not.toHaveBeenCalledWith('/chat/c-gone');
});
