/**
 * «Selges» on oppslag and the oppslag's own page (0191): a seller writes a price and condition, a neighbour
 * sends a message straight to the seller, the chat shows the item, and every oppslag opens on a page of its own
 * with its svar, where «Svar» under one svar answers that neighbour.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { chatRepository } from '@mocks/data/chatRepository';
import { profileRepository } from '@mocks/data/profileRepository';
import { safePush } from '@/lib/nav';
import { FeedComposer } from '@/components/community/FeedComposer';
import { NoticeboardScreen } from '@/screens/NoticeboardScreen';
import { FellesskapScreen } from '@/screens/FellesskapScreen';
import { OppslagScreen } from '@/screens/OppslagScreen';
import { ChatScreen } from '@/screens/ChatScreen';
import { renderWithProviders } from '../testUtils';

// the board and the chat are big screens: their first render takes a while on a cold cache
jest.setTimeout(60_000);

jest.mock('@/lib/nav', () => ({ safePush: jest.fn(), safeNavigate: jest.fn(), safeBack: jest.fn() }));

const LONG = 'Svart, uttrekkbart spisebord med 6 stoler. Bordet er godt brukt og stødig, med riper og småskader som kan skjules med duk.';

/** A neighbour's «Selges» oppslag (Emma sells, the signed-in user reads). */
function emmaSells() {
  const post = noticeboardStore.create({
    kind: 'GENERAL',
    title: 'Spisebord selges',
    body: LONG,
    place: 'Vingnes',
    municipality: 'Lillehammer',
    sale: { price: 500, free: false, negotiable: true, condition: 'GOOD', delivery: 'PICKUP' },
  });
  post.authorProfileId = 'u-emma';
  return post;
}

beforeEach(() => {
  noticeboardStore._reset();
  chatRepository._reset();
  jest.mocked(safePush).mockClear();
});

// ------------------------------------------------------------
// Writing a sale
// ------------------------------------------------------------

async function openSaleComposer() {
  await renderWithProviders(
    <FeedComposer visible me={{ id: 'u1', name: 'Kari H.', initials: 'KH' }} kommune="Lillehammer" place="Vingnes" nabolag={null} onClose={() => {}} initialType="sale" />,
  );
  await fireEvent.changeText(screen.getByTestId('composer-title'), 'Barnesykkel 16 tommer');
  await fireEvent.changeText(screen.getByTestId('composer-body'), 'Lite brukt, passer 4–6 år. Hjelm følger med.');
}

test('a sale without a price is not published and says to write a price or pick «Gis bort»', async () => {
  await openSaleComposer();
  const before = noticeboardStore.list().length;
  await fireEvent.press(screen.getByTestId('composer-publish'));
  expect(await screen.findByText('Skriv en pris, eller velg «Gis bort».')).toBeTruthy();
  expect(noticeboardStore.list()).toHaveLength(before);
});

test('a sale is published with its price and condition', async () => {
  await openSaleComposer();
  await fireEvent.changeText(screen.getByTestId('sale-price'), '350');
  // the condition is a select: the field opens the choices
  await fireEvent.press(screen.getByTestId('sale-condition'));
  await fireEvent.press(await screen.findByTestId('sale-condition-LIKE_NEW'));
  expect(screen.getByTestId('sale-condition').props.accessibilityLabel).toBe('Tilstand: Som ny');
  await fireEvent.press(screen.getByTestId('composer-publish'));
  await waitFor(() => expect(noticeboardStore.list().find((p) => p.title === 'Barnesykkel 16 tommer')).toBeTruthy());
  const post = noticeboardStore.list().find((p) => p.title === 'Barnesykkel 16 tommer')!;
  expect(post.kind).toBe('GENERAL');
  expect(post.sale).toMatchObject({ price: 350, free: false, condition: 'LIKE_NEW' });
});

// ------------------------------------------------------------
// On the board
// ------------------------------------------------------------

test('a neighbour\'s sale shows the price with the payment note, and «Send melding» opens a chat with the seller', async () => {
  const post = emmaSells();
  await renderWithProviders(<NoticeboardScreen />);
  const block = await screen.findByTestId(`sale-${post.id}`);
  expect(block).toBeTruthy();
  expect(screen.getByText('500 kr')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId(`sale-message-${post.id}`));
  await waitFor(() => expect(safePush).toHaveBeenCalledWith(expect.stringMatching(/^\/chat\//)));
  const conv = chatRepository.listConversations().find((c) => c.notice?.id === post.id);
  expect(conv?.counterpart.id).toBe('u-emma');
  expect(safePush).toHaveBeenCalledWith(`/chat/${conv!.id}`);
});

test('the seller marks their own sale as sold, and a sold sale no longer offers «Send melding»', async () => {
  const post = emmaSells();
  post.authorProfileId = profileRepository.currentUserId;
  await renderWithProviders(<NoticeboardScreen />);
  expect(screen.queryByTestId(`sale-message-${post.id}`)).toBeNull();
  await fireEvent.press(await screen.findByTestId(`sale-toggle-${post.id}`));
  await waitFor(() => expect(noticeboardStore.get(post.id)?.soldAt).toBeTruthy());
  expect(await screen.findByTestId(`sale-sold-${post.id}`)).toBeTruthy();
});

test('tapping an oppslag\'s title on the board opens its own page', async () => {
  const post = emmaSells();
  await renderWithProviders(<NoticeboardScreen />);
  await fireEvent.press(await screen.findByTestId(`post-open-${post.id}`));
  expect(safePush).toHaveBeenCalledWith(`/oppslag/${post.id}`);
});

test('tapping a photo on the board opens the oppslag\'s page, not the full-screen viewer', async () => {
  const post = emmaSells();
  Object.assign(post, { imageUrl: 'https://example.invalid/stol.jpg', imageUrls: ['https://example.invalid/stol.jpg'] });
  await renderWithProviders(<NoticeboardScreen />);
  const photo = (await screen.findAllByLabelText('Åpne oppslaget Spisebord selges')).find((el) => el.props.accessibilityRole === 'imagebutton')!;
  await fireEvent(photo, 'accessibilityTap');
  expect(safePush).toHaveBeenCalledWith(`/oppslag/${post.id}`);
});

test('tapping a photo in the Fellesskap feed opens the oppslag\'s page', async () => {
  const post = emmaSells();
  Object.assign(post, { imageUrl: 'https://example.invalid/stol.jpg', imageUrls: ['https://example.invalid/stol.jpg'] });
  await renderWithProviders(<FellesskapScreen />);
  await fireEvent.press(await screen.findByLabelText('Bilde 1 av 1. Åpne oppslaget'));
  expect(safePush).toHaveBeenCalledWith(`/oppslag/${post.id}`);
});

// ------------------------------------------------------------
// The oppslag's own page
// ------------------------------------------------------------

test('the oppslag page shows the whole text from the start, with the svar under it', async () => {
  const post = emmaSells();
  noticeboardStore.addComment(post.id, 'Er den fortsatt ledig?', 'u-jonas');
  await renderWithProviders(<OppslagScreen id={post.id} />);
  expect(await screen.findByText('Spisebord selges')).toBeTruthy();
  const visible = screen.getAllByText(LONG).find((n) => !n.props['aria-hidden']);
  expect(visible?.props.numberOfLines).toBeUndefined();
  expect(await screen.findByText('Er den fortsatt ledig?')).toBeTruthy();
  expect(screen.getByTestId('comment-input')).toBeTruthy();
});

test('«Svar» under a svar on the page answers in that thread, so that neighbour gets the varsel', async () => {
  const post = emmaSells();
  const first = noticeboardStore.addComment(post.id, 'Er den fortsatt ledig?', 'u-jonas');
  await renderWithProviders(<OppslagScreen id={post.id} />);
  await fireEvent.press(await screen.findByRole('button', { name: /^Svar / }));
  expect(screen.getByTestId('comment-replying')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('comment-input'), 'Ja, den er ledig!');
  await fireEvent.press(screen.getByTestId('comment-send'));
  await waitFor(() => expect(noticeboardStore.comments(post.id).some((c) => c.body === 'Ja, den er ledig!')).toBe(true));
  const answer = noticeboardStore.comments(post.id).find((c) => c.body === 'Ja, den er ledig!')!;
  expect(answer.parentId).toBe(first.id);
  await waitFor(() => expect(screen.queryByTestId('comment-replying')).toBeNull());
});

test('a link to an oppslag that is gone says so, with a way back to the board', async () => {
  await renderWithProviders(<OppslagScreen id="n-finnes-ikke" />);
  expect(await screen.findByTestId('oppslag-gone')).toBeTruthy();
  expect(screen.getByText('Til Oppslagstavla')).toBeTruthy();
});

// ------------------------------------------------------------
// The chat about a sale
// ------------------------------------------------------------

test('a chat about a sale shows the item with its price and condition, and opens the oppslag page', async () => {
  const post = emmaSells();
  const seller = profileRepository.getProfile('u-emma')!;
  const conversation = chatRepository.findOrCreateConversationForNotice(post, seller);
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);
  expect(await screen.findByText('500 kr · Pent brukt')).toBeTruthy();
  await fireEvent.press(screen.getByRole('link', { name: /Spisebord selges/ }));
  expect(safePush).toHaveBeenCalledWith(`/oppslag/${post.id}`);
});
