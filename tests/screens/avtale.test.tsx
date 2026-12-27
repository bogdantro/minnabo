import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AvtaleSammendragScreen } from '@/screens/AvtaleSammendragScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { repositories } from '@mocks/data/repositories';
import { renderWithProviders } from '../testUtils';

beforeEach(() => {
  chatRepository._reset();
  repositories.listings._reset();
});

// p-martin-flytting: Martin's accepted offer on my "Hjelp med flytting"
const ID = 'p-martin-flytting';

test('shows a calm confirmation with one summary card, the quick actions and «Åpne chat»', async () => {
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  expect(await screen.findByText('Avtalen er klar')).toBeTruthy();
  expect(await screen.findByText(/^Martin hjelper deg /)).toBeTruthy();
  expect(screen.getByText(/^Låst avtale · /)).toBeTruthy();
  expect(await screen.findByText('Martin Solberg')).toBeTruthy();
  expect(screen.getByText('Hjelper')).toBeTruthy();
  expect(screen.getByText('Adresse i chat')).toBeTruthy();
  expect(screen.getByText('1 500 kr')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Trygg kontakt' })).toBeTruthy();
  expect(screen.getByText('Åpne chat')).toBeTruthy();
  await fireEvent.press(screen.getByText('Jobbdagen'));
  expect(router.push).toHaveBeenCalledWith(`/jobbdag/${ID}`);
});

test('Avlys avtalen in «Mer» cancels the agreement with a reason', async () => {
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  await screen.findByText('Avtalen er klar');
  await fireEvent.press(screen.getAllByLabelText('Mer').at(-1)!);
  await fireEvent.press(await screen.findByText('Avlys avtalen'));
  expect(await screen.findByText('Avlyse avtalen?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Været'));
  await fireEvent.press(screen.getByText('Avlys'));
  await waitFor(() => expect(chatRepository.getProposal(ID)?.status).toBe('CANCELLED'));
  expect(chatRepository.getAgreement(ID)?.cancelReason).toBe('Været');
  expect(await screen.findByText('Avtalen er avlyst')).toBeTruthy();
  expect(screen.getByText(/^Avlyst .* · været$/)).toBeTruthy();
  // a cancelled avtale has no quick actions and no way to move it
  expect(screen.queryByText('Jobbdagen')).toBeNull();
  await fireEvent.press(screen.getByText('Se andre tilbud'));
  expect(router.replace).toHaveBeenCalledWith(`/tilbud?oppdrag=${chatRepository.getProposal(ID)!.listingId}`);
});

test('«Mer» offers Gjør avtalen fast, PDF and help, and says changes go through the chat', async () => {
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  await screen.findByText('Avtalen er klar');
  await fireEvent.press(screen.getAllByLabelText('Flere valg')[0]);
  expect(await screen.findByText('Foreslå nytt tidspunkt')).toBeTruthy();
  expect(screen.getByText('Lagre som PDF')).toBeTruthy();
  expect(screen.getByText('Hjelp med avtalen')).toBeTruthy();
  expect(screen.getByText('Endringer må avtales på nytt i chatten.')).toBeTruthy();
});

test('a finished job says «Jobben er gjort» and asks for a review', async () => {
  repositories.listings.setStatus(chatRepository.getProposal(ID)!.listingId, 'COMPLETED');
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  expect(await screen.findByText('Jobben er gjort')).toBeTruthy();
  expect(await screen.findByText(/^Martin hjalp deg /)).toBeTruthy();
  await fireEvent.press(screen.getByText('Gi vurdering'));
  expect(router.push).toHaveBeenCalledWith(`/vurder/${ID}`);
});
