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

  await fireEvent.press(await screen.findByRole('tab', { name: 'Søk' }));
  await settle();

  expect(screen.getByText('«hage»')).toBeTruthy();
  expect(screen.getByText('Hage')).toBeTruthy();
  expect(screen.getByText('Få varsel når det dukker opp nye treff.')).toBeTruthy();
  expect(screen.getByText(/nye? treff · varsel av$|Ingen nye treff · varsel av/)).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Valg for søket hage'));
  expect(await screen.findByText(/Hage · Lagret/)).toBeTruthy();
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
  await fireEvent.press(await screen.findByRole('tab', { name: 'Søk' }));
  await settle();
  await fireEvent.press(screen.getByLabelText('Valg for søket snømåking'));
  await fireEvent(await screen.findByLabelText('Varsel om nye treff'), 'valueChange', true);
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

  expect(await screen.findByText('1 lagret')).toBeTruthy();
  await fireEvent.press(await screen.findByLabelText('Fjern Male gjerdet fra lagrede'));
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
  await fireEvent.press(await screen.findByRole('tab', { name: 'Hjelpere' }));
  expect(await screen.findByText('Du får beskjed når de legger ut noe nytt.')).toBeTruthy();
  await fireEvent.press(await screen.findByLabelText(/^Slutt å følge Emma/));
  await settle();
  expect(followStore.isFollowing('u-emma')).toBe(false);
  expect(await screen.findByText('Du følger ingen ennå')).toBeTruthy();
  followStore._reset();
});
