import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { OppdragScreen } from '@/screens/OppdragScreen';
import { locationScope } from '@/lib/locationScope';
import { renderWithProviders } from '../testUtils';

beforeEach(() => locationScope._reset());
afterEach(() => jest.restoreAllMocks());

/** The kommuner the home list last asked the server for. */
const askedFor = (spy: jest.SpyInstance) => {
  const calls = spy.mock.calls.filter((c) => c[0]?.filter?.type === 'TASK_REQUEST');
  return calls.at(-1)?.[0].filter.municipalities as string[];
};

test('«Rekkevidde» really changes which kommuner the oppdrag come from', async () => {
  const spy = jest.spyOn(apiClient, 'listListings');
  await renderWithProviders(<OppdragScreen />);
  await waitFor(() => expect(askedFor(spy)).toEqual(['Lillehammer', 'Øyer', 'Gausdal']));

  // «Filtre» › Område: pick «Nabokommuner», «Vis N oppdrag»
  await fireEvent.press(await screen.findByTestId('home-filter'));
  await fireEvent.press(await screen.findByTestId('filter-reach-1'));
  await fireEvent.press(screen.getByTestId('filter-apply'));
  await waitFor(() => expect(askedFor(spy)).toEqual(['Lillehammer', 'Øyer', 'Gausdal', 'Ringsaker', 'Gjøvik']));
  expect(locationScope.getReach()).toBe(1);

  // and «Innlandet» asks for every kommune in the county
  await fireEvent.press(await screen.findByTestId('home-filter'));
  await fireEvent.press(await screen.findByTestId('filter-reach-2'));
  await fireEvent.press(screen.getByTestId('filter-apply'));
  await waitFor(() => expect(askedFor(spy).length).toBeGreaterThan(20));
});
