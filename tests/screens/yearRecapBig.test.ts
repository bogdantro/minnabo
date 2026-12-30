/**
 * Året ditt: the big number fits the screen it is on, so «2026» is never cut to «2…».
 */
import { bigNumberScale } from '@/screens/YearRecapScreen';

test('on a 390 or 360 pt phone the big number keeps the design size', () => {
  expect(bigNumberScale('2026', 390)).toBe(1);
  expect(bigNumberScale('2026', 360)).toBe(1);
  expect(bigNumberScale('14', 300)).toBe(1);
});

test('on a narrow screen a four-digit number shrinks until it fits between the side paddings', () => {
  const k = bigNumberScale('2026', 300);
  expect(k).toBeLessThan(1);
  // «2026» measures about 298 pt at 128 pt in the preview; shrunk, it fits the 244 pt between the paddings
  expect(298 * k).toBeLessThanOrEqual(300 - 2 * 28);
});
