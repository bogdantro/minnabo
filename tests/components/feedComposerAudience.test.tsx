/** «Nytt innlegg»: who sees the post is picked from a real dropdown (TestFlight, 2027-01-01). */
import { fireEvent, screen } from '@testing-library/react-native';
import { FeedComposer } from '@/components/community/FeedComposer';
import { renderWithProviders } from '../testUtils';

const me = { id: 'u1', name: 'Kari H.', initials: 'KH' };

async function open() {
  await renderWithProviders(
    <FeedComposer visible me={me} kommune="Lillehammer" place="Vingnes" nabolag={{ id: 'n1', place: 'Sentrum' }} onClose={() => {}} initialType="post" />,
  );
}

test('the audience chip opens a list with both choices and a mark on the current one, instead of swapping silently', async () => {
  await open();
  const chip = screen.getByTestId('composer-audience');
  expect(screen.getByText('Sentrum nabolag')).toBeTruthy();
  await fireEvent.press(chip);
  // still the same choice: the tap only opened the list
  expect(screen.getByRole('radio', { name: 'Sentrum nabolag' }).props.accessibilityState.checked).toBe(true);
  expect(screen.getByRole('radio', { name: 'Hele Lillehammer' }).props.accessibilityState.checked).toBe(false);
  expect(chip.props.accessibilityState.expanded).toBe(true);
});

test('picking «Hele Lillehammer» in the list sets it on the chip and closes the list', async () => {
  await open();
  await fireEvent.press(screen.getByTestId('composer-audience'));
  await fireEvent.press(screen.getByRole('radio', { name: 'Hele Lillehammer' }));
  expect(screen.queryByTestId('composer-audience-menu')).toBeNull();
  expect(screen.getByText('Hele Lillehammer')).toBeTruthy();
});
