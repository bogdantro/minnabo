/**
 * A small Android phone (360 dp) with the system text at 130 %: buttons and the segmented switch cut their
 * labels («Se og gi t…», «Trenger hj…») and the search hint wrapped onto a cut second line (2026-11-18).
 * Labels shrink a little to fit instead, and the search field stays one line.
 */
import { render, screen } from '@testing-library/react-native';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { SearchScreen } from '@/screens/SearchScreen';
import { renderWithProviders } from '../testUtils';

test('a button label shrinks to fit instead of being cut', async () => {
  await render(<Button label="Se og gi tilbud" onPress={() => undefined} />);
  expect(screen.getByText('Se og gi tilbud').props.adjustsFontSizeToFit).toBe(true);
});

test('a segmented label shrinks to fit instead of being cut', async () => {
  await render(
    <Segmented
      options={[
        { value: 'all', label: 'Alle' },
        { value: 'need', label: 'Trenger hjelp' },
      ]}
      value="all"
      onChange={() => undefined}
      accessibilityLabel="Vis"
    />,
  );
  expect(screen.getByText('Trenger hjelp').props.adjustsFontSizeToFit).toBe(true);
});

test('the search hint stays on one line (Android wrapped the native hint onto a cut second line)', async () => {
  await renderWithProviders(<SearchScreen />);
  // our own hint, cut with «…»: Android ignores numberOfLines for a TextInput's placeholder
  expect(screen.getByLabelText('Søk etter oppdrag og naboer som tilbyr hjelp').props.placeholder).toBeUndefined();
  expect(screen.getByText('Søk etter plen, flytting …').props.numberOfLines).toBe(1);
});

test('a screen title in the header shrinks to fit instead of «Oppslagst…»', async () => {
  const { SubHeader } = jest.requireActual('@/components/ui/Layout');
  await renderWithProviders(<SubHeader title="Oppslagstavle" onBack={() => undefined} />);
  expect(screen.getByText('Oppslagstavle').props.adjustsFontSizeToFit).toBe(true);
});

test('a segment label may shrink inside its segment, so labels never run together («Mine tingForespørsler», 2026-11-19)', async () => {
  const { StyleSheet } = jest.requireActual('react-native');
  await render(
    <Segmented options={[{ value: 'a', label: 'Mine ting' }, { value: 'b', label: 'Forespørsler', count: 2 }]} value="a" onChange={() => undefined} accessibilityLabel="Vis" />,
  );
  const label = screen.getByText('Mine ting');
  expect(StyleSheet.flatten(label.props.style).flexShrink).toBe(1);
  expect(StyleSheet.flatten(label.parent?.props.style).minWidth).toBe(0);
});
