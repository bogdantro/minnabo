/**
 * A youth on Fellesskap, Oppslagstavla, Utlån, Lag og foreninger, Prosjekter … had no tab bar at all: those
 * pages left it out for youth back when the bar could only be the adult one (bug 2026-12-31). HomeTabBar now
 * draws the youth bar for a youth, so these pages show it, with Fellesskap active.
 */
import { screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { community } from '@mocks/mockCommunity';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { apiClient } from '@/api/client';
import { FellesskapScreen } from '@/screens/FellesskapScreen';
import { NoticeboardScreen } from '@/screens/NoticeboardScreen';
import { LendScreen } from '@/screens/LendScreen';
import { OrganisationsScreen } from '@/screens/felles/OrganisationsScreen';
import { ProjectsScreen } from '@/screens/felles/ProjectsScreen';
import { BuddiesScreen } from '@/screens/felles/BuddiesScreen';
import { AreaPhotosScreen } from '@/screens/felles/AreaPhotosScreen';
import { renderWithProviders } from '../testUtils';

const YOUTH = { vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' };

beforeEach(() => {
  community._reset();
  noticeboardStore._reset();
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(YOUTH);
});
afterEach(() => jest.restoreAllMocks());

const pages: [string, () => ReactElement][] = [
  ['Fellesskap', () => <FellesskapScreen />],
  ['Oppslagstavla', () => <NoticeboardScreen />],
  ['Utlån', () => <LendScreen />],
  ['Lag og foreninger', () => <OrganisationsScreen />],
  ['Prosjekter', () => <ProjectsScreen />],
  ['Naboskap', () => <BuddiesScreen />],
  ['Ukas bilde', () => <AreaPhotosScreen />],
];

test.each(pages)('a youth on %s gets the youth tab bar with Fellesskap active, and no «Legg ut»', async (_name, page) => {
  await renderWithProviders(page());
  const tab = await screen.findByRole('tab', { name: /Fellesskap/ });
  expect(tab.props.accessibilityState?.selected).toBe(true);
  expect(screen.getByRole('tab', { name: /Oppdrag/ })).toBeTruthy();
  expect(screen.queryByRole('tab', { name: /Hjem/ })).toBeNull();
  expect(screen.queryByLabelText(/^Legg ut/)).toBeNull();
});
