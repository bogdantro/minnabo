/**
 * Jobbdagen's three steps (Bekreftet · På vei · Framme). Each joining line runs from the middle of the step
 * before; on the web it was painted over that step's circle and cut through its tick (bug 2026-12-31).
 */
import { StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';
import { AttendanceCard } from '@/components/rescue/AttendanceCard';
import type { AgreementSnapshot } from '@/domain/types';
import { renderWithProviders } from '../testUtils';

const agreement = {
  proposalId: 'p1',
  listingId: 'l1',
  price: { kind: 'FIXED', amountNok: 600 },
  description: 'Klippe plen',
  agreedAt: '2026-12-30T10:00:00Z',
  scheduledAt: '2027-01-01T10:00:00Z',
} as unknown as AgreementSnapshot;

const zOf = (node: { props: { style?: unknown } }) => (StyleSheet.flatten(node.props.style as never) as { zIndex?: number } | undefined)?.zIndex ?? 0;

test('each step column sits above the next one, so the joining line never covers the step before it', async () => {
  // On the web every view is its own layer (z-index 0), and a later sibling paints on top. Each line lives in the
  // next step's column and reaches back to the middle of the step before, so that column must be lower.
  await renderWithProviders(<AttendanceCard proposalId="p1" agreement={agreement} iAmHelper={false} otherFirst="Martin" onWrite={() => {}} />);
  const cols = screen.getAllByTestId('tracker-col', { includeHiddenElements: true });
  expect(cols).toHaveLength(3);
  for (let i = 1; i < cols.length; i++) expect(zOf(cols[i - 1])).toBeGreaterThan(zOf(cols[i]));
});
