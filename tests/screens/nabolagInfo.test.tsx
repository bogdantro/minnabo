import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { NabolagInfoScreen } from '@/screens/felles/NabolagInfoScreen';
import { community } from '@mocks/mockCommunity';
import { neighbourhoodStore } from '@mocks/data/neighbourhoodStore';
import { profileRepository } from '@mocks/data/profileRepository';
import { toast } from '@/lib/toast';
import { renderWithProviders } from '../testUtils';

const me = () => profileRepository.currentUserId;
const vingnes = () => neighbourhoodStore.info('Lillehammer', 'Vingnes', me()).id!;

beforeEach(() => {
  neighbourhoodStore._reset();
  neighbourhoodStore.joinById(vingnes(), me());
});
afterEach(() => jest.restoreAllMocks());

describe('Nabolaget (Ny-NabolagInfo)', () => {
  test('shows the member count from the same source as Nabolag, and husregler as numbered lines', async () => {
    const id = vingnes();
    community.rules[id] = 'Hold det vennlig og lokalt.\nDel aldri full adresse.';
    const count = neighbourhoodStore.info('Lillehammer', 'Vingnes', me()).memberCount;
    await renderWithProviders(<NabolagInfoScreen nabolagId={id} />);
    expect(await screen.findByText('Vingnes')).toBeTruthy();
    expect(screen.getAllByText(String(count)).length).toBeGreaterThan(0);
    expect(screen.getByText('naboer med')).toBeTruthy();
    expect(await screen.findByText('Hold det vennlig og lokalt.')).toBeTruthy();
    expect(screen.getByText('Del aldri full adresse.')).toBeTruthy();
    // one screen header (the bar), the sections are level 2
    const levelOne = screen.getAllByRole('header').filter((h) => !h.props['aria-level']);
    expect(levelOne).toHaveLength(1);
  });

  test('«omtrentlig område» explains that the address is never shown', async () => {
    await renderWithProviders(<NabolagInfoScreen nabolagId={vingnes()} />);
    await fireEvent.press(await screen.findByTestId('nabolag-info-area'));
    expect(await screen.findByText(/Vi viser aldri adressen din/)).toBeTruthy();
  });

  test('«Presenter deg» waits for ten letters, saves and says so', async () => {
    const ok = jest.spyOn(toast, 'success');
    await renderWithProviders(<NabolagInfoScreen nabolagId={vingnes()} />);
    expect(await screen.findByText('Ikke synlig ennå')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('nabolag-info-intro'));
    await fireEvent.changeText(await screen.findByTestId('nabolag-info-intro-input'), 'Hei');
    expect(screen.getByTestId('nabolag-info-intro-save').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(screen.getByTestId('nabolag-info-intro-input'), 'Ny i gata, glad i ski.');
    await fireEvent.press(screen.getByTestId('nabolag-info-intro-save'));
    await waitFor(() => expect(ok).toHaveBeenCalledWith('Presentasjonen er lagret', expect.anything()));
    expect(await screen.findByText('Du er presentert')).toBeTruthy();
  });
});
