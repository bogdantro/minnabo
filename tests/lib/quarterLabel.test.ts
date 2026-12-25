import { quarterLabel } from '@/lib/datetime';

test('a payout period is shown in Norwegian, never as «2026 Q1»', () => {
  expect(quarterLabel('2026-Q1')).toBe('1. kvartal 2026'); // how the website saves it
  expect(quarterLabel('2025 Q4')).toBe('4. kvartal 2025');
  expect(quarterLabel('Våren 2026')).toBe('Våren 2026');
});
