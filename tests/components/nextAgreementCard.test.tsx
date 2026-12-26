/** Hjem › «Neste avtale» (took over the job-day card, design 2027). */
import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { chatRepository } from '@mocks/data/chatRepository';
import { NextAgreementCard, nextAgreement } from '@/components/oppdrag/HomeParts';
import type { AgendaItem } from '@/domain/types';
import { renderWithProviders } from '../testUtils';

const item = (p: Partial<AgendaItem>): AgendaItem => ({
  proposalId: 'p', listingId: 'l', listingTitle: 'Klippe plen', counterpartId: 'u', price: { amountMinor: 0, currency: 'NOK' },
  agreedAt: '2026-10-01T10:00:00Z', fullyCompleted: false, role: 'CLIENT', cancelled: false, ...p,
});

test('the next avtale is the soonest one from today on that is not done or called off', () => {
  const now = new Date(2026, 9, 31, 9, 0);
  const at = (h: number, d = 31) => new Date(2026, 9, d, h, 0).toISOString();
  expect(nextAgreement([item({ scheduledAt: at(14, 30) })], now)).toBeNull();
  expect(nextAgreement([item({ scheduledAt: at(14), cancelled: true })], now)).toBeNull();
  expect(nextAgreement([item({ scheduledAt: at(14), fullyCompleted: true })], now)).toBeNull();
  expect(nextAgreement([item({})], now)).toBeNull();
  expect(nextAgreement([item({ proposalId: 'b', scheduledAt: at(10, 2) }), item({ proposalId: 'a', scheduledAt: at(11) })], now)?.proposalId).toBe('a');
});

test('on the job day the card says how it stands, and opens the avtale', async () => {
  const later = new Date();
  later.setHours(Math.min(23, later.getHours() + 1), 0, 0, 0);
  chatRepository.patchAgreement('p-martin-flytting', { scheduledAt: later.toISOString(), cancelledAt: undefined });
  await renderWithProviders(<NextAgreementCard />);
  const card = await screen.findByTestId('next-agreement');
  expect(await screen.findByText(/har ikke bekreftet ennå$/)).toBeTruthy();
  await fireEvent.press(card);
  expect(router.push).toHaveBeenCalledWith('/avtale/p-martin-flytting');
});
