import { screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { MyListingsScreen } from '@/screens/MyListingsScreen';
import { renderWithProviders } from '../testUtils';

// A youth account has no oppdrag (0084): «Mine» shows only what they offer, with no type filter, and «+» is «Tilby hjelp».
test('Mine for a youth account shows only «Tilbyr hjelp»', async () => {
  jest
    .spyOn(apiClient, 'getMyAccount')
    .mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '+47 ••• •• 518' });
  await renderWithProviders(<MyListingsScreen />);
  expect(await screen.findByText('Med ungdomskonto legger du ut «Tilbyr hjelp».')).toBeTruthy();
  await waitFor(() => expect(screen.queryByLabelText('Legg ut ny')).toBeNull());
  expect(screen.getAllByLabelText('Tilby hjelp').length).toBeGreaterThan(0);
  expect(screen.queryByLabelText(/Filtrer på type/)).toBeNull();
  // the owner's oppdrag never shows on a youth account
  expect(screen.queryByText('Male gjerdet')).toBeNull();
  jest.restoreAllMocks();
});
