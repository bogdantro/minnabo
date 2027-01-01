/** Fellesskap and Arrangement (final 2027, group G4): the header line, the feed, the composer, comments, the ⋯ menu and the event page. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { neighbourhoodStore } from '@mocks/data/neighbourhoodStore';
import { extras } from '@mocks/mockClient';
import { community } from '@mocks/mockCommunity';
import { FellesskapScreen } from '@/screens/FellesskapScreen';
import { EventScreen } from '@/screens/EventScreen';
import { toast } from '@/lib/toast';
import { safePush } from '@/lib/nav';
import nb from '@/i18n/nb';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

jest.mock('@/lib/nav', () => ({ safePush: jest.fn(), safeNavigate: jest.fn() }));

const t = nb.xFelles;

beforeEach(() => {
  extras.reset();
  community._reset();
  noticeboardStore._reset();
  neighbourhoodStore._reset();
  (safePush as jest.Mock).mockClear();
});
afterEach(() => jest.restoreAllMocks());

/** An arrangement by another neighbour, three days ahead. */
const makeEvent = (title = 'Dugnad: skøytebane') => {
  const post = noticeboardStore.create({
    kind: 'GENERAL',
    title,
    body: 'Vi måker isen og spyler.',
    place: 'Stampesletta',
    municipality: 'Lillehammer',
    eventType: 'DUGNAD',
    eventAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
  });
  post.authorProfileId = 'u-emma';
  return post;
};

describe('the copy', () => {
  test('plurals: «1 kommentar» and «2 kommentarer», «1 nabo» and «142 naboer»', () => {
    expect(t.comments(1)).toBe('1 kommentar');
    expect(t.comments(2)).toBe('2 kommentarer');
    expect(t.areaLine('Nordre Ål', 1)).toBe('Nordre Ål nabolag · 1 nabo');
    expect(t.areaLine('Nordre Ål', 142)).toBe('Nordre Ål nabolag · 142 naboer');
    expect(t.counts(12, 8)).toBe('12 kommer · 8 kanskje');
    expect(t.types.ev.d).toBe('Dugnad, fest eller tur – naboer svarer «Kommer»');
  });
});

describe('the Fellesskap tab', () => {
  test('the header line and «Vis innlegg fra» read the members count from the same nabolag', async () => {
    await apiClient.joinNabolag('nb-2');
    const nab = (await apiClient.listNabolag()).find((n) => n.id === 'nb-2')!;
    await renderWithProviders(<FellesskapScreen />);
    const line = t.areaLine(nab.place, nab.memberCount);
    expect(await screen.findByText(line)).toBeTruthy();
    expect(levelOneHeaders()).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('felles-area'));
    expect(await screen.findByText(t.areaNabSub(nab.memberCount))).toBeTruthy();
    // «Hele Lillehammer» and «Vis innlegg» switch the line
    await fireEvent.press(screen.getByTestId('felles-scope-all'));
    await fireEvent.press(screen.getByTestId('felles-area-apply'));
    expect(await screen.findByText('Hele Lillehammer')).toBeTruthy();
  });

  test('«Kommer» on an arrangement in the feed answers it, and tapping it again takes it back', async () => {
    const post = makeEvent();
    await renderWithProviders(<FellesskapScreen />);
    await fireEvent.press(await screen.findByTestId(`feed-going-${post.id}`));
    await waitFor(async () => expect((await apiClient.eventRsvps(post.id)).mine).toBe('GOING'));
    expect(await screen.findByText(t.counts(1, 0))).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`feed-going-${post.id}`));
    await waitFor(async () => expect((await apiClient.eventRsvps(post.id)).mine).toBeNull());
  });

  test('⋯ → «Lagre innlegget» shows «Lagret» with «Se lagrede», and the option turns into «Fjern fra lagrede»', async () => {
    const success = jest.spyOn(toast, 'success');
    const post = makeEvent();
    await renderWithProviders(<FellesskapScreen />);
    await fireEvent.press(await screen.findByTestId(`feed-more-${post.id}`));
    await fireEvent.press(await screen.findByText('Lagre innlegget'));
    await waitFor(() => expect(success).toHaveBeenCalledWith('Lagret', expect.objectContaining({ action: expect.objectContaining({ label: 'Se lagrede' }) })));
    success.mock.calls.find((c) => c[0] === 'Lagret')![1]!.action!.onPress();
    expect(safePush).toHaveBeenCalledWith('/lagrede');
    await fireEvent.press(screen.getByTestId(`feed-more-${post.id}`));
    await fireEvent.press(await screen.findByText('Fjern fra lagrede'));
    await waitFor(() => expect(success).toHaveBeenCalledWith('Fjernet fra lagrede', expect.anything()));
  });

  test('«Rapporter innlegget» asks for a reason first, then thanks and hides the post', async () => {
    const report = jest.spyOn(apiClient, 'submitReport');
    const post = makeEvent('Rart innlegg');
    await renderWithProviders(<FellesskapScreen />);
    await fireEvent.press(await screen.findByTestId(`feed-more-${post.id}`));
    await fireEvent.press(await screen.findByText('Rapporter innlegget'));
    await fireEvent.press(await screen.findByTestId('report-send'));
    expect(await screen.findByText('Velg en grunn')).toBeTruthy();
    expect(report).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Svindel eller spam'));
    await fireEvent.press(screen.getByTestId('report-send'));
    expect(await screen.findByText('Takk for at du sa fra')).toBeTruthy();
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ targetType: 'USER', targetId: 'u-emma', reason: 'Svindel eller spam' }));
    await waitFor(() => expect(screen.queryByTestId(`feed-post-${post.id}`)).toBeNull());
  });

  test('the composer: errors only after the first try, then the post is shared', async () => {
    const create = jest.spyOn(apiClient, 'createNoticeboardPost');
    await renderWithProviders(<FellesskapScreen />);
    await fireEvent.press(await screen.findByTestId('felles-composer'));
    expect(await screen.findByText('Hva vil du dele?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('composer-type-ev'));
    expect(await screen.findByText('Nytt arrangement')).toBeTruthy();
    expect(screen.queryByText('Skriv en tittel på minst 4 tegn')).toBeNull();
    await fireEvent.press(screen.getByTestId('composer-publish'));
    expect(await screen.findByText('Skriv en tittel på minst 4 tegn')).toBeTruthy();
    expect(screen.getByText('Skriv minst 10 tegn')).toBeTruthy();
    expect(screen.getByText('Skriv når arrangementet er')).toBeTruthy();
    expect(create).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('composer-title'), 'Dugnad i lekeparken');
    await fireEvent.changeText(screen.getByTestId('composer-body'), 'Vi raker løv og maler benkene.');
    await fireEvent.press(screen.getByTestId('composer-date'));
    await fireEvent.press(await screen.findByTestId('composer-day-2'));
    await fireEvent.changeText(screen.getByTestId('composer-time'), '18:00');
    expect(screen.getByText('30/600')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('composer-publish'));
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ kind: 'GENERAL', title: 'Dugnad i lekeparken', eventType: 'DUGNAD' })));
    const at = new Date(create.mock.calls[0][0].eventAt!);
    expect([at.getHours(), at.getMinutes()]).toEqual([18, 0]);
  });

  test('«Spørsmål» becomes an Anbefalinger oppslag and «Låne ut noe» a «Lån ut» oppslag', async () => {
    const create = jest.spyOn(apiClient, 'createNoticeboardPost');
    await renderWithProviders(<FellesskapScreen />);
    await fireEvent.press(await screen.findByTestId('felles-composer'));
    await fireEvent.press(await screen.findByTestId('composer-type-ask'));
    expect(await screen.findByText('Ikke del adresse eller telefonnummer i spørsmålet.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('composer-title'), 'Snekker i nærheten?');
    await fireEvent.changeText(screen.getByTestId('composer-body'), 'Noen som kan anbefale en snekker?');
    await fireEvent.press(screen.getByTestId('composer-publish'));
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ kind: 'GENERAL', topic: 'RECOMMEND' })));

    await fireEvent.press(await screen.findByTestId('felles-composer'));
    await fireEvent.press(await screen.findByTestId('composer-type-lend'));
    await fireEvent.changeText(screen.getByTestId('composer-title'), 'Tilhenger 750 kg');
    await fireEvent.changeText(screen.getByTestId('composer-body'), 'Står ledig i oppkjørselen.');
    await fireEvent.press(screen.getByTestId('composer-publish'));
    await waitFor(() => expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'TOOL_LEND', title: 'Tilhenger 750 kg' })));
  });

  test('comments: the field sends with the keyboard key, «Svar» writes «@Name» under the thread, likes count', async () => {
    const post = makeEvent();
    noticeboardStore.addComment(post.id, 'Kommer med spade!', 'u-jonas');
    await renderWithProviders(<FellesskapScreen />);
    await fireEvent.press(await screen.findByTestId(`feed-comments-${post.id}`));
    expect(await screen.findByText('Kommer med spade!')).toBeTruthy();
    expect(screen.getByText('1 kommentar')).toBeTruthy();
    const input = screen.getByTestId('comment-input');
    expect(input.props.returnKeyType).toBe('send');
    expect(input.props.placeholder).toBe('Spør om arrangementet …');

    const first = (await apiClient.listNoticeComments(post.id))[0];
    await fireEvent.press(screen.getByTestId(`comment-reply-${first.id}`));
    expect(await screen.findByTestId('comment-replying')).toBeTruthy();
    await fireEvent.changeText(input, 'Supert, takk');
    await fireEvent(input, 'submitEditing');
    await waitFor(async () => expect((await apiClient.listNoticeComments(post.id)).length).toBe(2));
    const answer = (await apiClient.listNoticeComments(post.id))[1];
    expect(answer.body.startsWith('@')).toBe(true);
    expect(answer.parentId).toBe(first.id);
    expect(await screen.findByText('2 kommentarer')).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`comment-like-${first.id}`));
    await waitFor(() => expect(within(screen.getByTestId(`comment-${first.id}`)).getByText('Liker')).toBeTruthy());
  });

  test('a youth sees the feed but no bell and no group chat chip', async () => {
    jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' });
    const post = makeEvent();
    await apiClient.setEventRsvp(post.id, 'GOING');
    await renderWithProviders(<FellesskapScreen />);
    expect(await screen.findByTestId(`feed-post-${post.id}`)).toBeTruthy();
    await waitFor(() => expect(screen.queryByLabelText('Varsler')).toBeNull());
    expect(screen.queryByTestId(`feed-chat-${post.id}`)).toBeNull();
  });
});

describe('the event page', () => {
  test('Kommer / Kanskje / Kan ikke, and «Hvor mange kommer dere?» counts people', async () => {
    const post = makeEvent();
    await renderWithProviders(<EventScreen noticeId={post.id} />);
    expect(await screen.findByText('Kommer du?')).toBeTruthy();
    expect(levelOneHeaders()).toHaveLength(1);

    await fireEvent.press(screen.getByTestId('event-rsvp-GOING'));
    expect(await screen.findByText('Du kommer! Du er med i gruppechatten.')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('event-party-up'));
    await waitFor(async () => expect((await apiClient.eventRsvps(post.id)).people).toBe(2));
    expect(await screen.findByText(t.counts(2, 0))).toBeTruthy();

    await fireEvent.press(screen.getByTestId('event-rsvp-MAYBE'));
    expect(await screen.findByText('Du har svart «Kanskje».')).toBeTruthy();
    await waitFor(async () => expect((await apiClient.eventRsvps(post.id)).myParty).toBe(1));
    expect(screen.queryByTestId('event-party')).toBeNull();

    await fireEvent.press(screen.getByTestId('event-rsvp-NOT_GOING'));
    expect(await screen.findByText('Du har svart «Kan ikke».')).toBeTruthy();
    const r = await apiClient.eventRsvps(post.id);
    expect(r.mine).toBe('NOT_GOING');
    expect(r.answers).toHaveLength(0);
    // «Kan ikke» is not in the group chat
    expect(await apiClient.canUseEventChat(post.id)).toBe(false);
  });

  test('⋯ → «Lagre» toggles to «Fjern fra lagrede» with the same toasts as Fellesskap', async () => {
    const success = jest.spyOn(toast, 'success');
    const post = makeEvent();
    await renderWithProviders(<EventScreen noticeId={post.id} />);
    await fireEvent.press(await screen.findByTestId('event-more'));
    await fireEvent.press(await screen.findByText('Lagre'));
    await waitFor(() => expect(success).toHaveBeenCalledWith('Lagret', expect.objectContaining({ action: expect.objectContaining({ label: 'Se lagrede' }) })));
    await fireEvent.press(screen.getByTestId('event-more'));
    expect(await screen.findByText('Fjern fra lagrede')).toBeTruthy();
  });

  test('an unknown arrangement shows «Fant ikke arrangementet»', async () => {
    await renderWithProviders(<EventScreen noticeId="n-missing" />);
    expect(await screen.findByText('Fant ikke arrangementet')).toBeTruthy();
  });

  test('my own arrangement has no answer bar but opens the group chat', async () => {
    const post = noticeboardStore.create({
      kind: 'GENERAL',
      title: 'Grillkveld',
      body: 'Ta med noe å grille.',
      place: 'Nordre Ål',
      municipality: 'Lillehammer',
      eventType: 'ANNET',
      eventAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
    await renderWithProviders(<EventScreen noticeId={post.id} />);
    expect(await screen.findByText('Dette er arrangementet ditt')).toBeTruthy();
    expect(screen.queryByText('Kommer du?')).toBeNull();
    await fireEvent.press(screen.getByTestId('event-chat'));
    expect(safePush).toHaveBeenCalledWith(`/arrangement/${post.id}/chat`);
  });
});

test('a band in the page colour covers the clock, so the title never scrolls up under the status bar (TestFlight)', async () => {
  await renderWithProviders(<FellesskapScreen />);
  const cover = await screen.findByTestId('status-cover');
  // the test phone has a 47 px status bar
  expect(JSON.stringify(cover.props.style)).toContain('"height":47');
});

test('«Del noe med naboene» comes after the «Nytt i nabolaget» heading, as the first thing in the feed', async () => {
  await renderWithProviders(<FellesskapScreen />);
  const all = screen.getAllByText(/^(Nytt i nabolaget|Del noe med naboene)$/).map((n) => n.props.children);
  expect(all).toEqual(['Nytt i nabolaget', 'Del noe med naboene']);
});
