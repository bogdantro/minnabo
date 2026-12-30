import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { SeeAllScreen } from '@/screens/SeeAllScreen';
import { specFromParams } from '@/domain/search';
import { savedSearchStore } from '@mocks/data/savedSearchStore';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

const settle = (ms = 500) => new Promise((r) => setTimeout(r, ms));

test('lists oppdrag only under «Alle oppdrag», with a count, «Nyeste først» and the payment note', async () => {
  await renderWithProviders(<SeeAllScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  expect(screen.getByText('Hjelp med flytting')).toBeTruthy();
  expect(screen.queryByText('Jeg kan klippe plenen din')).toBeNull();
  expect(screen.getByRole('header', { name: 'Alle oppdrag' })).toBeTruthy();
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByText(/^\d+ oppdrag$/)).toBeTruthy();
  expect(screen.getByLabelText('Sorter: Nyeste først')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  // the area field: «Lillehammer + nabokommuner» etc. – only kommune names
  expect(screen.getByLabelText(/^Område: /)).toBeTruthy();
});

test('each row shows the tilbud count («Ingen tilbud ennå» when there is none)', async () => {
  jest.spyOn(apiClient, 'listingOfferCounts').mockImplementation(async (ids: string[]) => Object.fromEntries(ids.map((id, i) => [id, i === 0 ? 2 : 0])));
  await renderWithProviders(<SeeAllScreen />);
  expect(await screen.findByText('2 tilbud')).toBeTruthy();
  expect(screen.getAllByText('Ingen tilbud ennå').length).toBeGreaterThan(0);
});

test('«Tilbyr hjelp» lists naboer who offer help and changes the title', async () => {
  await renderWithProviders(<SeeAllScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByText('Tilbyr hjelp'));
  expect(await screen.findByText('Jeg kan klippe plenen din')).toBeTruthy();
  expect(screen.queryByText('Klippe plen')).toBeNull();
  expect(screen.getByRole('header', { name: 'Naboer som tilbyr hjelp' })).toBeTruthy();
  expect(screen.getByText(/^\d+ naboer?$/)).toBeTruthy();
  // the quick time chips are for oppdrag only
  expect(screen.queryByText('Etter jobb')).toBeNull();
});

test('`type=tilbud` opens on naboer who offer help', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ type: 'tilbud' })} />);
  await waitFor(() => expect(screen.getByText('Jeg kan klippe plenen din')).toBeTruthy());
  expect(screen.queryByText('Klippe plen')).toBeNull();
});

test('a youth account never gets the «Tilbyr hjelp» chip (rule 5)', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' } as never);
  await renderWithProviders(<SeeAllScreen start={specFromParams({ type: 'tilbud' })} />);
  await waitFor(() => expect(screen.getByText('Trenger hjelp')).toBeTruthy());
  await waitFor(() => expect(screen.queryByText('Tilbyr hjelp')).toBeNull());
});

test('a category from the route pre-filters and shows as a chip to remove', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ category: 'hage' })} />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  expect(screen.queryByText('Hjelp med flytting')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Fjern Hage'));
  expect(await screen.findByText('Hjelp med flytting')).toBeTruthy();
});

test('results cover Lillehammer, Øyer and Gausdal as one area (asked 2026-11-04)', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'vaskehjelp' })} />);
  // «Vaskehjelp før visning» is in Øyer – the same area as Lillehammer
  expect(await screen.findByText('Vaskehjelp før visning', {}, { timeout: 4000 })).toBeTruthy();
});

test('«Sorter» is a menu sheet; picking «Lavest pris først» sorts and closes it', async () => {
  await renderWithProviders(<SeeAllScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Sorter: Nyeste først'));
  const sheet = within(screen.getByTestId('seeall-sort-sheet'));
  // a picker has no ✕ (change log › sheets)
  expect(sheet.queryByLabelText('Lukk')).toBeNull();
  for (const s of ['Nyeste først', 'Haster først', 'Lavest pris først', 'Færrest tilbud først']) expect(sheet.getByText(s)).toBeTruthy();
  await fireEvent.press(sheet.getByText('Lavest pris først'));
  expect(await screen.findByLabelText('Sorter: Lavest pris først')).toBeTruthy();
});

test('the area sheet changes the reach and counts it on the field', async () => {
  await renderWithProviders(<SeeAllScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('seeall-area'));
  const sheet = within(screen.getByTestId('seeall-area-sheet'));
  expect(sheet.getByText('Vi bruker bare kommunen – aldri adressen din.')).toBeTruthy();
  await fireEvent.press(sheet.getByText('Hele Innlandet'));
  await fireEvent.press(sheet.getByText('Vis oppdrag'));
  expect(await screen.findByLabelText('Område: Hele Innlandet. Endre')).toBeTruthy();
  expect(screen.getByLabelText('1 filter valgt')).toBeTruthy();
});

test('the area field grows with large text instead of cutting it (change log round 12)', async () => {
  await renderWithProviders(<SeeAllScreen />);
  const field = await screen.findByTestId('seeall-area');
  const style = Object.assign({}, ...[field.props.style].flat(3).filter(Boolean));
  expect(style.minHeight).toBe(52);
  expect(style.height).toBeUndefined();
});

test('«Etter jobb» keeps only what says it can be done in the evening (0110)', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'plen' })} />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy(), { timeout: 4000 });
  await fireEvent.press(screen.getByText('Etter jobb'));
  await waitFor(() => expect(screen.queryByText('Klippe plen')).toBeNull());
});

test('no hits: «Ingen treff» and «Nullstill filtre» brings everything back', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'plen', kveld: '1', when: 'TODAY', urgent: '1' })} />);
  expect(await screen.findByText('Ingen treff', {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.getByText('Prøv færre filtre eller et større område.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Nullstill filtre'));
  expect(await screen.findByText('Klippe plen', {}, { timeout: 4000 })).toBeTruthy();
});

test('a typo still finds the oppdrag, and says so (0110)', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'flyting' })} />);
  await waitFor(
    () => {
      expect(screen.getByText('Hjelp med flytting')).toBeTruthy();
      expect(screen.getByText('Viser treff for noe som ligner «flyting»')).toBeTruthy();
    },
    { timeout: 5000 },
  );
});

test('holding a row opens the «…» choices; hiding it can be undone with «Vis igjen»', async () => {
  await renderWithProviders(<SeeAllScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent(screen.getByLabelText(/^Klippe plen, /), 'longPress');
  await fireEvent.press(await screen.findByText('Ikke vis meg dette'));
  await waitFor(() => expect(screen.queryByText('Klippe plen')).toBeNull());
  await fireEvent.press(screen.getByText('1 skjult · Vis igjen'));
  expect(await screen.findByText('Klippe plen')).toBeTruthy();
});

test('the heart saves a row with «Lagret» and «Se lagrede» in the toast', async () => {
  const { toast } = require('@/lib/toast');
  const seen: { text: string; action?: { label: string } }[] = [];
  const off = toast.subscribe((x: { text: string; action?: { label: string } }) => seen.push(x));
  await renderWithProviders(<SeeAllScreen />);
  await fireEvent.press(await screen.findByLabelText('Lagre Klippe plen'));
  expect(seen.at(-1)?.text).toBe('Lagret');
  expect(seen.at(-1)?.action?.label).toBe('Se lagrede');
  expect(await screen.findByLabelText('Fjern Klippe plen')).toBeTruthy();
  off();
});

test('«Lagre søk» saves the whole search in one tap and turns into «Slå av»', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'plen' })} />);
  expect(await screen.findByText('Få varsel når det kommer nye oppdrag som passer dette søket.', {}, { timeout: 4000 })).toBeTruthy();
  await fireEvent.press(screen.getByText('Lagre søk'));
  await settle();
  const saved = savedSearchStore.list();
  expect(saved.at(-1)!.name).toBe('plen');
  expect(saved.at(-1)!.filter.query).toBe('plen');
  expect(await screen.findByText('Slå av')).toBeTruthy();
  expect(screen.getByText('Du får varsel når det kommer nye oppdrag som dette.')).toBeTruthy();
});

test('«Flere filtre» in the area sheet opens the search in Søk as it is now', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'plen', urgent: '1' })} />);
  await fireEvent.press(await screen.findByTestId('seeall-area'));
  await fireEvent.press(screen.getByText('Flere filtre'));
  expect(router.push).toHaveBeenLastCalledWith('/sok?edit=1&q=plen&sort=new&urgent=1');
});

test('«Vis på kart» opens Kart with the same search', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'plen', urgent: '1' })} />);
  await fireEvent.press(await screen.findByLabelText('Vis på kart'));
  expect(router.push).toHaveBeenLastCalledWith('/kart?q=plen&sort=new&urgent=1');
});
