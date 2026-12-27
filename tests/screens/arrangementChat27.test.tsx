/** ArrangementChat 2027: the group chat for an arrangement – header card, sending, «Om gruppen», youth lock. */
import { fireEvent, screen } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { EventChatScreen } from '@/screens/EventChatScreen';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { extras } from '@mocks/mockClient';
import { formatTime } from '@/lib/datetime';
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

test('«Om gruppen» lists who comes and can mute the group', async () => {
  const post = makeEvent();
  await renderWithProviders(<EventChatScreen noticeId={post.id} />);
  await fireEvent.press(await screen.findByLabelText('Om gruppen'));
  expect(await screen.findByText('Se arrangementet')).toBeTruthy();
  expect(screen.getByText('1 deltaker')).toBeTruthy();
  expect(screen.getByText('Rapporter en melding')).toBeTruthy();
  await fireEvent.press(screen.getByRole('switch', { name: 'Demp varsler' }));
  expect(await screen.findByRole('switch', { name: 'Demp varsler', checked: true })).toBeTruthy();
});

test('a youth account gets a calm lock instead of the chat', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' });
  extras.guardian.youth = true;
  const post = makeEvent();
  await renderWithProviders(<EventChatScreen noticeId={post.id} />);
  expect(await screen.findByText('Ikke for ungdomskonto')).toBeTruthy();
  expect(screen.queryByLabelText('Skriv til alle som kommer')).toBeNull();
});
