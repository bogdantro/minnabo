import { memberSinceYear } from '@/domain/memberSince';
import { languagesLabel } from '@/i18n/nbXProfil';

test('«medlem siden» is the year the account was made', () => {
  expect(memberSinceYear({ memberSince: '2024', memberSinceDate: '2025-03-02T10:00:00Z', onboardedAt: '2025-03-02T10:05:00Z' })).toBe('2025');
});

test('«medlem siden» is never later than the Vipps date', () => {
  expect(memberSinceYear({ memberSince: '2026', memberSinceDate: '2026-01-10T10:00:00Z', onboardedAt: '2025-11-30T10:00:00Z' })).toBe('2025');
});

test('without dates the server year is shown as it is', () => {
  expect(memberSinceYear({ memberSince: '2023' })).toBe('2023');
});

test('language lists capitalise only the first word', () => {
  expect(languagesLabel(['Norsk', 'Engelsk'])).toBe('Norsk, engelsk');
  expect(languagesLabel(['engelsk'])).toBe('Engelsk');
  expect(languagesLabel([])).toBe('');
});
