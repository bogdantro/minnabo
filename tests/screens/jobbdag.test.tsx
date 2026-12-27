import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { JobbdagScreen } from '@/screens/JobbdagScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { renderWithProviders } from '../testUtils';

beforeEach(() => chatRepository._reset());

// p-martin-flytting: Martin's accepted offer on my "Hjelp med flytting" (I am the oppdragsgiver)
const ID = 'p-martin-flytting';

const openTools = async () => {
  await fireEvent.press(await screen.findByText('Verktøy'));
  expect(await screen.findByText('Arbeidstid')).toBeTruthy();
};

test('shows where things stand, the other person and the folded checklist', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  expect(await screen.findByText('Venter på Martin')).toBeTruthy();
  expect(screen.getByLabelText(/^Status: /)).toBeTruthy();
  expect(await screen.findByText('Martin Solberg')).toBeTruthy();
  expect(screen.getByText('Porten er åpen')).toBeTruthy();
  expect(screen.getByText('Sjekkliste')).toBeTruthy();
  expect(screen.getByText('Trygg tur')).toBeTruthy();
  await fireEvent.press(screen.getByText('Marker som ferdig'));
  expect(router.push).toHaveBeenCalledWith(`/fullfor/${ID}`);
});

test('a quick reply goes to the chat as a message', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  const convId = chatRepository.getProposal(ID)!.conversationId;
  const before = chatRepository.getMessages(convId).length;
  await fireEvent.press(await screen.findByText('Porten er åpen'));
  await waitFor(() => expect(chatRepository.getMessages(convId).length).toBe(before + 1));
  expect(chatRepository.getMessages(convId).at(-1)?.text).toBe('Porten er åpen');
});

test('Verktøy: the timer starts and pauses', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await openTools();
  expect(screen.getByText('Ikke startet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Start'));
  await waitFor(() => expect(screen.getByText('Tar tiden')).toBeTruthy());
  await fireEvent.press(screen.getByText('Pause'));
  await waitFor(() => expect(screen.getAllByText('Pause').length).toBe(2));
  expect(screen.getByText('Fortsett')).toBeTruthy();
});

test('checklist: open it, add a task, tick it, and see the count', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByText('Sjekkliste'));
  await fireEvent.changeText(screen.getByLabelText('Ny oppgave'), 'Bære sofaen');
  await fireEvent.press(screen.getByLabelText('Legg til oppgave'));
  const task = await screen.findByLabelText('Bære sofaen');
  await fireEvent.press(task);
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Bære sofaen', checked: true })).toBeTruthy());
  expect(screen.getAllByText(/^1 av \d+ gjort$/).length).toBeGreaterThan(0);
});

test('checklist: who does it is its own button next to the task, never inside it', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByText('Sjekkliste'));
  await fireEvent.changeText(screen.getByLabelText('Ny oppgave'), 'Bære sofaen');
  await fireEvent.press(screen.getByLabelText('Legg til oppgave'));
  await screen.findByLabelText('Bære sofaen');
  await fireEvent.press(screen.getByLabelText(/^Hvem gjør det: Felles/));
  expect(await screen.findByLabelText(/^Hvem gjør det: /)).toBeTruthy();
  // the task is still not ticked
  expect(screen.getByRole('checkbox', { name: 'Bære sofaen', checked: false })).toBeTruthy();
});

test('materials: add one in Verktøy and see the sum, with the payment note', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await openTools();
  await fireEvent.press(screen.getByText('Materialer'));
  await fireEvent.press(screen.getByText('Legg til'));
  await fireEvent.press(screen.getAllByText('Legg til').at(-1)!);
  expect(screen.getByText('Skriv hva du legger til')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Hva?'), 'Flyttebokser');
  await fireEvent.changeText(screen.getByLabelText('Beløp, ca. (valgfritt)'), '250');
  await fireEvent.press(screen.getAllByText('Legg til').at(-1)!);
  await waitFor(() => expect(screen.getByText('Flyttebokser')).toBeTruthy());
  expect(screen.getAllByText('ca. 250 kr').length).toBeGreaterThan(0);
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
});

test('checklist: «Fra oppdraget» adds what the owner ticked, then disappears', async () => {
  const { listings } = jest.requireActual('@mocks/data/seed') as typeof import('@mocks/data/seed');
  const l = listings.find((x) => x.id === 'l-flytting')!;
  l.category = { ...l.category, slug: 'flytting' };
  l.task = { ...l.task!, intake: [{ label: 'Hva skal bæres?', value: 'Møbler, Esker' }] };
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByText('Sjekkliste'));
  expect(await screen.findByText('Fra oppdraget')).toBeTruthy();
  await fireEvent.press(screen.getByText('Legg til alle'));
  expect(await screen.findByLabelText('Møbler')).toBeTruthy();
  expect(screen.getByLabelText('Esker')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Fra oppdraget')).toBeNull());
});

test('the new-task field gives way so the add button is never cut off on a small phone (iPhone SE, 2026-11-19)', async () => {
  const { StyleSheet } = jest.requireActual('react-native');
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByText('Sjekkliste'));
  const field = await screen.findByLabelText('Ny oppgave');
  expect(StyleSheet.flatten(field.props.style).minWidth).toBe(0);
});

test('Trygg tur sheet has the way out and 112', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByText('Trygg tur'));
  expect(await screen.findByText('Akutt fare? Ring 112')).toBeTruthy();
  expect(screen.getByText('Kontaktene dine får SMS med hvem du møter, område og når du er ferdig.')).toBeTruthy();
});
