import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { NeighbourhoodScreen } from '@/screens/NeighbourhoodScreen';
import { NoticeboardScreen } from '@/screens/NoticeboardScreen';
import { FellesskapScreen } from '@/screens/FellesskapScreen';
import { neighbourhoodStore } from '@mocks/data/neighbourhoodStore';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { profileRepository } from '@mocks/data/profileRepository';
import { toast } from '@/lib/toast';
import nb from '@/i18n/nb';
import { NOTICE_KINDS } from '@/components/community/noticeKinds';
import { renderWithProviders } from '../testUtils';

// the screens read the module with require(), so spy on that object
// eslint-disable-next-line @typescript-eslint/no-require-imports
const expoRouter = require('expo-router');
const { router } = expoRouter;
const me = () => profileRepository.currentUserId;
const mine = () => neighbourhoodStore.list(undefined, me()).map((n) => n.place);
const idOf = (place: string) => neighbourhoodStore.info('Lillehammer', place, me()).id!;

beforeEach(() => neighbourhoodStore._reset());
afterEach(() => jest.restoreAllMocks());

// --- the list: you pick your nabolag on Fellesskap → Nabolag, not at sign-up ---------------
test('Nabolag lists the nabolag in my kommune, and I start in none', async () => {
  await renderWithProviders(<NeighbourhoodScreen />);
  expect(await screen.findByText('Velg nabolag')).toBeTruthy();
  expect(await screen.findByText('Vingnes')).toBeTruthy();
  expect(screen.getByText('Nordre Ål')).toBeTruthy();
  expect(screen.getByText('0 av 3 valgt')).toBeTruthy();
  expect(mine()).toEqual([]);
});

test('Bli med joins, Forlat leaves, and a fourth nabolag is refused', async () => {
  const err = jest.spyOn(toast, 'error');
  await renderWithProviders(<NeighbourhoodScreen />);
  for (const place of ['Vingnes', 'Sentrum', 'Nordre Ål']) {
    await fireEvent.press(await screen.findByLabelText(`Bli med i ${place}`));
    await waitFor(() => expect(mine()).toContain(place));
  }
  expect(await screen.findByText('3 av 3 valgt')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Bli med i Søre Ål'));
  expect(err).toHaveBeenCalledWith('Du er med i 3 nabolag. Forlat ett for å bli med i et nytt.');
  expect(mine()).not.toContain('Søre Ål');

  await fireEvent.press(await screen.findByLabelText('Forlat Sentrum'));
  await waitFor(() => expect(mine()).not.toContain('Sentrum'));
  expect(await screen.findByText('2 av 3 valgt')).toBeTruthy();
});

test('the server also stops a fourth nabolag', () => {
  for (const place of ['Vingnes', 'Sentrum', 'Nordre Ål']) neighbourhoodStore.joinById(idOf(place), me());
  expect(() => neighbourhoodStore.joinById(idOf('Søre Ål'), me())).toThrow(/høyst 3 nabolag/);
});

// --- one nabolag ---------------------------------------------------------------------------
test('the page of one nabolag shows its members and lets me join and leave', async () => {
  jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ place: 'Vingnes' });
  const before = neighbourhoodStore.info('Lillehammer', 'Vingnes', me()).memberCount;
  await renderWithProviders(<NeighbourhoodScreen />);
  expect(await screen.findByText('Vingnes nabolag')).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText(nb.neighbourhood.rowMembers(before))).toBeTruthy());

  await fireEvent.press(screen.getByText('Bli med'));
  await waitFor(() => expect(mine()).toEqual(['Vingnes']));
  expect(await screen.findByLabelText(nb.neighbourhood.rowMembers(before + 1))).toBeTruthy();
  // a member leaves from «Medlem» › «Forlat Vingnes» at once; the toast's «Angre» joins again
  const ok = jest.spyOn(toast, 'success');
  await fireEvent.press(screen.getByLabelText('Medlem. Valg for medlemskap'));
  expect(await screen.findByText('Medlemskap')).toBeTruthy();
  await fireEvent.press(await screen.findByText('Forlat Vingnes'));
  await waitFor(() => expect(mine()).toEqual([]));
  const call = ok.mock.calls.find((c) => c[0] === 'Du har forlatt Vingnes');
  expect(call).toBeTruthy();
  const opts = call![1] as { action: { label: string; onPress: () => void } };
  expect(opts.action.label).toBe('Angre');
  opts.action.onPress();
  await waitFor(() => expect(mine()).toEqual(['Vingnes']));
});

test('«Bytt nabolag» lists the kommune\'s nabolag with the same member count as the page', async () => {
  jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ place: 'Vingnes' });
  const count = neighbourhoodStore.info('Lillehammer', 'Vingnes', me()).memberCount;
  await renderWithProviders(<NeighbourhoodScreen />);
  const label = nb.neighbourhood.rowMembers(count);
  await waitFor(() => expect(screen.getByLabelText(label)).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Bytt nabolag'));
  expect(await screen.findByText('Du kan være med i opptil 3 nabolag.')).toBeTruthy();
  expect(screen.getByRole('radio', { name: `Vingnes, ${label}` }).props.accessibilityState).toEqual({ checked: true });
  const replace = jest.spyOn(router, 'replace');
  await fireEvent.press(screen.getByTestId('nabolag-pick-Sentrum'));
  expect(replace).toHaveBeenCalledWith('/nabolag?place=Sentrum&kommune=Lillehammer');
});

test('the oppslag of a nabolag are for members only, and Om says who it is for', async () => {
  jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ place: 'Vingnes' });
  await renderWithProviders(<NeighbourhoodScreen />);
  expect(await screen.findByText('Bare for medlemmer')).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: 'Om' }));
  expect(screen.getByText(/^For alle som bor i og rundt Vingnes\./)).toBeTruthy();
  // husregler and verter are on «Om nabolaget», for members
  expect(screen.queryByText('Husregler, verter og nye naboer')).toBeNull();
});

test('an area that is not a nabolag says so instead of making one', async () => {
  jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ place: 'Min egen gate' });
  await renderWithProviders(<NeighbourhoodScreen />);
  expect(await screen.findByText('Fant ikke nabolaget.')).toBeTruthy();
  expect(neighbourhoodStore.info('Lillehammer', 'Min egen gate', me()).id).toBeNull();
});

// --- Fellesskap ----------------------------------------------------------------------------
test('Fellesskap offers «Bli med i nabolaget ditt» until I have one', async () => {
  await renderWithProviders(<FellesskapScreen />);
  await fireEvent.press(await screen.findByTestId('felles-area'));
  await fireEvent.press(await screen.findByText('Bli med i nabolaget ditt'));
  expect(router.push).toHaveBeenCalledWith('/nabolag');
});

test('a nabolag name in the list stays on one line and shrinks (two lines split it, «Jørstadmoe / n», 2026-11-19)', async () => {
  await renderWithProviders(<NeighbourhoodScreen />);
  const name = await screen.findByText('Nordre Ål');
  expect(name.props.numberOfLines).toBe(1);
  expect(name.props.adjustsFontSizeToFit).toBe(true);
});

test('Fellesskap names the nabolag I am in, and «Endre nabolag» opens the list', async () => {
  neighbourhoodStore.joinById(idOf('Vingnes'), me());
  neighbourhoodStore.joinById(idOf('Sentrum'), me());
  await renderWithProviders(<FellesskapScreen />);
  await fireEvent.press(await screen.findByTestId('felles-area'));
  expect(await screen.findByText('Sentrum nabolag')).toBeTruthy();
  expect(screen.getByText('Vingnes nabolag')).toBeTruthy();
  await fireEvent.press(screen.getByText('Endre nabolag'));
  expect(router.push).toHaveBeenCalledWith('/nabolag');
});

// --- oppslag for one nabolag ---------------------------------------------------------------
test('a new oppslag goes to the whole kommune unless I pick one of my nabolag', async () => {
  neighbourhoodStore.joinById(idOf('Vingnes'), me());
  const create = jest.spyOn(noticeboardStore, 'create');
  await renderWithProviders(<NoticeboardScreen />);
  await fireEvent.press((await screen.findAllByLabelText('Nytt oppslag'))[0]);
  // who sees it is the pill under my name, like «Lag innlegg»; a tap shows the choices
  await fireEvent.press(await screen.findByLabelText('Hvem kan se oppslaget? Hele Lillehammer'));
  expect(screen.getByLabelText('Hele Lillehammer')).toBeTruthy();
  // nabolag I am not in are not offered
  expect(screen.queryByLabelText('Bare Sentrum')).toBeNull();

  await fireEvent.press(screen.getByLabelText('Bare Vingnes'));
  expect(await screen.findByText('Vises bare for medlemmer av Vingnes nabolag')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: nb.noticeboard.kinds[NOTICE_KINDS[0]] }));
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Gatefest på lørdag');
  await fireEvent.changeText(screen.getByLabelText('Tekst'), 'Velkommen til gatefest, ta med stol.');
  await fireEvent.press(screen.getByText('Publiser oppslag'));

  await waitFor(() => expect(create).toHaveBeenCalled());
  expect(create.mock.calls[0][0]).toMatchObject({ neighbourhoodId: idOf('Vingnes'), place: 'Vingnes', municipality: 'Lillehammer' });
  expect(await screen.findByText(/Bare Vingnes/)).toBeTruthy();
});

test('the Nabolag list starts with my nabolag, each one tap away', async () => {
  neighbourhoodStore.joinById(idOf('Vingnes'), me());
  await renderWithProviders(<NeighbourhoodScreen />);
  expect(await screen.findByText('Mine nabolag')).toBeTruthy();
  expect(screen.getByText('Alle i Lillehammer')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/^Vingnes nabolag\./));
  expect(router.push).toHaveBeenCalledWith('/nabolag?place=Vingnes&kommune=Lillehammer');
});

// --- moving to another kommune (bug 2026-10-16) ---------------------------------------------
// A nabolag page looked the name up in the person's *current* kommune: after moving from
// Lillehammer to Øyer, the Vingnes card said «Fant ikke nabolaget» and could not be left.
describe('after moving to another kommune', () => {
  // move the way the app does it (Rediger profil → kommune)
  let before: string;
  beforeEach(() => {
    neighbourhoodStore.joinById(idOf('Vingnes'), me());
    before = profileRepository.getProfile(me())!.location.municipality;
    profileRepository.updateProfile({ municipality: 'Øyer' });
  });
  afterEach(() => {
    profileRepository.updateProfile({ municipality: before });
  });

  test('«Mine nabolag» still opens Vingnes, with its own kommune in the link', async () => {
    await renderWithProviders(<NeighbourhoodScreen />);
    await fireEvent.press(await screen.findByLabelText(/^Vingnes nabolag\./));
    expect(router.push).toHaveBeenCalledWith('/nabolag?place=Vingnes&kommune=Lillehammer');
  });

  test('the Vingnes page opens and can be left', async () => {
    jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ place: 'Vingnes', kommune: 'Lillehammer' });
    await renderWithProviders(<NeighbourhoodScreen />);
    expect(await screen.findByText('Vingnes nabolag')).toBeTruthy();
    expect(screen.queryByText('Fant ikke nabolaget.')).toBeNull();
    await fireEvent.press(await screen.findByLabelText('Medlem. Valg for medlemskap'));
    await fireEvent.press(await screen.findByText('Forlat Vingnes'));
    await waitFor(() => expect(mine()).toEqual([]));
  });
});
