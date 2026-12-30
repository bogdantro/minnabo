import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { JobbdagScreen } from '@/screens/JobbdagScreen';
import { trustedContacts } from '@/lib/trustedContacts';
import { chatRepository } from '@mocks/data/chatRepository';
import { profileRepository } from '@mocks/data/profileRepository';
import { renderWithProviders } from '../testUtils';

const ME = profileRepository.currentUserId;

beforeEach(async () => {
  chatRepository._reset();
  await AsyncStorage.clear();
  trustedContacts._reset();
});

// p-martin-flytting: Martin's accepted offer on my "Hjelp med flytting" (I am the oppdragsgiver)
const ID = 'p-martin-flytting';

/** Today at a time that's still ahead – the job day. */
const laterToday = () => {
  const d = new Date();
  d.setHours(Math.min(23, d.getHours() + 1), 30, 0, 0);
  return d.toISOString();
};

const openTools = async () => {
  await fireEvent.press(await screen.findByLabelText('Verktøy, Tid, materialer og bilder'));
  expect(await screen.findByText('Arbeidstid')).toBeTruthy();
};

const addTask = async (name: string) => {
  await fireEvent.changeText(await screen.findByLabelText('Ny oppgave'), name);
  await fireEvent.press(screen.getByRole('button', { name: 'Legg til' }));
  return screen.findByRole('checkbox', { name });
};

test('owner: the hero says where things stand, with the other person, the open checklist and the rows', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  expect(await screen.findByText('Venter på Martin')).toBeTruthy();
  expect(screen.getByText('Han har ikke bekreftet ennå.')).toBeTruthy();
  expect(screen.getByLabelText('Status')).toBeTruthy();
  expect(screen.getByLabelText(/^Avtalt, nå/)).toBeTruthy();
  expect(await screen.findByText('Martin Solberg')).toBeTruthy();
  expect(screen.getByText(/^Hjelper · /)).toBeTruthy();
  expect(screen.getByText('Porten er åpen')).toBeTruthy();
  // the checklist is always open
  expect(screen.getByText('Sjekkliste')).toBeTruthy();
  expect(screen.getByLabelText('Ny oppgave')).toBeTruthy();
  expect(screen.getByLabelText('Trygg tur, Del dagen med noen du stoler på')).toBeTruthy();
  expect(screen.getByLabelText('Verktøy, Tid, materialer og bilder')).toBeTruthy();
  await fireEvent.press(screen.getByText('Marker som ferdig'));
  expect(router.push).toHaveBeenCalledWith(`/fullfor/${ID}`);
});

test('on the job day the title reads «Jobbdag · i dag» and back with no history goes to Mine avtaler', async () => {
  chatRepository.patchAgreement(ID, { scheduledAt: laterToday() });
  (router.canGoBack as jest.Mock).mockReturnValueOnce(false);
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  expect(await screen.findByText('Jobbdag · i dag')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Tilbake'));
  expect(router.replace).toHaveBeenCalledWith('/avtaler');
});

test('owner: «Jonas er på vei» marks Avtalt done and På vei as now', async () => {
  chatRepository.patchAgreement(ID, { scheduledAt: laterToday(), helperConfirmedAt: new Date().toISOString(), helperStatus: 'ON_THE_WAY', helperStatusAt: new Date().toISOString() });
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  expect(await screen.findByText('Martin er på vei')).toBeTruthy();
  expect(screen.getByText(/^Framme ca\. kl\. \d\d:\d\d\.$/)).toBeTruthy();
  expect(screen.getByLabelText(/^Avtalt, ferdig/)).toBeTruthy();
  expect(screen.getByLabelText(/^På vei, nå/)).toBeTruthy();
});

test('a quick reply goes to the chat as a message', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  const convId = chatRepository.getProposal(ID)!.conversationId;
  const before = chatRepository.getMessages(convId).length;
  await fireEvent.press(await screen.findByText('Porten er åpen'));
  await waitFor(() => expect(chatRepository.getMessages(convId).length).toBe(before + 1));
  expect(chatRepository.getMessages(convId).at(-1)?.text).toBe('Porten er åpen');
});

test('helper: the button moves the day on – Jeg kommer, Jeg er på vei, Jeg er framme, Jobben er ferdig', async () => {
  chatRepository.patchProposal(ID, { fromProfileId: ME, toProfileId: 'u-martin' });
  chatRepository.patchAgreement(ID, { scheduledAt: laterToday(), cancelledAt: undefined });
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  expect(await screen.findByText(/^Hjelp med flytting hos /)).toBeTruthy();
  expect(screen.getByText(/^Oppdragsgiver/)).toBeTruthy();
  expect(screen.getByText('Kommer 10 min senere')).toBeTruthy();
  expect(screen.queryByText('Marker som ferdig')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Jeg kommer' }));
  await waitFor(() => expect(chatRepository.getAgreement(ID)?.helperConfirmedAt).toBeTruthy());
  expect(await screen.findByText('Klar for jobben?')).toBeTruthy();
  await fireEvent.press(await screen.findByRole('button', { name: 'Jeg er på vei' }));
  await waitFor(() => expect(chatRepository.getAgreement(ID)?.helperStatus).toBe('ON_THE_WAY'));
  expect(await screen.findByText('Du er på vei')).toBeTruthy();
  await fireEvent.press(await screen.findByRole('button', { name: 'Jeg er framme' }));
  // a sheet asks whether to share roughly where you are; its button sends
  expect(await screen.findByText('Si fra at du er framme')).toBeTruthy();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Jeg er framme' }).at(-1)!);
  await waitFor(() => expect(chatRepository.getAgreement(ID)?.helperStatus).toBe('ARRIVED'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Jobben er ferdig' }));
  expect(router.push).toHaveBeenCalledWith(`/fullfor/${ID}`);
});

test('Verktøy: the timer starts and stops, and Start carries on', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await openTools();
  expect(screen.getByText('00:00')).toBeTruthy();
  await fireEvent.press(screen.getByText('Start'));
  await waitFor(() => expect(screen.getByText('Stopp')).toBeTruthy());
  await fireEvent.press(screen.getByText('Stopp'));
  await waitFor(() => expect(screen.getByText('Start')).toBeTruthy());
});

test('⋯ in the top bar opens Verktøy', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await screen.findByText('Venter på Martin');
  await fireEvent.press(screen.getByRole('button', { name: 'Verktøy' }));
  expect(await screen.findByText('Arbeidstid')).toBeTruthy();
});

test('checklist: add a task, tick it, and see the count', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  const task = await addTask('Bære sofaen');
  await fireEvent.press(task);
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Bære sofaen', checked: true })).toBeTruthy());
  expect(screen.getAllByText(/^1 av \d+ gjort$/).length).toBeGreaterThan(0);
});

test('checklist: «Legg til» stays off until two letters, and the field has the «Ferdig» key', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  const field = await screen.findByLabelText('Ny oppgave');
  expect(field.props.returnKeyType).toBe('done');
  expect(field.props.placeholder).toBe('Legg til noe på lista');
  await fireEvent.changeText(field, 'a');
  expect(screen.getByRole('button', { name: 'Legg til' }).props.accessibilityState?.disabled).toBe(true);
  await fireEvent.changeText(field, 'ab');
  expect(screen.getByRole('button', { name: 'Legg til' }).props.accessibilityState?.disabled).toBeFalsy();
});

test('checklist: a long press says who does it or takes it off the list, without ticking it', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  const task = await addTask('Bære sofaen');
  await fireEvent(task, 'longPress');
  expect(await screen.findByRole('radio', { name: 'Felles', checked: true })).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Martin gjør det' }));
  expect(await screen.findByRole('checkbox', { name: 'Bære sofaen, Martin gjør det', checked: false })).toBeTruthy();
  await fireEvent(screen.getByRole('checkbox', { name: 'Bære sofaen, Martin gjør det' }), 'longPress');
  await fireEvent.press(await screen.findByText('Fjern fra lista'));
  await waitFor(() => expect(screen.queryByText('Bære sofaen')).toBeNull());
});

test('materials: add one in Verktøy and see it with who sorts it out and the payment note', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await openTools();
  await fireEvent.press(screen.getByText('Legg til materialer'));
  await fireEvent.press(screen.getAllByText('Legg til').at(-1)!);
  expect(screen.getByText('Skriv hva du legger til')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Hva?'), 'Flyttebokser');
  await fireEvent.changeText(screen.getByLabelText('Beløp, ca. (valgfritt)'), '250');
  await fireEvent.press(screen.getAllByText('Legg til').at(-1)!);
  await waitFor(() => expect(screen.getByText('Flyttebokser')).toBeTruthy());
  expect(screen.getAllByText('ca. 250 kr').length).toBeGreaterThan(0);
  expect(screen.getAllByText(/ kjøper$/).length).toBeGreaterThan(0);
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
});

test('checklist: «Fra oppdraget» adds what the owner ticked, then disappears', async () => {
  const { listings } = jest.requireActual('@mocks/data/seed') as typeof import('@mocks/data/seed');
  const l = listings.find((x) => x.id === 'l-flytting')!;
  l.category = { ...l.category, slug: 'flytting' };
  l.task = { ...l.task!, intake: [{ label: 'Hva skal bæres?', value: 'Møbler, Esker' }] };
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  expect(await screen.findByText('Fra oppdraget')).toBeTruthy();
  await fireEvent.press(screen.getByText('Legg til alle'));
  expect(await screen.findByLabelText('Møbler')).toBeTruthy();
  expect(screen.getByLabelText('Esker')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Fra oppdraget')).toBeNull());
});

test('the new-task field gives way so the add button is never cut off on a small phone (iPhone SE, 2026-11-19)', async () => {
  const { StyleSheet } = jest.requireActual('react-native');
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  const field = await screen.findByLabelText('Ny oppgave');
  expect(StyleSheet.flatten(field.props.style).minWidth).toBe(0);
});

test('Trygg tur: the saved trusted contacts to share with, until when, the way out and 112', async () => {
  trustedContacts.add('Ola Bakken', '900 00 000', 'Familie');
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByLabelText('Trygg tur, Del dagen med noen du stoler på'));
  expect(await screen.findByText('En du stoler på ser hvor du er og når du er ferdig. Vi sier fra hvis du ikke sjekker ut.')).toBeTruthy();
  expect(screen.getByText('Del med')).toBeTruthy();
  expect(screen.getByText('Ola Bakken')).toBeTruthy();
  expect(screen.getByText('Til kl.')).toBeTruthy();
  expect(screen.getByText('Start trygg tur')).toBeTruthy();
  expect(screen.getByText('Akutt fare? Ring 112')).toBeTruthy();
  expect(screen.getByText('Kom ikke hjelperen?')).toBeTruthy();
});

test('Trygg tur with no saved contacts offers «Legg til trygg kontakt»', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByLabelText('Trygg tur, Del dagen med noen du stoler på'));
  await fireEvent.press(await screen.findByText('Legg til trygg kontakt'));
  expect(router.push).toHaveBeenCalledWith('/trygge-kontakter');
});

test('the person row may wrap, so on a narrow screen the buttons go under the name instead of cutting it', async () => {
  await renderWithProviders(<JobbdagScreen proposalId={ID} />);
  const row = await screen.findByTestId('jd-who');
  const flat = (s: unknown) => Object.assign({}, ...[s].flat(Infinity).filter(Boolean));
  expect(flat(row.props.style)).toMatchObject({ flexWrap: 'wrap' });
  // the name block (first child) keeps a real width before anything shrinks it
  const nameBlock = row.children[0] as unknown as { props: { style: unknown } };
  const style = typeof nameBlock.props.style === 'function' ? (nameBlock.props.style as (s: object) => unknown)({ pressed: false }) : nameBlock.props.style;
  expect(flat(style).flexBasis).toBeGreaterThanOrEqual(150);
});
