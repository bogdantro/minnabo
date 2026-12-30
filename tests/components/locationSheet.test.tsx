import { screen, fireEvent, waitFor, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OppdragScreen } from '@/screens/OppdragScreen';
import { locationScope } from '@/lib/locationScope';
import { profileRepository } from '@mocks/data/profileRepository';
import { renderWithProviders } from '../testUtils';

// Hjem 2027: the area lives in «Filtre» › Område; its kommune row opens this sheet
const openSheet = async () => {
  await fireEvent.press(await screen.findByLabelText(/^Lillehammer, Bare min kommune/));
  await fireEvent.press(await screen.findByTestId('filter-kommune'));
  await waitFor(() => expect(screen.getByText('Hvor vil du se oppdrag?')).toBeTruthy());
};

beforeEach(async () => {
  await AsyncStorage.clear();
  locationScope._reset();
});
afterEach(() => locationScope._reset());

describe('LocationSheet (Oppdrag › Endre)', () => {
  it('lists the profile kommune and its neighbours', async () => {
    await renderWithProviders(<OppdragScreen />);
    await openSheet();
    expect(screen.getByRole('radio', { name: 'Lillehammer' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Øyer' })).toBeTruthy();
  });

  it('a kommune name shrinks to fit its tile instead of «Lillehamm…» (large text, 2026-11-18)', async () => {
    await renderWithProviders(<OppdragScreen />);
    await openSheet();
    const tile = screen.getByRole('radio', { name: 'Lillehammer' });
    const label = within(tile).getByText('Lillehammer');
    expect(label.props.adjustsFontSizeToFit).toBe(true);
  });

  it('"Bruk posisjonen min" detects the kommune', async () => {
    await renderWithProviders(<OppdragScreen />);
    await openSheet();
    await fireEvent.press(screen.getByText('Bruk posisjonen min'));
    expect(await screen.findByText('Fant deg: Lillehammer kommune')).toBeTruthy();
  });

  it('in Moelv the position names the town, and «Vis oppdrag» saves it as my area', async () => {
    const Location = require('expo-location');
    Location.reverseGeocodeAsync.mockResolvedValueOnce([{ subregion: 'Ringsaker', city: 'Moelv', region: 'Innlandet' }]);
    await renderWithProviders(<OppdragScreen />);
    await openSheet();
    await fireEvent.press(screen.getByText('Bruk posisjonen min'));
    expect(await screen.findByText('Fant deg: Moelv · Ringsaker')).toBeTruthy();
    await fireEvent.press(screen.getByText('Vis oppdrag'));
    await waitFor(() => {
      const me = profileRepository.getProfile(profileRepository.currentUserId);
      expect(me?.location.municipality).toBe('Ringsaker');
      expect(me?.location.place).toBe('Moelv');
    });
    // the search pill's filter button names the new kommune
    expect(await screen.findByLabelText(/^Ringsaker, /)).toBeTruthy();
  });

  it('a wider reach applies on "Vis oppdrag"', async () => {
    await renderWithProviders(<OppdragScreen />);
    await openSheet();
    await fireEvent.press(screen.getByRole('radio', { name: 'Nabokommuner' }));
    expect(screen.getByText('Lillehammer og kommunene rundt')).toBeTruthy();
    await fireEvent.press(screen.getByText('Vis oppdrag'));
    await waitFor(() => expect(locationScope.getReach()).toBe(1));
    expect(await screen.findByLabelText(/^Lillehammer, Nabokommuner/)).toBeTruthy();
  });
});
