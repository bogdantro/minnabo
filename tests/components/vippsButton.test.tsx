import { screen } from '@testing-library/react-native';
import { VippsButton } from '@/components/ui/VippsButton';
import { renderWithProviders } from '../testUtils';

// The wordmark file carries its own lighter orange background, which showed as a faint box on the button
// (QUESTIONS 339). The button is back to the look from before the 2027 redesign: Vipps' round icon
// from the repo's own Vipps file, then the full «Fortsett med Vipps» text.
const hidden = { includeHiddenElements: true };

test('the Vipps button shows the round Vipps icon and the full text, not the wordmark picture', async () => {
  await renderWithProviders(<VippsButton onPress={() => {}} />);
  expect(screen.getByText('Fortsett med Vipps', hidden)).toBeTruthy();
  expect(screen.getByTestId('vipps-icon', hidden)).toBeTruthy();
  expect(screen.queryByLabelText('Vipps', hidden)).toBeNull();
});

test('«Logg inn med Vipps» reads in full too', async () => {
  await renderWithProviders(<VippsButton onPress={() => {}} verb="login" />);
  expect(screen.getByText('Logg inn med Vipps', hidden)).toBeTruthy();
  expect(screen.getByLabelText('Logg inn med Vipps')).toBeTruthy();
});
