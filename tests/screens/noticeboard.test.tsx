import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { NoticeboardScreen } from '@/screens/NoticeboardScreen';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { renderWithProviders } from '../testUtils';

beforeEach(() => noticeboardStore._reset());

test('the noticeboard lists posts in my kommune and filters by kind', async () => {
  await renderWithProviders(<NoticeboardScreen />);
  await waitFor(() => expect(screen.getByText('Gis bort: barnesykkel 16"')).toBeTruthy());
  expect(screen.getByText('Oppslagstavla')).toBeTruthy();
  // Gjøvik's tool-lending post is outside the Lillehammer demo user's kommune.
  expect(screen.queryByText('Låner ut: slagbormaskin og stige')).toBeNull();

  await fireEvent.press(screen.getByRole('radio', { name: 'Mistet og funnet' }));
  expect(await screen.findByText('Funnet: nøkkelknippe ved Søndre park')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Gis bort: barnesykkel 16"')).toBeNull());
});

test('compose validates type, title and text before publishing', async () => {
  await renderWithProviders(<NoticeboardScreen />);
  const before = noticeboardStore.list().length;

  await fireEvent.press((await screen.findAllByLabelText('Nytt oppslag'))[0]);
  await fireEvent.press(await screen.findByText('Publiser oppslag'));
  expect(screen.getByText('Velg hva slags oppslag det er')).toBeTruthy();
  expect(screen.getByText('Skriv en tittel på minst 4 tegn')).toBeTruthy();
  expect(screen.getByText('Skriv litt mer, minst 10 tegn')).toBeTruthy();

  await fireEvent.press(screen.getByRole('radio', { name: 'Gis bort' }));
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Gis bort: pallekarmer');
  await fireEvent.changeText(screen.getByLabelText('Tekst'), 'Fire stykker, hentes snarest.');
  await fireEvent.press(screen.getByText('Publiser oppslag'));

  await waitFor(() => expect(noticeboardStore.list().length).toBe(before + 1));
  expect(noticeboardStore.list()[0]).toMatchObject({ kind: 'GIVEAWAY', municipality: 'Lillehammer' });
});

test('«Lagre oppslaget» in the ⋯ menu saves an oppslag, and "Svar" adds a public comment under it', async () => {
  await renderWithProviders(<NoticeboardScreen />);
  await waitFor(() => expect(screen.getByText('Gis bort: barnesykkel 16"')).toBeTruthy());

  await fireEvent.press(screen.getByLabelText('Mer for Gis bort: barnesykkel 16"'));
  await fireEvent.press(await screen.findByText('Lagre oppslaget'));
  await waitFor(() => expect(noticeboardStore.savedIds()).toHaveLength(1));
  await fireEvent.press(screen.getByLabelText('Mer for Gis bort: barnesykkel 16"'));
  expect(await screen.findByText('Fjern fra lagrede')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('0 svar. Svar på Gis bort: barnesykkel 16"'));
  expect(await screen.findByText('Bli den første som svarer.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Ditt svar'), 'Er den fortsatt ledig?');
  // the send button is the round arrow next to the field
  await fireEvent.press(screen.getByTestId('comment-send'));
  expect((await screen.findAllByText('Er den fortsatt ledig?')).length).toBeGreaterThan(0);
  await waitFor(() => expect(noticeboardStore.comments('n-seed-1')).toHaveLength(1));
  // the card now counts it
  await waitFor(() => expect(screen.getByLabelText('1 svar. Svar på Gis bort: barnesykkel 16"')).toBeTruthy());
});

test('the owner can edit an oppslag and mark it as done', async () => {
  const mine = noticeboardStore.create({ kind: 'GIVEAWAY', title: 'Gis bort: bokhylle', body: 'Hvit bokhylle, hentes i dag.', place: 'Lillehammer', municipality: 'Lillehammer' });
  await renderWithProviders(<NoticeboardScreen />);
  await waitFor(() => expect(screen.getByText('Gis bort: bokhylle')).toBeTruthy());

  await fireEvent.press(screen.getByLabelText('Mer for Gis bort: bokhylle'));
  await fireEvent.press(await screen.findByText('Rediger'));
  await fireEvent.changeText(await screen.findByLabelText('Tittel'), 'Gis bort: hvit bokhylle');
  await fireEvent.press(screen.getByText('Lagre endringer'));
  await waitFor(() => expect(noticeboardStore.get(mine.id)?.title).toBe('Gis bort: hvit bokhylle'));

  await fireEvent.press(await screen.findByLabelText('Mer for Gis bort: hvit bokhylle'));
  await fireEvent.press(await screen.findByText('Marker som avsluttet'));
  await waitFor(() => expect(noticeboardStore.get(mine.id)?.doneAt).toBeTruthy());
  expect(await screen.findByText(/· avsluttet/)).toBeTruthy();
});

test('an arrangement (dugnad is one kind) asks for a day before it can be published', async () => {
  await renderWithProviders(<NoticeboardScreen />);
  await fireEvent.press(await screen.findByLabelText('Nytt oppslag'));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Arrangement' }));
  expect(screen.getByText('Hva slags arrangement?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Loppemarked'));
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Loppemarked i gata');
  await fireEvent.changeText(screen.getByLabelText('Tekst'), 'Ta med det du vil selge.');
  await fireEvent.press(screen.getByText('Publiser oppslag'));
  expect(await screen.findByText('Velg en dato for arrangementet.')).toBeTruthy();
});

test('a poll needs two choices, and is stored with the oppslag', async () => {
  await renderWithProviders(<NoticeboardScreen />);
  await fireEvent.press(await screen.findByLabelText('Nytt oppslag'));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Generelt' }));
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Når tar vi dugnaden?');
  await fireEvent.changeText(screen.getByLabelText('Tekst'), 'Stem på dagen som passer best.');
  await fireEvent.press(screen.getByLabelText('Legg til en avstemning'));
  await fireEvent.changeText(screen.getByLabelText('Valg 1'), 'Lørdag');
  await fireEvent.press(screen.getByText('Publiser oppslag'));
  expect(await screen.findByText('Skriv minst to valg, eller fjern avstemningen.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Valg 2'), 'Søndag');
  await fireEvent.press(screen.getByText('Publiser oppslag'));
  await waitFor(() => expect(noticeboardStore.list().find((p) => p.title === 'Når tar vi dugnaden?')?.pollOptions).toEqual(['Lørdag', 'Søndag']));
});

test('a heart counts at once and can be taken back', async () => {
  await renderWithProviders(<NoticeboardScreen />);
  await fireEvent.press(await screen.findByLabelText('Lik Gis bort: barnesykkel 16", 0 liker'));
  expect(await screen.findByLabelText('Lik Gis bort: barnesykkel 16", 1 liker')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Lik Gis bort: barnesykkel 16", 1 liker'));
  expect(await screen.findByLabelText('Lik Gis bort: barnesykkel 16", 0 liker')).toBeTruthy();
});

test('the board shows four oppslag, then «Vis N til» shows the rest', async () => {
  for (let i = 0; i < 6; i++) {
    noticeboardStore.create({ kind: 'GENERAL', title: `Oppslag nummer ${i}`, body: 'Bare et lite oppslag til naboene.', place: 'Lillehammer', municipality: 'Lillehammer' });
  }
  await renderWithProviders(<NoticeboardScreen />);
  await screen.findByText('Oppslag nummer 5');
  expect(screen.getAllByTestId(/^notice-/)).toHaveLength(4);
  const more = screen.getByText(/^Vis \d+ til$/);
  await fireEvent.press(more);
  await waitFor(() => expect(screen.queryByText(/^Vis \d+ til$/)).toBeNull());
  expect(screen.getAllByTestId(/^notice-/).length).toBeGreaterThan(4);
});

test('«Fjern oppslaget» asks first, and says the answers go too', async () => {
  const confirmSpy = jest.spyOn(jest.requireActual('@/lib/confirm'), 'confirm').mockResolvedValue(true);
  const mine = noticeboardStore.create({ kind: 'GIVEAWAY', title: 'Gis bort: stol', body: 'En stol, hentes i dag.', place: 'Lillehammer', municipality: 'Lillehammer' });
  await renderWithProviders(<NoticeboardScreen />);
  await fireEvent.press(await screen.findByLabelText('Mer for Gis bort: stol'));
  await fireEvent.press(await screen.findByText('Fjern oppslaget'));
  expect(confirmSpy).toHaveBeenCalledWith(expect.objectContaining({ title: 'Fjerne oppslaget?', message: 'Det forsvinner fra tavla, og svarene slettes.' }));
  await waitFor(() => expect(noticeboardStore.get(mine.id)).toBeFalsy());
  confirmSpy.mockRestore();
});

test('the ⋯ menu holds «Vis på kart», which opens the map of oppslag', async () => {
  const nav = jest.requireActual('@/lib/nav');
  const push = jest.spyOn(nav, 'safePush').mockImplementation(() => undefined);
  await renderWithProviders(<NoticeboardScreen />);
  await fireEvent.press(await screen.findByLabelText('Mer i nabolaget og filter'));
  await fireEvent.press(await screen.findByText('Vis på kart'));
  expect(push).toHaveBeenCalledWith('/kart?mode=notice');
  push.mockRestore();
});
