import { fireEvent, screen } from '@testing-library/react-native';
import { PublishedScreen } from '@/screens/LeggUt/PublishedScreen';
import { renderWithProviders } from '../testUtils';

const { router } = jest.requireMock('expo-router');

beforeEach(() => jest.clearAllMocks());

/**
 * Bug 2026-11-07: after publishing, «Se oppføringen» replaced only the last screen, so the wizard stayed in
 * the history and «Tilbake» on the oppdrag went straight back into the form steps.
 */
test('«Se oppføringen» takes the wizard off the history before opening the oppdrag', async () => {
  await renderWithProviders(<PublishedScreen listingId="l-klippe-plen" />);
  await screen.findByText('Oppdraget er ute!');
  await fireEvent.press(screen.getByText('Se oppføringen'));
  expect(router.dismissAll).toHaveBeenCalled();
  expect(router.push).toHaveBeenCalledWith('/oppdrag/l-klippe-plen');
  expect(router.replace).not.toHaveBeenCalled();
  // the history is cleared first, then the oppdrag is opened
  expect(router.dismissAll.mock.invocationCallOrder[0]).toBeLessThan(router.push.mock.invocationCallOrder[0]);
});

test('«Til Hjem» also leaves the wizard behind instead of putting a new front page on top of it', async () => {
  await renderWithProviders(<PublishedScreen listingId="l-klippe-plen" />);
  await fireEvent.press(await screen.findByText('Til Hjem'));
  expect(router.dismissAll).toHaveBeenCalled();
  expect(router.navigate).toHaveBeenCalledWith('/');
  expect(router.replace).not.toHaveBeenCalled();
});

test('Publisert says «Oppdraget er ute!», what happens next and offers four ways to share', async () => {
  await renderWithProviders(<PublishedScreen listingId="l-klippe-plen" />);
  expect(await screen.findByText('Oppdraget er ute!')).toBeTruthy();
  expect(screen.getByText('Hva skjer nå?')).toBeTruthy();
  expect(screen.getByText('Naboer sender tilbud')).toBeTruthy();
  expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Del oppdraget'));
  expect(screen.getByText('Kopier lenke')).toBeTruthy();
  for (const x of ['Melding', 'E-post', 'Mer']) expect(screen.getByText(x)).toBeTruthy();
});

test('Publisert after «Tilbyr hjelp» says «Tilbudet er ute!» and «Se alle under Mine oppføringer» leaves the flow', async () => {
  const { repositories } = jest.requireActual('@mocks/data/repositories');
  const offer = repositories.listings.list({ type: 'SERVICE_OFFER' })[0];
  await renderWithProviders(<PublishedScreen listingId={offer.id} />);
  expect(await screen.findByText('Tilbudet er ute!')).toBeTruthy();
  expect(screen.getByText('Naboer finner deg')).toBeTruthy();
  expect(screen.getByText('Del tilbudet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Se alle under Mine oppføringer'));
  expect(router.dismissAll).toHaveBeenCalled();
  expect(router.push).toHaveBeenCalledWith('/mine');
});
