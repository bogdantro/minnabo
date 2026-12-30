import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { SikkerhetScreen } from '@/screens/SikkerhetScreen';
import { safetyStore } from '@mocks/data/safetyStore';
import { trustedContacts } from '@/lib/trustedContacts';
import { safeTrip } from '@/lib/safeTrip';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

beforeEach(async () => {
  await AsyncStorage.clear();
  safetyStore._reset();
  trustedContacts._reset();
  safeTrip._reset();
});

test('Trygghetssenter has one header and the six tool tiles, with counts from the same lists', async () => {
  safetyStore.toggleBlock('u-emma');
  trustedContacts.add('Ola Haugen', '90012345');
  await renderWithProviders(<SikkerhetScreen />);
  expect(levelOneHeaders()).toHaveLength(1);
  expect(levelOneHeaders().map((h) => h.props.children)).toEqual(['Trygghetssenter']);
  // the sections under it are level 2 (change log › Section headings)
  expect(screen.getByRole('header', { name: 'Verktøy' }).props['aria-level']).toBe(2);
  expect(screen.getByText('Verktøy for å møte naboer trygt.')).toBeTruthy();
  expect(await screen.findByLabelText('Blokkerte, 1')).toBeTruthy();
  expect(screen.getByLabelText('Trygge kontakter, 1')).toBeTruthy();
  for (const label of ['Rapporter noe', 'Personvern', 'Verifisering', 'Lås med Face ID']) expect(screen.getByText(label)).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Blokkerte, 1'));
  expect(router.push).toHaveBeenCalledWith('/blokkerte');
});

test('Trygg tur needs a trusted contact, then starts, extends and stops', async () => {
  await renderWithProviders(<SikkerhetScreen />);
  expect(screen.getByText('Legg til trygge kontakter')).toBeTruthy();
  expect(screen.queryByText('Start trygg tur')).toBeNull();

  trustedContacts.add('Ola Haugen', '90012345');
  trustedContacts.add('Nora Sand', '90054321');
  expect(await screen.findByText('Ola og Nora får SMS')).toBeTruthy();
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  await fireEvent.press(screen.getByText('Start trygg tur'));
  await waitFor(() => expect(safeTrip.get()).not.toBeNull());
  expect(await screen.findByText(/Ola og Nora vet hvor du er til kl\. \d\d:00/)).toBeTruthy();

  const due = safeTrip.get()!.dueAt;
  await fireEvent.press(screen.getByText('+1 time'));
  expect(Date.parse(safeTrip.get()!.dueAt) - Date.parse(due)).toBe(3600_000);

  await fireEvent.press(screen.getByText('Jeg er trygg'));
  await waitFor(() => expect(safeTrip.get()).toBeNull());
});

test('tips start closed and open one at a time', async () => {
  await renderWithProviders(<SikkerhetScreen />);
  expect(screen.queryByText(/Avtal første jobb på dagtid/)).toBeNull();
  await fireEvent.press(screen.getByText('Møt i dagslys'));
  expect(screen.getByText(/Avtal første jobb på dagtid/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Ikke betal på forhånd'));
  expect(screen.getByText(/vanlig tegn på svindel/)).toBeTruthy();
  expect(screen.queryByText(/Avtal første jobb på dagtid/)).toBeNull();
});

test('«Akutt fare? Ring 112» opens the emergency numbers and calls the one picked', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await renderWithProviders(<SikkerhetScreen />);
  await fireEvent.press(screen.getByText('Akutt fare? Ring 112'));
  expect(await screen.findByText('Nødnumre')).toBeTruthy();
  await fireEvent.press(screen.getByText('113 · Ambulanse'));
  expect(open).toHaveBeenCalledWith('tel:113');
  open.mockRestore();
});

test('«Om Trygg tur» explains the trip in an information sheet', async () => {
  await renderWithProviders(<SikkerhetScreen />);
  await fireEvent.press(screen.getByLabelText('Om Trygg tur'));
  expect(await screen.findByText(/Trykker du ikke «Jeg er trygg» innen tiden/)).toBeTruthy();
});
