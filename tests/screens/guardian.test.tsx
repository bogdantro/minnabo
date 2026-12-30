import { screen, waitFor, fireEvent, within } from '@testing-library/react-native';
import { GuardianScreen, tripLines } from '@/screens/GuardianScreen';
import { extras } from '@mocks/mockClient';
import { apiClient } from '@/api/client';
import { formatTime } from '@/lib/datetime';
import nb from '@/i18n/nb';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

const NOW = Date.parse('2026-12-26T10:30:00Z');
const at = (iso: string) => formatTime(iso);

/** Emil, followed by this foresatt, on a «Trygg tur» with one avtale coming up. */
function emil(trip = { startedAt: new Date(Date.now() - 10 * 60000).toISOString(), dueAt: new Date(Date.now() + 60 * 60000).toISOString() }) {
  extras.guardianYouths = [
    {
      id: 'u-emil',
      linkId: 'link-emil',
      name: 'Emil Bakken',
      age: 16,
      trip,
      agreements: [{ title: 'Strø trappa hos Grete', with: 'Grete Nilsen', place: 'Fåberg', scheduledAt: new Date(Date.now() + 24 * 3600000).toISOString() }],
    },
  ];
}

afterEach(() => jest.restoreAllMocks());

test('«Trygg tur» reads as two lines: until when, and when the youth checked in', () => {
  const trip = { startedAt: '2026-12-26T10:22:00Z', dueAt: '2026-12-26T11:00:00Z' };
  expect(tripLines(trip, NOW)).toEqual({ state: 'active', title: `På «Trygg tur» til kl. ${at(trip.dueAt)}`, sub: `Sjekket inn kl. ${at(trip.startedAt)}` });
  expect(tripLines(undefined, NOW)).toEqual({ state: 'none', title: 'Ingen «Trygg tur» nå' });
  expect(tripLines({ ...trip, dueAt: '2026-12-26T10:00:00Z' }, NOW).title).toBe('Har ikke sjekket ut');
  expect(tripLines({ ...trip, checkedInAt: '2026-12-26T10:50:00Z' }, NOW).title).toBe('Kom trygt fram');
});

test('Ungdom jeg følger: one header, the card with the trip box and the avtale with area and nabo', async () => {
  emil();
  await renderWithProviders(<GuardianScreen />);
  expect(await screen.findByText('Emil Bakken')).toBeTruthy();
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByText('16 år · Ungdomskonto')).toBeTruthy();
  expect(within(screen.getByTestId('guardian-trip-u-emil')).getByText(/^På «Trygg tur» til kl\./)).toBeTruthy();
  expect(within(screen.getByTestId('guardian-trip-u-emil')).getByText(/^Sjekket inn kl\./)).toBeTruthy();
  expect(screen.getByText('Strø trappa hos Grete')).toBeTruthy();
  expect(screen.getByText(/Fåberg · Grete Nilsen$/)).toBeTruthy();
  expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
});

test('«Slutte å følge» goes through the ⋯ menu and a confirm sheet before anything is removed', async () => {
  emil();
  const unlink = jest.spyOn(apiClient, 'unlinkGuardian');
  await renderWithProviders(<GuardianScreen />);
  await fireEvent.press(await screen.findByLabelText('Valg for Emil Bakken'));
  await fireEvent.press(await screen.findByText('Slutte å følge Emil'));
  expect(await screen.findByText('Slutte å følge Emil?')).toBeTruthy();
  expect(screen.getByText(nb.xUng.guardian.unfollowBody)).toBeTruthy();
  expect(unlink).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Slutt å følge'));
  await waitFor(() => expect(unlink).toHaveBeenCalledWith('link-emil'));
  expect(await screen.findByText('Du følger ingen ennå')).toBeTruthy();
});

test('the code field is all caps with no autocorrect or spellcheck, and a wrong code says so', async () => {
  await renderWithProviders(<GuardianScreen />);
  expect(await screen.findByText('Du følger ingen ennå')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('guardian-add'));
  const field = await screen.findByTestId('guardian-code');
  expect(field.props.autoCapitalize).toBe('characters');
  expect(field.props.autoCorrect).toBe(false);
  expect(field.props.spellCheck).toBe(false);
  await fireEvent.changeText(field, 'xyz 999');
  expect(screen.getByTestId('guardian-code').props.value).toBe('XYZ 999');
  await fireEvent.press(screen.getByTestId('guardian-link'));
  expect(await screen.findByText('Koden stemmer ikke. Prøv igjen.')).toBeTruthy();
});

test('a right code links the youth and says whose avtaler you now hear about', async () => {
  await renderWithProviders(<GuardianScreen />);
  await screen.findByText('Du følger ingen ennå');
  await fireEvent.press(screen.getByTestId('guardian-add'));
  await fireEvent.changeText(await screen.findByTestId('guardian-code'), 'abc 234');
  await fireEvent.press(screen.getByTestId('guardian-link'));
  expect(await screen.findByText('Ola N.')).toBeTruthy();
});

test('the genitive in «Du får nå beskjed om …» follows Norwegian rules', () => {
  expect(nb.xUng.guardian.linked('Sara')).toBe('Du får nå beskjed om Saras avtaler');
  expect(nb.xUng.guardian.linked('Jonas')).toBe("Du får nå beskjed om Jonas' avtaler");
  expect(nb.xUng.guardian.linked('')).toBe('Du får nå beskjed om ungdommens avtaler');
});
