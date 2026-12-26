import { savedToSpec, sameSaved, specFromParams, specToQuery, specToSaved, EMPTY_SEARCH } from '@/domain/search';
import { whenDays } from '@/domain/listingFilters';

test('a fresh search makes an empty link, and every choice survives the way back', () => {
  expect(specToQuery(EMPTY_SEARCH)).toBe('');
  const spec = { ...EMPTY_SEARCH, q: 'snømåking', kind: 'offer' as const, cats: ['hage' as never], kommune: 'Øyer', reach: 1 as const, when: 'WEEKEND' as const, afterWork: true, sort: 'low' as const, minKr: 500, urgent: true };
  const back = specFromParams(Object.fromEntries(new URLSearchParams(specToQuery(spec))));
  expect(back).toEqual({ ...spec, kommuner: undefined, km: undefined });
});

test('links from before 2027 still read: server sort names, kind=SERVICE_OFFER and category', () => {
  const s = specFromParams({ sort: 'NEWEST', kind: 'SERVICE_OFFER', category: 'hage', km: '10' });
  expect(s.sort).toBe('new');
  expect(s.kind).toBe('offer');
  expect(s.cats).toEqual(['hage']);
  expect(s.km).toBe(10);
  expect(specFromParams({ sort: 'nonsense', when: 'SOMEDAY', reach: '7' })).toMatchObject({ sort: 'near', when: null, reach: undefined });
});

test('a saved search comes back as the same search, and is recognised as saved', () => {
  const spec = { ...EMPTY_SEARCH, q: 'plen', kommune: 'Lillehammer', reach: 1 as const, afterWork: true };
  const saved = specToSaved(spec, ['Lillehammer', 'Øyer']);
  expect(saved.filter.reach).toBe(1);
  expect(savedToSpec(saved)).toMatchObject({ q: 'plen', kommune: 'Lillehammer', reach: 1, afterWork: true });
  expect(sameSaved(saved, specToSaved({ ...spec, q: ' PLEN ' }, ['Øyer', 'Lillehammer']))).toBe(true);
  expect(sameSaved(saved, specToSaved({ ...spec, afterWork: false }, ['Lillehammer', 'Øyer']))).toBe(false);
});

test('«Denne uka» runs from today to Sunday, and «I morgen» is one day', () => {
  const thursday = new Date(2026, 11, 24, 12);
  expect(whenDays('THIS_WEEK', thursday).map((d) => d.getDate())).toEqual([24, 25, 26, 27]);
  expect(whenDays('TOMORROW', thursday).map((d) => d.getDate())).toEqual([25]);
  const sunday = new Date(2026, 11, 27, 12);
  expect(whenDays('THIS_WEEK', sunday).map((d) => d.getDate())).toEqual([27]);
});
