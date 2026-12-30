import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { apiClient } from '@/api/client';
import { ForMegScreen } from '@/screens/ForMegScreen';
import { dismissedLeads } from '@/lib/dismissedLeads';
import { locationScope } from '@/lib/locationScope';
import { toast } from '@/lib/toast';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

// what a test hid is also written to storage – start every test from an empty phone
beforeEach(async () => {
  await AsyncStorage.clear();
  dismissedLeads._reset();
  locationScope._reset();
});
afterEach(() => jest.restoreAllMocks());

// The demo user (u-mb) can do Hage, Montering and Flytting. Lillehammer, Øyer and Gausdal count as one area
// (KOMMUNE_GROUPS), so the closest match – a Montering oppdrag in Follebu, Gausdal – ranks first.
const TOP = 'Montere garderobeskap';
const progress = () => screen.getByText(/^\d+ av \d+ forslag$/).props.children as string;

test('one header, the basis line, «Passer …», the progress and the short payment note', async () => {
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByText('Forslag til deg')).toBeTruthy();
  expect(screen.getByText('Basert på hage, montering og flytting/bæring · ')).toBeTruthy();
  expect(screen.getByText('Endre')).toBeTruthy();
  expect(screen.getByText('Passer montering')).toBeTruthy();
  expect(progress()).toMatch(/^1 av \d+ forslag$/);
  // the board shows eight suggestions at most
  expect(Number(progress().split(' ')[2])).toBeLessThanOrEqual(8);
  expect(screen.getByText('Se og gi tilbud')).toBeTruthy();
  expect(screen.getByText(/Pris og betaling avtales direkte mellom dere/)).toBeTruthy();
});

test('«Se og gi tilbud» opens the oppdrag', async () => {
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
  await fireEvent.press(screen.getByText('Se og gi tilbud'));
  expect(router.push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/oppdrag\//));
});

test('«Hopp over» moves on with «Hoppet over: …», and «Angre» in the toast brings it back', async () => {
  jest.useFakeTimers();
  let undo: (() => void) | undefined;
  let said = '';
  const off = toast.subscribe((x) => {
    said = x.text;
    undo = x.action?.onPress;
  });
  try {
    await renderWithProviders(<ForMegScreen />);
    await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
    await fireEvent.press(screen.getByText('Hopp over'));
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    await waitFor(() => expect(progress()).toMatch(/^2 av /));
    expect(said).toBe(`Hoppet over: ${TOP}`);
    await act(async () => undo?.());
    await waitFor(() => expect(progress()).toMatch(/^1 av /));
    expect(screen.getByText(TOP)).toBeTruthy();
  } finally {
    off();
    jest.useRealTimers();
  }
});

test('swiping right saves the oppdrag with a «Se lagrede» toast', async () => {
  const before: string[] = await apiClient.listSavedListingIds();
  let action: string | undefined;
  const off = toast.subscribe((x) => (action = x.action?.label));
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
  await act(async () => {
    fireGestureHandler(getByGestureTestId('formeg-card'), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: 60 },
      { state: State.ACTIVE, translationX: 160 },
      { state: State.END, translationX: 160 },
    ]);
  });
  await waitFor(() => expect(progress()).toMatch(/^2 av /), { timeout: 3000 });
  await waitFor(async () => expect((await apiClient.listSavedListingIds()).length).toBe(before.length + 1));
  expect(action).toBe('Se lagrede');
  off();
});

test('«Velg minst én» shows only after «Vis forslag» with nothing picked, and nothing is saved', async () => {
  const update = jest.spyOn(apiClient, 'updateProfile');
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
  await fireEvent.press(screen.getAllByLabelText('Endre forslagene')[0]);
  const sheet = within(screen.getByTestId('formeg-edit'));
  for (const label of ['Hage', 'Montering', 'Flytting/bæring']) await fireEvent.press(sheet.getByRole('button', { name: label }));
  expect(screen.queryByText('Velg minst én')).toBeNull();
  await fireEvent.press(screen.getByText('Vis forslag'));
  expect(screen.getByText('Velg minst én')).toBeTruthy();
  expect(update).not.toHaveBeenCalled();
});

test('new skills are saved on the profile, a wider reach is kept, and the toast says so', async () => {
  const update = jest.spyOn(apiClient, 'updateProfile');
  let said = '';
  const off = toast.subscribe((x) => (said = x.text));
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
  await fireEvent.press(screen.getByText('Endre'));
  const sheet = within(screen.getByTestId('formeg-edit'));
  await fireEvent.press(sheet.getByRole('button', { name: 'Montering' }));
  await fireEvent.press(sheet.getByRole('radio', { name: /^Hele Innlandet/ }));
  await fireEvent.press(screen.getByText('Vis forslag'));
  await waitFor(() => expect(update).toHaveBeenCalledWith({ categorySlugs: expect.not.arrayContaining(['montering']) }));
  expect(locationScope.getReach()).toBe(2);
  expect(said).toBe('Forslagene er oppdatert');
  off();
});

test('after the last card: «Du har sett alle», «Se igjen» starts over and «Alle oppdrag» opens the list', async () => {
  jest.useFakeTimers();
  try {
    await renderWithProviders(<ForMegScreen />);
    await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
    const n = Number(progress().split(' ')[2]);
    for (let i = 0; i < n; i++) {
      await fireEvent.press(screen.getByText('Hopp over'));
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
    }
    await waitFor(() => expect(screen.getByText('Du har sett alle')).toBeTruthy());
    expect(screen.getByText('Vi sier fra når det kommer nye som passer deg.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Alle oppdrag'));
    expect(router.push).toHaveBeenLastCalledWith('/oppdrag-liste');
    await fireEvent.press(screen.getByText('Se igjen'));
    await waitFor(() => expect(progress()).toMatch(/^1 av /));
  } finally {
    jest.useRealTimers();
  }
});
