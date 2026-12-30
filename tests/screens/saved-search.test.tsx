import { screen, fireEvent } from '@testing-library/react-native';
import { SeeAllScreen } from '@/screens/SeeAllScreen';
import { specFromParams } from '@/domain/search';
import { SavedScreen } from '@/screens/SavedScreen';
import { savedSearchStore } from '@mocks/data/savedSearchStore';
import { renderWithProviders } from '../testUtils';

const settle = () => new Promise((r) => setTimeout(r, 500));

test('saving a search from Se alle stores it in one tap', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'plen' })} />);
  await settle();

  await fireEvent.press(screen.getByText('Lagre søk'));
  await settle();

  const saved = savedSearchStore.list();
  expect(saved).toHaveLength(1);
  expect(saved[0].name).toBe('plen');
  expect(saved[0].filter.query).toBe('plen');
});

test('Lagrede lists saved searches under the Søk tab; the «…» sheet deletes with Angre', async () => {
  const { toast } = require('@/lib/toast');
  let undo: (() => void) | undefined;
  const off = toast.subscribe((t: { action?: { onPress: () => void } }) => (undo = t.action?.onPress));
  savedSearchStore.add('Hage nær meg', { query: 'hage', categorySlug: 'hage' }, 'RELEVANCE');
  await renderWithProviders(<SavedScreen />);

  await fireEvent.press(await screen.findByRole('tab', { name: /^Søk/ }));
  await settle();

  expect(screen.getAllByText('hage').length).toBeGreaterThan(0);
  expect(screen.getByText('Hage · varsel av')).toBeTruthy();
  expect(screen.getByText('Vi sier fra når noe nytt passer søkene dine.')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Valg for søket hage'));
  expect(await screen.findByLabelText('Kjør søket')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Slett søket'));
  await settle();
  expect(savedSearchStore.list()).toHaveLength(0);
  expect(await screen.findByText('Ingen lagrede søk')).toBeTruthy();

  undo?.();
  await settle();
  off();
  expect(savedSearchStore.list()).toHaveLength(1);
});

test('the alert switch in the search sheet turns the bell on', async () => {
  savedSearchStore.add('snø', { query: 'snømåking' }, 'RELEVANCE');
  await renderWithProviders(<SavedScreen />);
  await fireEvent.press(await screen.findByRole('tab', { name: /^Søk/ }));
  await settle();
  await fireEvent.press(screen.getByLabelText('Valg for søket snømåking'));
  expect(await screen.findByLabelText('Varsel for nye treff, Varsel er av')).toBeTruthy();
  await fireEvent(screen.getByRole('switch', { name: 'Varsel for nye treff' }), 'valueChange', true);
  await settle();
  expect(savedSearchStore.list()[0].alert).toBe(true);
});

test('unsaving a listing on Lagrede removes it and Angre brings it back', async () => {
  const { savedStore } = require('@mocks/data/savedStore');
  const { toast } = require('@/lib/toast');
  let undo: (() => void) | undefined;
  const off = toast.subscribe((t: { action?: { onPress: () => void } }) => (undo = t.action?.onPress));
  savedStore.toggle('l-male-gjerdet');
  await renderWithProviders(<SavedScreen />);

  // the tab count uses the same saved ids as Meg's tile
  expect(await screen.findByRole('tab', { name: 'Oppføringer, 1' })).toBeTruthy();
  await fireEvent.press(await screen.findByLabelText('Fjern Male gjerdet fra Lagrede'));
  await settle();
  expect(savedStore.has('l-male-gjerdet')).toBe(false);
  expect(await screen.findByText('Ingenting lagret ennå')).toBeTruthy();

  undo?.();
  await settle();
  off();
  expect(savedStore.has('l-male-gjerdet')).toBe(true);
});

test('Hjelpere lists who I follow, and «Følger» stops following with Angre', async () => {
  const { followStore } = require('@mocks/data/followStore');
  followStore._reset();
  await renderWithProviders(<SavedScreen />);
  await fireEvent.press(await screen.findByRole('tab', { name: /^Hjelpere/ }));
  expect(await screen.findByText('Du får beskjed når de legger ut noe nytt.')).toBeTruthy();
  await fireEvent.press(await screen.findByLabelText(/^Slutt å følge Emma/));
  await settle();
  expect(followStore.isFollowing('u-emma')).toBe(false);
  expect(await screen.findByText('Ingen lagrede hjelpere')).toBeTruthy();
  // the intro line hides with the list; the empty state's button goes to Hjem
  expect(screen.queryByText('Du får beskjed når de legger ut noe nytt.')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Utforsk' }));
  followStore._reset();
});

test('Innlegg lists saved posts with type · author · place, opens them, and the bookmark removes with Angre', async () => {
  const { noticeboardStore } = require('@mocks/data/noticeboardStore');
  const { toast } = require('@/lib/toast');
  const { router } = require('expo-router');
  let undo: (() => void) | undefined;
  const off = toast.subscribe((t: { text?: string; action?: { onPress: () => void } }) => (undo = t.action?.onPress));
  noticeboardStore._reset();
  noticeboardStore.toggleSaved('n-seed-2');
  await renderWithProviders(<SavedScreen />);

  // second tab, with the same count Meg adds up
  await fireEvent.press(await screen.findByRole('tab', { name: 'Innlegg, 1' }));
  expect(await screen.findByText('Låner ut: slagbormaskin og stige')).toBeTruthy();
  expect(screen.getByText('Innlegg du har lagret fra Fellesskap og Oppslagstavla.')).toBeTruthy();
  expect(await screen.findByText(/^Utlån · .+ · Gjøvik$/)).toBeTruthy();
  // no payment note outside «Oppføringer»
  expect(screen.queryByText(/Pris og betaling avtales direkte/)).toBeNull();

  await fireEvent.press(screen.getByRole('link', { name: /^Låner ut: slagbormaskin og stige/ }));
  expect((router.push as jest.Mock).mock.calls.at(-1)[0]).toBe('/utlan?profil=u-martin');

  await fireEvent.press(screen.getByLabelText('Fjern Låner ut: slagbormaskin og stige fra Lagrede'));
  await settle();
  expect(noticeboardStore.savedIds()).toEqual([]);
  expect(await screen.findByText('Ingen lagrede innlegg')).toBeTruthy();
  expect(screen.getByText('Trykk ⋯ på et innlegg i Fellesskap og velg «Lagre innlegget».')).toBeTruthy();
  expect(screen.queryByText('Innlegg du har lagret fra Fellesskap og Oppslagstavla.')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Gå til Fellesskap' }));
  expect((router.push as jest.Mock).mock.calls.at(-1)[0]).toBe('/fellesskap');

  undo?.();
  await settle();
  off();
  expect(noticeboardStore.savedIds()).toEqual(['n-seed-2']);
  noticeboardStore._reset();
});

test('the payment note shows on «Oppføringer», also when it is empty, with «Utforsk» to Se alle', async () => {
  const { router } = require('expo-router');
  await renderWithProviders(<SavedScreen />);
  expect(await screen.findByText('Ingenting lagret ennå')).toBeTruthy();
  expect(screen.getByText(/Pris og betaling avtales direkte/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Utforsk' }));
  expect((router.push as jest.Mock).mock.calls.at(-1)[0]).toBe('/oppdrag-liste');
});
