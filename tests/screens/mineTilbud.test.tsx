import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { MineTilbudScreen, sentStatus } from '@/screens/MineTilbudScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { repositories } from '@mocks/data/repositories';
import type { Proposal } from '@/domain/types';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

beforeEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  chatRepository._reset();
  repositories.listings._reset();
});

const DAY = 86_400_000;
const sent = (id: string, patch: Partial<Proposal> = {}): Proposal =>
  ({
    id,
    listingId: 'l-vaskehjelp',
    conversationId: `c-${id}`,
    fromProfileId: 'u-mb',
    toProfileId: 'u-emma',
    price: { amountMinor: 55000, currency: 'NOK' },
    message: 'Vi er to og har bærestropper.',
    status: 'SENT',
    createdAt: new Date().toISOString(),
    ...patch,
  }) as Proposal;

const four = () => [
  sent('p1'),
  sent('p2', { status: 'ACCEPTED', priceKind: 'FIXED', price: { amountMinor: 45000, currency: 'NOK' } }),
  sent('p3', { createdAt: new Date(Date.now() - DAY).toISOString() }),
  sent('p4', { status: 'DECLINED' }),
];

describe('which filter a tilbud is in', () => {
  const now = new Date();
  test('waiting, accepted, and everything that ended', () => {
    expect(sentStatus({ status: 'SENT' }, now)).toEqual({ status: 'pend', group: 'pend' });
    expect(sentStatus({ status: 'REVISION_PENDING' }, now)).toEqual({ status: 'pend', group: 'pend' });
    expect(sentStatus({ status: 'ACCEPTED' }, now)).toEqual({ status: 'acc', group: 'acc' });
    expect(sentStatus({ status: 'WITHDRAWN' }, now)).toEqual({ status: 'wd', group: 'end' });
    expect(sentStatus({ status: 'DECLINED' }, now)).toEqual({ status: 'dec', group: 'end' });
    expect(sentStatus({ status: 'CANCELLED' }, now)).toEqual({ status: 'cancelled', group: 'end' });
  });
  test('an unanswered tilbud past its date has run out', () => {
    expect(sentStatus({ status: 'SENT', expiresAt: new Date(now.getTime() - DAY).toISOString() }, now)).toEqual({ status: 'exp', group: 'end' });
  });
});

describe('Tilbud du har sendt', () => {
  test('lists every tilbud with its status, owner, «ca.» or fixed amount and message; the counts come from the same list', async () => {
    jest.spyOn(apiClient, 'listSentProposals').mockResolvedValue(four());
    await renderWithProviders(<MineTilbudScreen />);
    expect(await screen.findByTestId('sent-row-p1')).toBeTruthy();
    expect(levelOneHeaders()).toHaveLength(1);
    expect(screen.getByText('Tilbud du har gitt på andres oppdrag.')).toBeTruthy();
    const row = within(screen.getByTestId('sent-row-p1'));
    expect(row.getByText('Venter')).toBeTruthy();
    expect(row.getByText(/· ca\. 550 kr$/)).toBeTruthy();
    expect(row.getByText('Vi er to og har bærestropper.')).toBeTruthy();
    expect(within(screen.getByTestId('sent-row-p2')).getByText(/· 450 kr$/)).toBeTruthy();
    expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('sent-filter-pend'));
    expect(screen.getByTestId('sent-row-p1')).toBeTruthy();
    expect(screen.getByTestId('sent-row-p3')).toBeTruthy();
    expect(screen.queryByTestId('sent-row-p2')).toBeNull();
    await fireEvent.press(screen.getByTestId('sent-filter-end'));
    expect(screen.getByTestId('sent-row-p4')).toBeTruthy();
    expect(screen.getByText('Avslått')).toBeTruthy();
    expect(screen.queryByText('Trekk tilbudet')).toBeNull();
  });

  test('an accepted tilbud opens its avtale and the chat', async () => {
    jest.spyOn(apiClient, 'listSentProposals').mockResolvedValue(four());
    await renderWithProviders(<MineTilbudScreen />);
    const row = within(await screen.findByTestId('sent-row-p2'));
    expect(row.getByText('Godtatt')).toBeTruthy();
    await fireEvent.press(row.getByText('Se avtalen'));
    expect(router.push).toHaveBeenCalledWith('/avtale/p2');
    await fireEvent.press(row.getByText('Chat'));
    expect(router.push).toHaveBeenCalledWith('/chat/c-p2');
  });

  test('«Trekk tilbudet» asks first, and only «Trekk tilbudet nå» withdraws it', async () => {
    jest.spyOn(apiClient, 'listSentProposals').mockResolvedValue(four());
    const respond = jest.spyOn(apiClient, 'respondToProposal').mockResolvedValue({} as never);
    await renderWithProviders(<MineTilbudScreen />);
    await fireEvent.press(await screen.findByTestId('withdraw-p1'));
    expect(screen.getByText('Trekke tilbudet?')).toBeTruthy();
    expect(screen.getByText('Du kan ikke angre. Vil du ha jobben, må du sende nytt tilbud.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Avbryt'));
    expect(respond).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('withdraw-p1'));
    await fireEvent.press(screen.getByText('Trekk tilbudet nå'));
    await waitFor(() => expect(respond).toHaveBeenCalledWith('p1', 'WITHDRAW', 'PROPOSER'));
  });

  test('the title opens the oppdrag', async () => {
    jest.spyOn(apiClient, 'listSentProposals').mockResolvedValue([sent('p1')]);
    await renderWithProviders(<MineTilbudScreen />);
    await fireEvent.press(await screen.findByText('Vaskehjelp før visning'));
    expect(router.push).toHaveBeenCalledWith('/oppdrag/l-vaskehjelp');
  });

  test('«Slik fungerer tilbud» explains in an information sheet with ✕ and «Skjønner»', async () => {
    jest.spyOn(apiClient, 'listSentProposals').mockResolvedValue([]);
    await renderWithProviders(<MineTilbudScreen />);
    await fireEvent.press(screen.getByLabelText('Slik fungerer tilbud'));
    expect(await screen.findByText(/Et tilbud gjelder i 14 dager/)).toBeTruthy();
    expect(screen.getAllByLabelText('Lukk').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText('Skjønner'));
  });

  test('empty: «Ingen her» with «Finn oppdrag»', async () => {
    jest.spyOn(apiClient, 'listSentProposals').mockResolvedValue([]);
    await renderWithProviders(<MineTilbudScreen />);
    expect(await screen.findByText('Ingen her')).toBeTruthy();
    await fireEvent.press(screen.getByText('Finn oppdrag'));
    expect(router.push).toHaveBeenCalledWith('/oppdrag-liste');
  });

  test('an error offers «Prøv igjen»', async () => {
    jest.spyOn(apiClient, 'listSentProposals').mockRejectedValue(new Error('nett'));
    await renderWithProviders(<MineTilbudScreen />);
    expect(await screen.findByText('Prøv igjen')).toBeTruthy();
  });
});

test('the payment consent reads as one sentence, with a full stop (copy standards)', () => {
  const nb = jest.requireActual('@/i18n/nb').default;
  expect(nb.tb27.td.ack('Kari')).toBe('Jeg forstår at pris og betaling avtales direkte med Kari.');
});
