/**
 * The red error ring (and the cyan focus ring) was a boxShadow on the TextInput itself. On Android that
 * swaps the field's background and its padding with it: the text and hint jumped flush against the left
 * border («Legg ut» › Tittel, 2026-11-18). Design 2027 draws the ring as the field's own border
 * (1px line, 1.5px danger/ink), trimmed from the padding so the text stays where it was.
 */
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Input } from '@/components/ui/Field';

test('an input with an error keeps its text in place: the ring is a thicker border, never a boxShadow', async () => {
  await render(<Input error accessibilityLabel="Tittel" placeholder="F.eks. Male gjerdet i hagen" value="" onChangeText={() => undefined} />);
  const s = StyleSheet.flatten(screen.getByLabelText('Tittel').props.style);
  expect(s.boxShadow).toBeUndefined();
  expect(s.borderWidth).toBe(1.5);
  await render(<Input accessibilityLabel="Plain" value="" onChangeText={() => undefined} />);
  const plain = StyleSheet.flatten(screen.getByLabelText('Plain').props.style);
  // border + padding is the same with and without the error, so the text never moves
  expect(s.borderWidth + s.paddingHorizontal).toBe(plain.borderWidth + plain.paddingHorizontal);
});

test('Android: a one-line input draws its own one-line hint (the native hint wrapped onto a cut second line, 2026-11-18)', async () => {
  const { Platform } = jest.requireActual('react-native');
  const was = Platform.OS;
  Platform.OS = 'android';
  try {
    await render(<Input accessibilityLabel="Område" placeholder="Søk etter område, f.eks. Nordre Ål" value="" onChangeText={() => undefined} />);
    expect(screen.getByLabelText('Område').props.placeholder).toBeUndefined();
    const hint = screen.getByText('Søk etter område, f.eks. Nordre Ål');
    expect(hint.props.numberOfLines).toBe(1);
  } finally {
    Platform.OS = was;
  }
});

test('the own hint goes away as soon as there is text', async () => {
  const { Platform } = jest.requireActual('react-native');
  const was = Platform.OS;
  Platform.OS = 'android';
  try {
    await render(<Input accessibilityLabel="Område" placeholder="Søk etter område" value="Sen" onChangeText={() => undefined} />);
    expect(screen.queryByText('Søk etter område')).toBeNull();
  } finally {
    Platform.OS = was;
  }
});

test('a field label and its hint wrap instead of the hint running off screen («Hva kan du, og hvem er du?», 2026-11-18)', async () => {
  const { Field } = jest.requireActual('@/components/ui/Field');
  await render(
    <Field label="Presentasjon" hint="Hva kan du, og hvem er du?">
      <Input accessibilityLabel="Presentasjon" value="" onChangeText={() => undefined} />
    </Field>,
  );
  let row = screen.getByText('Hva kan du, og hvem er du?').parent;
  while (row && StyleSheet.flatten(row.props.style)?.flexDirection !== 'row') row = row.parent;
  expect(StyleSheet.flatten(row?.props.style).flexWrap).toBe('wrap');
});
