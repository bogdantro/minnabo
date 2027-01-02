import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { PartnersScreen } from '@/screens/PartnersScreen';
import { partners } from '@mocks/data/seedCommunity';
import { renderWithProviders } from '../testUtils';

jest.mock('@/lib/nav', () => ({ safePush: jest.fn(), safeNavigate: jest.fn(), safeBack: jest.fn() }));

const LOGO = 'https://example.com/logo.png';
const saved = partners.map((p) => ({ ...p }));

beforeAll(() => {
  // a støttespiller in Lillehammer with a logo and a long name, one for «Hele Innlandet» (no kommune) and a lokal helt
  partners.push(
    { id: 'p-sup-lh', name: 'Lillehammer Byggevare og Interiør AS', tagline: 'Byggevarer', url: null, logoUrl: LOGO, municipality: 'Lillehammer', featured: false },
    { id: 'p-sup-all', name: 'Håndverker Innlandet', tagline: 'Håndverkere i hele Innlandet', url: null, logoUrl: null, municipality: null, featured: false },
    { id: 'p-hero-all', name: 'Innlandet Hjelpelag', tagline: 'Hjelper overalt', url: null, logoUrl: null, municipality: null, featured: false, localHero: true },
  );
});
afterAll(() => {
  partners.splice(0, partners.length, ...saved);
});

test('støttespillere show their logo and full name, without a city tag', async () => {
  await renderWithProviders(<PartnersScreen />);
  const name = await screen.findByText('Lillehammer Byggevare og Interiør AS');
  expect(name.props.numberOfLines).toBe(2);
  // the logo is the partner's own image, not the placeholder icon
  expect(screen.getByTestId('supporter-logo-p-sup-lh')).toBeTruthy();
  expect(screen.queryByText('Lillehammer', { exact: true })).toBeNull();
});

test('«Hele Innlandet» (no kommune) shows in every kommune – lokale helter and støttespillere alike', async () => {
  await renderWithProviders(<PartnersScreen />);
  expect(await screen.findByText('Håndverker Innlandet')).toBeTruthy();
  expect(await screen.findByText('Innlandet Hjelpelag')).toBeTruthy();
});

test('lokale helter have no «Lokal helt» tag', async () => {
  await renderWithProviders(<PartnersScreen />);
  await screen.findByText('Innlandet Hjelpelag');
  await waitFor(() => expect(screen.queryByText('Lokal helt')).toBeNull());
});

test('a lokal helt opens its own page, like a hovedpartner (TestFlight)', async () => {
  const { safePush } = jest.requireMock('@/lib/nav') as { safePush: jest.Mock };
  await renderWithProviders(<PartnersScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Innlandet Hjelpelag' }));
  expect(safePush).toHaveBeenCalledWith('/partner/p-hero-all');
});

test('the whole lokal helt card opens its page, not only the name and logo, and «Takk» still only thanks', async () => {
  const { safePush } = jest.requireMock('@/lib/nav') as { safePush: jest.Mock };
  safePush.mockClear();
  await renderWithProviders(<PartnersScreen />);
  // the tap area lies behind the whole card, so a tap on the text lands on it in the app
  expect(await screen.findByText('«Hjelper overalt»')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('felles-hero-p-hero-all'));
  expect(safePush).toHaveBeenCalledWith('/partner/p-hero-all');
  safePush.mockClear();
  await fireEvent.press(screen.getByTestId('felles-thank-p-hero-all'));
  expect(safePush).not.toHaveBeenCalled();
});

test('«Takk» is not a button inside the card button (a browser warns and may swallow the tap)', async () => {
  await renderWithProviders(<PartnersScreen />);
  const card = await screen.findByTestId('felles-hero-p-hero-all');
  const thank = screen.getByTestId('felles-thank-p-hero-all');
  let insideCard = false;
  for (let up = thank.parent; up; up = up.parent) if (up === card) insideCard = true;
  expect(insideCard).toBe(false);
});
