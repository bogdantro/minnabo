import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SearchScreen } from '@/screens/SearchScreen';
import { apiClient } from '@/api/client';
import { specFromParams } from '@/domain/search';
import { savedSearchStore } from '@mocks/data/savedSearchStore';
import { renderWithProviders } from '../testUtils';

const settle = (ms = 500) => new Promise((r) => setTimeout(r, ms));
const lastPush = () => (router.push as jest.Mock).mock.calls.at(-1)?.[0] as string;
const params = () => new URLSearchParams(lastPush().split('?')[1] ?? '');

beforeEach(() => (router.push as jest.Mock).mockClear());

test('a word with no hits says so, offers other words and «Legg ut oppdrag»', async () => {
  await renderWithProviders(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Søk'), 'xyzzy');
  expect(await screen.findByText('Ingen treff på «xyzzy»', {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.getByText('Prøv et annet ord.')).toBeTruthy();
  expect(screen.getByText('Datahjelp')).toBeTruthy();
  await fireEvent.press(screen.getByText('Legg ut oppdrag'));
  expect(lastPush()).toBe('/legg-ut?tittel=xyzzy');
  // nothing to show, so the main button can't open Se alle
  expect(screen.getAllByText('Ingen treff').length).toBeGreaterThan(0);
});

test('typing suggests the words with a count, and «Vis N oppdrag» opens Se alle with the search', async () => {
  await renderWithProviders(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Søk'), 'plen');
  expect(await screen.findByText('«plen»', {}, { timeout: 4000 })).toBeTruthy();
  const go = await screen.findByText(/^Vis \d+ oppdrag$/);
  await fireEvent.press(go);
  expect(lastPush().startsWith('/oppdrag-liste?')).toBe(true);
  expect(params().get('q')).toBe('plen');
  expect(params().get('type')).toBeNull();
});

test('«Tilbyr hjelp» looks for naboer instead, and Se alle opens with them', async () => {
  await renderWithProviders(<SearchScreen />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Tilbyr hjelp' }));
  expect(screen.getByText('Søk etter hjelp')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Søk'), 'plen');
  const go = await screen.findByText(/^Vis (1 nabo|\d+ naboer)$/, {}, { timeout: 4000 });
  await fireEvent.press(go);
  expect(params().get('type')).toBe('tilbud');
});

test('a category tile is chosen in one tap and «Fjern valg» clears it', async () => {
  await renderWithProviders(<SearchScreen />);
  await settle();
  await fireEvent.press(screen.getByRole('button', { name: 'Hage' }));
  expect(screen.getByText('Fjern valg')).toBeTruthy();
  await fireEvent.press(await screen.findByText(/^Vis \d+ oppdrag$/));
  expect(params().get('cats')).toBe('hage');
  await fireEvent.press(screen.getByText('Fjern valg'));
  expect(screen.queryByText('Fjern valg')).toBeNull();
});

test('«Når» picks a day and «Etter jobb», and the row says what was chosen', async () => {
  await renderWithProviders(<SearchScreen />);
  await fireEvent.press(screen.getByLabelText('Når: Når som helst'));
  await fireEvent.press(await screen.findByText('Helg'));
  await fireEvent.press(screen.getByLabelText('Etter jobb'));
  expect(screen.getByLabelText('Når: Helg, etter jobb')).toBeTruthy();
});

test('«Hvor» summarises the place and reach the search starts from', async () => {
  await renderWithProviders(<SearchScreen start={specFromParams({ kommune: 'Øyer', reach: '0' })} />);
  expect(screen.getByLabelText('Hvor: Bare Øyer')).toBeTruthy();
});

test('recent and popular searches show when the field is empty, and «Nullstill» starts over', async () => {
  await renderWithProviders(<SearchScreen />);
  expect(await screen.findByText('Populært')).toBeTruthy();
  // 0110: what people in the kommune search for most, from the database
  await fireEvent.press(await screen.findByText('Flytting'));
  expect(screen.getByLabelText('Søk').props.value).toBe('flytting');
  await fireEvent.press(screen.getByText('Nullstill'));
  expect(screen.getByLabelText('Søk').props.value).toBe('');
});

test('popular searches count a finished search, never the letters on the way (0110)', async () => {
  const log = jest.spyOn(apiClient, 'logSearchTerm');
  try {
    await renderWithProviders(<SearchScreen />);
    const field = screen.getByLabelText('Søk');
    await fireEvent.changeText(field, 'fl');
    await settle(600);
    expect(log).not.toHaveBeenCalled();
    await fireEvent.changeText(field, 'flytting');
    await fireEvent(field, 'submitEditing', { nativeEvent: { text: 'flytting' } });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][1]).toBe('flytting');
  } finally {
    log.mockRestore();
  }
});

test('«Lagre dette søket» saves it with the bell on, and a saved search can be picked again', async () => {
  await renderWithProviders(<SearchScreen start={specFromParams({ q: 'plen' })} />);
  await settle();
  await fireEvent.press(screen.getByLabelText('Lagrede søk'));
  await fireEvent.press(await screen.findByLabelText('Lagre dette søket'));
  await settle();
  const saved = savedSearchStore.list();
  expect(saved.at(-1)!.filter.query).toBe('plen');
  expect(saved.at(-1)!.alert).toBe(true);
  expect(await screen.findByLabelText('Lagrede søk, dette søket er lagret')).toBeTruthy();
});

test('a youth account searches oppdrag only and is never offered to post one (rule 5)', async () => {
  jest
    .spyOn(apiClient, 'getMyAccount')
    .mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' });
  await renderWithProviders(<SearchScreen start={specFromParams({ type: 'tilbud' })} />);
  await settle();
  expect(screen.queryByRole('tab', { name: 'Tilbyr hjelp' })).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Søk'), 'xyzzy');
  expect(await screen.findByText('Ingen treff på «xyzzy»', {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.queryByText('Legg ut oppdrag')).toBeNull();
});
