/** ArrangementChat 2027: the group chat for an arrangement – header card, sending, «Om gruppen», youth lock. */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { EventChatScreen } from '@/screens/EventChatScreen';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { extras } from '@mocks/mockClient';
import { formatTime } from '@/lib/datetime';
import { toast } from '@/lib/toast';
import { renderWithProviders } from '../testUtils';

jest.mock('@/lib/nav', () => ({ safePush: jest.fn(), safeNavigate: jest.fn() }));

beforeEach(() => {
  extras.reset();
  noticeboardStore._reset();
});

const makeEvent = () =>
  noticeboardStore.create({
    kind: 'GENERAL',
    title: 'Dugnad: skøytebane',
    body: 'Vi måker isen.',
    place: 'Stampesletta',
    municipality: 'Lillehammer',
    eventType: 'DUGNAD',
    eventAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
  });

test('the host sees the arrangement card, the messages and can write to the group', async () => {
  const post = makeEvent();
  await apiClient.postEventMessage(post.id, 'Ta med skuffe hvis du har.');
  await renderWithProviders(<EventChatScreen noticeId={post.id} />);

  expect(await screen.findByText('Ta med skuffe hvis du har.')).toBeTruthy();
  expect(screen.getAllByText('Dugnad: skøytebane').length).toBeGreaterThan(0);
  expect(screen.getByText(`Du arrangerer · kl. ${formatTime(post.eventAt!)}`)).toBeTruthy();
  expect(screen.getByText(/^Chatten stenger /)).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Skriv til alle som kommer'), 'Kaffe fra halv elleve.');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('Kaffe fra halv elleve.')).toBeTruthy();
  expect((await apiClient.listEventMessages(post.id)).at(-1)?.body).toBe('Kaffe fra halv elleve.');
});

test('the bell in the header mutes the group and says so', async () => {
  const post = makeEvent();
  await renderWithProviders(<EventChatScreen noticeId={post.id} />);
  const info = jest.spyOn(toast, 'info');
  await fireEvent.press(await screen.findByLabelText('Demp varsler'));
  expect(info).toHaveBeenCalledWith('Varsler er dempet', expect.anything());
  expect(await screen.findByLabelText('Slå på varsler')).toBeTruthy();
});

test('the name in the header bar is the one header of the screen, and Enter sends', async () => {
  const post = makeEvent();
  await renderWithProviders(<EventChatScreen noticeId={post.id} />);
  // Wait for the loaded screen: under load the first render can still be the skeleton.
  const field = await screen.findByLabelText('Skriv til alle som kommer', {}, { timeout: 5000 });
  const headers = screen.getAllByRole('header');
  expect(headers).toHaveLength(1);
  expect(headers[0]).toHaveTextContent('Dugnad: skøytebane');
  expect(field.props.returnKeyType).toBe('send');
  await fireEvent.changeText(field, 'Ses der.');
  await fireEvent(field, 'submitEditing');
  expect(await screen.findByText('Ses der.')).toBeTruthy();
});

test('«Om gruppen» lists who is in the chat and has a report row', async () => {
  const post = makeEvent();
  await renderWithProviders(<EventChatScreen noticeId={post.id} />);
  await fireEvent.press(await screen.findByLabelText('Om gruppen'));
  expect(await screen.findByText('Med i chatten · 1')).toBeTruthy();
  expect(screen.getByText('Kommer · 0')).toBeTruthy();
  expect(screen.getByText('Arrangør · kommer')).toBeTruthy();
  expect(screen.getByText('Rapporter noe i chatten')).toBeTruthy();
});

const asNeighbour = () => {
  const post = makeEvent();
  // the arrangement belongs to Jonas, so I am a guest who has not answered yet
  Object.assign(post, { authorProfileId: 'u-jonas' });
  return post;
};

test('a neighbour who has not answered gets «Kommer» / «Kanskje» instead of the field, and «Kommer» lets them in', async () => {
  const post = asNeighbour();
  const success = jest.spyOn(toast, 'success');
  await renderWithProviders(<EventChatScreen noticeId={post.id} />);
  expect(await screen.findByText('Svar «Kommer» eller «Kanskje» for å skrive i chatten.')).toBeTruthy();
  expect(screen.queryByLabelText('Skriv til alle som kommer')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Kommer' }));
  await waitFor(() => expect(success).toHaveBeenCalledWith('Du kommer! Du er med i chatten.'));
  expect(await screen.findByLabelText('Skriv til alle som kommer')).toBeTruthy();
  expect((await apiClient.eventRsvps(post.id)).mine).toBe('GOING');
});

test('a guest changes the answer to «Kanskje» and «Kan ikke» in «Om gruppen»', async () => {
  const post = asNeighbour();
  await apiClient.setEventRsvp(post.id, 'GOING');
  const success = jest.spyOn(toast, 'success');
  await renderWithProviders(<EventChatScreen noticeId={post.id} />);
  expect(await screen.findByText(`Du kommer · kl. ${formatTime(post.eventAt!)}`)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Om gruppen'));
  expect(await screen.findByText('Ditt svar')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Kanskje' }));
  await waitFor(() => expect(success).toHaveBeenCalledWith('Du har svart «Kanskje»'));
  expect((await apiClient.eventRsvps(post.id)).mine).toBe('MAYBE');
  await fireEvent.press(screen.getByRole('radio', { name: 'Kan ikke' }));
  await waitFor(() => expect(success).toHaveBeenCalledWith('Du har svart «Kan ikke»'));
  expect((await apiClient.eventRsvps(post.id)).mine).toBe('NOT_GOING');
});

test('a youth account gets a calm lock instead of the chat', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' });
  extras.guardian.youth = true;
  const post = makeEvent();
  await renderWithProviders(<EventChatScreen noticeId={post.id} />);
  expect(await screen.findByText('Ikke for ungdomskonto')).toBeTruthy();
  expect(screen.queryByLabelText('Skriv til alle som kommer')).toBeNull();
});
