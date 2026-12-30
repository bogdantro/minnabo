/**
 * Copy standard (DESIGN_CHANGES_LOG «Text after «·»», «Weekdays»): our own words after a «·» or in the middle of a
 * sentence start in lower case; only the start of a line has a capital letter.
 *   'Innen ons 30. des' -> 'innen ons 30. des', 'Ønsker tilbud' -> 'ønsker tilbud', 'Lør 2. jan' -> 'lør 2. jan'.
 * Use it only for app words (dates, prices, states, filters) – never for names, places or what people typed.
 */
export function midLine(s: string): string;
export function midLine(s: string | null | undefined): string | undefined;
export function midLine(s: string | null | undefined): string | undefined {
  if (!s) return s ?? undefined;
  return s.charAt(0).toLocaleLowerCase('nb-NO') + s.slice(1);
}
