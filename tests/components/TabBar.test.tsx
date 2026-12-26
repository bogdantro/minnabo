/**
 * Design 2027 tab bar (Komponenter.dc.html `.tabbar`): Hjem · Fellesskap · (+) · Meldinger · Meg.
 * The Meny sheet is gone; its rows live on the Meg tab.
 */
import { StyleSheet } from 'react-native';
import { screen, fireEvent } from '@testing-library/react-native';
import { TabBar, type TabBarProps } from '@/components/TabBar';
import { colors } from '@/theme/theme';
import { renderWithProviders } from '../testUtils';

const navigation = {
  navigate: jest.fn(),
  emit: jest.fn(() => ({ defaultPrevented: false })),
};
const state = {
  index: 0,
  routes: [
    { key: 'index', name: 'index' },
    { key: 'fellesskap', name: 'fellesskap' },
    { key: 'innboks', name: 'innboks' },
    { key: 'meg', name: 'meg' },
  ],
};

const props = (index = 0): TabBarProps => ({ state: { ...state, index }, navigation });

test('shows Hjem, Fellesskap, Meldinger and Meg; the + has no label but is read out as «Legg ut»', async () => {
  await renderWithProviders(<TabBar {...props()} />);
  for (const l of ['Hjem', 'Fellesskap', 'Meldinger', 'Meg']) expect(screen.getByText(l)).toBeTruthy();
  expect(screen.queryByText('Legg ut')).toBeNull();
  expect(screen.getByLabelText('Legg ut')).toBeTruthy();
  // the old labels are gone
  for (const l of ['Oppdrag', 'Innboks', 'Meny']) expect(screen.queryByText(l)).toBeNull();
});

test('tapping Meg opens the Meg tab (no Meny sheet any more)', async () => {
  navigation.navigate.mockClear();
  await renderWithProviders(<TabBar {...props()} />);
  await fireEvent.press(screen.getByText('Meg'));
  expect(navigation.navigate).toHaveBeenCalledWith('meg');
});

test('tapping Fellesskap navigates to it', async () => {
  navigation.navigate.mockClear();
  await renderWithProviders(<TabBar {...props()} />);
  await fireEvent.press(screen.getByText('Fellesskap'));
  expect(navigation.navigate).toHaveBeenCalledWith('fellesskap');
});

test('the active tab is ink and semibold; the others are grey', async () => {
  await renderWithProviders(<TabBar {...props(1)} />);
  expect(screen.getByRole('tab', { name: 'Fellesskap' }).props.accessibilityState.selected).toBe(true);
  expect(StyleSheet.flatten(screen.getByText('Fellesskap').props.style).color).toBe(colors.ink);
  expect(StyleSheet.flatten(screen.getByText('Hjem').props.style).color).toBe(colors.tabLabel);
});

test('on Meg the avatar gets the ink ring', async () => {
  await renderWithProviders(<TabBar {...props(3)} />);
  expect(screen.getByTestId('nav-me-active')).toBeTruthy();
});

test('the + is an ink circle with a lime plus, never a gradient', async () => {
  await renderWithProviders(<TabBar {...props()} />);
  const s = StyleSheet.flatten(screen.getByTestId('nav-plus').props.style);
  expect(s.backgroundColor).toBe(colors.ink);
  expect(s.borderRadius).toBe(s.width / 2);
  expect(s.backgroundImage).toBeUndefined();
});

test('Android: the nav is solid, there is no blur to hide the content under it (2026-11-18)', () => {
  // a fresh copy of the theme, read as on Android
  /* eslint-disable @typescript-eslint/no-require-imports */
  jest.isolateModules(() => {
    const { Platform } = require('react-native');
    const was = Platform.OS;
    Platform.OS = 'android';
    try {
      const { colors: c } = require('@/theme/theme');
      expect(c.navBg).toBe('#FFFFFF');
    } finally {
      Platform.OS = was;
    }
  });
  /* eslint-enable @typescript-eslint/no-require-imports */
});
