import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient } from '@/api/client';
import { ForMegScreen } from '@/screens/ForMegScreen';
import { dismissedLeads } from '@/lib/dismissedLeads';
import { locationScope } from '@/lib/locationScope';
import { toast } from '@/lib/toast';
import { renderWithProviders } from '../testUtils';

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
const PAYMENT = 'Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.';
const counter = () => screen.getByText(/^\d+ av \d+$/).props.children as string;

test('shows matched oppdrag first, one card at a time, with «Passer …», a counter and the payment note', async () => {
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
  expect(screen.getByText('Forslag til deg')).toBeTruthy();
  expect(screen.getByText('Basert på hage, montering og flytting/bæring')).toBeTruthy();
  expect(screen.getByText('Passer montering')).toBeTruthy();
  expect(counter()).toMatch(/^1 av \d+$/);
  expect(screen.getByText('Se og gi tilbud')).toBeTruthy();
  // the 2027 design puts the payment note back under the stack (it was off on request 2026-11-14)
  expect(screen.getByText(PAYMENT)).toBeTruthy();
});

test('«Hopp over» moves to the next card and «Angre» brings it back', async () => {
  jest.useFakeTimers();
  try {
    await renderWithProviders(<ForMegScreen />);
    await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
    expect(screen.queryByText('Angre')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Hopp over'));
    jest.advanceTimersByTime(500);
    await waitFor(() => expect(counter()).toMatch(/^2 av /));
    await fireEvent.press(screen.getByText('Angre'));
    await waitFor(() => expect(counter()).toMatch(/^1 av /));
    expect(screen.getByText(TOP)).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

test('«Lagre» saves the oppdrag with a «Se lagrede» toast, and «Angre» takes it out of Lagrede again', async () => {
  const before: string[] = await apiClient.listSavedListingIds();
  let action: string | undefined;
  const off = toast.subscribe((t) => (action = t.action?.label));
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());

  await fireEvent.press(screen.getByLabelText('Lagre'));
  await waitFor(() => expect(counter()).toMatch(/^2 av /), { timeout: 3000 });
  await waitFor(async () => expect((await apiClient.listSavedListingIds()).length).toBe(before.length + 1));
  expect(action).toBe('Se lagrede');

  await fireEvent.press(screen.getByText('Angre'));
  await waitFor(() => expect(counter()).toMatch(/^1 av /), { timeout: 3000 });
  await waitFor(async () => expect((await apiClient.listSavedListingIds()).length).toBe(before.length));
  off();
});

test('«Liste» in «Endre forslagene» shows a list where the X hides an oppdrag', async () => {
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Endre forslagene'));
  const sheet = within(screen.getByTestId('formeg-edit'));
  await fireEvent.press(sheet.getByText('Liste'));
  await fireEvent.press(screen.getByText(/^Vis \d+ forslag$/));
  await waitFor(() => expect(screen.getByLabelText(`Hopp over: ${TOP}`)).toBeTruthy());
  await fireEvent.press(screen.getByLabelText(`Hopp over: ${TOP}`));
  await waitFor(() => expect(screen.queryByText(TOP)).toBeNull());
});

test('with no skill picked the sheet says «Velg minst én» and nothing is saved', async () => {
  const update = jest.spyOn(apiClient, 'updateProfile');
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Endre forslagene'));
  const sheet = within(screen.getByTestId('formeg-edit'));
  for (const label of ['Hage', 'Montering', 'Flytting/bæring']) await fireEvent.press(sheet.getByRole('button', { name: label }));
  // the error under the chips and the disabled button both say it
  expect(screen.getAllByText('Velg minst én').length).toBe(2);
  await fireEvent.press(screen.getAllByText('Velg minst én')[1]);
  expect(update).not.toHaveBeenCalled();
});

test('new skills are saved on the profile and a wider reach is kept for the whole app', async () => {
  const update = jest.spyOn(apiClient, 'updateProfile');
  await renderWithProviders(<ForMegScreen />);
  await waitFor(() => expect(screen.getByText(TOP)).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Endre forslagene'));
  const sheet = within(screen.getByTestId('formeg-edit'));
  await fireEvent.press(sheet.getByRole('button', { name: 'Montering' }));
  await fireEvent.press(sheet.getByRole('radio', { name: /^Hele Innlandet/ }));
  await waitFor(() => expect(screen.getByText(/^Vis \d+ forslag$/)).toBeTruthy());
  await fireEvent.press(screen.getByText(/^Vis \d+ forslag$/));
  await waitFor(() => expect(update).toHaveBeenCalledWith({ categorySlugs: expect.not.arrayContaining(['montering']) }));
  expect(locationScope.getReach()).toBe(2);
});
