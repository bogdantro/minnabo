import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { screen, fireEvent } from '@testing-library/react-native';
import { TabBar, type TabBarProps } from '@/components/TabBar';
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
    { key: 'meny', name: 'meny' },
  ],
};

const props = (): TabBarProps => ({ state, navigation });

test('renders the tab labels, and «Legg ut» under the raised button (asked 2026-11-03)', async () => {
  await renderWithProviders(<TabBar {...props()} />);
  for (const l of ['Oppdrag', 'Fellesskap', 'Legg ut', 'Innboks', 'Meny']) {
    expect(screen.getByText(l)).toBeTruthy();
  }
  expect(screen.getByLabelText('Legg ut')).toBeTruthy();
});

test('tapping Fellesskap navigates to it', async () => {
  navigation.navigate.mockClear();
  await renderWithProviders(<TabBar {...props()} />);
  await fireEvent.press(screen.getByText('Fellesskap'));
  expect(navigation.navigate).toHaveBeenCalledWith('fellesskap');
});

test('the active tab sits in a perfect circle (equal sides, half radius, never squeezed)', async () => {
  await renderWithProviders(<TabBar {...props()} />);
  const s = StyleSheet.flatten(screen.getByTestId('nav-active-bubble').props.style);
  expect(s.width).toBe(s.height);
  expect(s.borderRadius).toBe(s.width / 2);
  expect(s.flexShrink).toBe(0);
  expect(s.backgroundColor).toBeTruthy();
});

test('the lime circle is its own view, mounted when a tab becomes active (Android lost its round corners when the background was added to the existing view, 2026-11-18)', async () => {
  function Harness() {
    const [index, setIndex] = useState(0);
    const nav = { ...navigation, navigate: (name: string) => setIndex(state.routes.findIndex((r) => r.name === name)) };
    return <TabBar state={{ ...state, index }} navigation={nav} />;
  }
  await renderWithProviders(<Harness />);
  await fireEvent.press(screen.getByText('Fellesskap'));
  expect(screen.getByRole('tab', { name: 'Fellesskap' }).props.accessibilityState.selected).toBe(true);
  const bubble = screen.getByTestId('nav-active-bubble');
  const s = StyleSheet.flatten(bubble.props.style);
  expect(s.position).toBe('absolute');
  expect(s.borderRadius).toBe(s.width / 2);
  expect(screen.getAllByTestId('nav-active-bubble')).toHaveLength(1);
});

test('Android: the nav and chat header are solid, there is no blur to hide the content under them (2026-11-18)', () => {
  // a fresh copy of the theme, read as on Android
  /* eslint-disable @typescript-eslint/no-require-imports */
  jest.isolateModules(() => {
    const { Platform } = require('react-native');
    const was = Platform.OS;
    Platform.OS = 'android';
    try {
      const { colors } = require('@/theme/theme');
      expect(colors.navBg).toBe('#FFFFFF');
    } finally {
      Platform.OS = was;
    }
  });
  /* eslint-enable @typescript-eslint/no-require-imports */
});

test('the icon sits in its own box after the lime circle, so the circle never covers it (web and Safari, 2026-11-19)', async () => {
  await renderWithProviders(<TabBar {...props()} />);
  const bubble = screen.getByTestId('nav-active-bubble');
  const siblings = (bubble.parent?.children ?? []) as { props?: { testID?: string } }[];
  const iconBox = siblings.findIndex((c) => c?.props?.testID === 'nav-icon');
  expect(iconBox).toBeGreaterThan(siblings.indexOf(bubble as never));
});
