/** The partner page reads its offer and opening hours from free text typed in the partner portal (final 2027). */
import { hoursRows, splitOffer } from '@/components/community/PartnerTile';

test('the first line of the offer is the title, the rest the small text under it', () => {
  expect(splitOffer('10 % på alt\nVis appen i kassa.\nGjelder ut året.')).toEqual({ title: '10 % på alt', sub: 'Vis appen i kassa. Gjelder ut året.' });
  expect(splitOffer('Gratis kaffe')).toEqual({ title: 'Gratis kaffe', sub: '' });
});

test('opening hours become one row per line, split at a colon or the last space', () => {
  expect(hoursRows('Man–fre 09–17\nLør: 10–15; Søn stengt')).toEqual([
    { label: 'Man–fre', value: '09–17' },
    { label: 'Lør', value: '10–15' },
    { label: 'Søn', value: 'stengt' },
  ]);
});

test('a clock time with a colon is not mistaken for the label', () => {
  expect(hoursRows('Hverdager 09:00–17:00')).toEqual([{ label: 'Hverdager', value: '09:00–17:00' }]);
});

test('a line without a clock time splits after the first word', () => {
  expect(hoursRows('Lør etter avtale')).toEqual([{ label: 'Lør', value: 'etter avtale' }]);
  expect(hoursRows('Mandag til fredag 08–16')).toEqual([{ label: 'Mandag til fredag', value: '08–16' }]);
});
