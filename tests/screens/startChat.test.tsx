import { fireEvent, screen, waitFor } from '@testing-library/react-native';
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
  expect(screen.getByText('Forslag')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  expect(convFor('l-vaskehjelp')).toHaveLength(before);
});

test('an opener fills the composer; sending creates the conversation and shows the banner', async () => {
  await renderWithProviders(<StartChatScreen listingId="l-vaskehjelp" />);
  await waitFor(() => expect(screen.getByText('Si hei til Emma')).toBeTruthy());
  expect(screen.getByLabelText('Send melding')).toBeDisabled();

  await fireEvent.press(screen.getByText('Kan du fortelle litt mer?'));
  expect(screen.getByLabelText('Melding til Emma').props.value).toBe('Kan du fortelle litt mer?');
  await fireEvent.press(screen.getByLabelText('Send melding'));

  await waitFor(() => expect(screen.getByText('Samtalen er i gang')).toBeTruthy());
  expect(screen.getByText(/Sendt/)).toBeTruthy();
  expect(screen.getByText('Du får varsel når Emma svarer.')).toBeTruthy();
  const conv = convFor('l-vaskehjelp')[0];
  expect(chatRepository.getMessages(conv.id).some((m) => m.text === 'Kan du fortelle litt mer?')).toBe(true);

  await fireEvent.press(screen.getByText('Fortsett samtalen'));
  expect(router.replace).toHaveBeenCalledWith(`/chat/${conv.id}`);
});

test('an offer shows offer openers and links back to the offer', async () => {
  await renderWithProviders(<StartChatScreen listingId="l-tilbyr-gressklipping" />);
  await waitFor(() => expect(screen.getByText('Har du ledig i helgen?')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText(/Se oppføringen:/));
  expect(router.push).toHaveBeenCalledWith('/oppdrag/l-tilbyr-gressklipping');
});
