/**
 * With large text on a small phone the kind label («Fornavn og forbokstav») kept its full width and squeezed the
 * name into a one-letter column: «M / ari / us / B.» (Rediger profil, 2026-11-19). The name keeps its room;
 * the kind label gives way.
 */
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { DisplayNamePicker } from '@/components/DisplayNamePicker';

test('the kind label gives way to the name, never the other way round', async () => {
  await render(<DisplayNamePicker fullName="Marius Berg" value="Marius B." onChange={() => undefined} />);
  const kind = screen.getByText('Fornavn og forbokstav');
  expect(kind.props.numberOfLines).toBe(1);
  expect(StyleSheet.flatten(kind.props.style).flexShrink).toBe(1);
  const name = screen.getByText('Marius B.');
  expect(StyleSheet.flatten(name.props.style).flexShrink).toBe(0);
});
