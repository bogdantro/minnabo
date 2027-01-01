import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { EditProfileScreen } from '@/screens/EditProfileScreen';
import { NotificationsScreen } from '@/screens/NotificationsScreen';
import { CompletionScreen } from '@/screens/CompletionScreen';
import { ReviewScreen } from '@/screens/ReviewScreen';
import { profileRepository } from '@mocks/data/profileRepository';
import { chatRepository } from '@mocks/data/chatRepository';
import { renderWithProviders, levelOneHeaders } from '../testUtils';
import { apiClient } from '@/api/client';

afterEach(() => jest.restoreAllMocks());

test('own profile shows the head, the verification sheet and the reviews sheet', async () => {
  await renderWithProviders(<ProfileScreen />);
  await waitFor(() => expect(screen.getByText('Marius B.')).toBeTruthy());
  expect(screen.getByText('Rediger profil')).toBeTruthy();
  expect(screen.getByText('Privat – bare for deg')).toBeTruthy();

  // the green tick on the avatar lists what was checked, and what is never shown
  await fireEvent.press(screen.getByLabelText('Bekreftet informasjon'));
  expect(await screen.findByText('Navn bekreftet med Vipps')).toBeTruthy();
  expect(screen.getByText('Telefonnummer bekreftet')).toBeTruthy();
  expect(screen.getByText('Vi viser aldri adresse eller fødselsdato.')).toBeTruthy();

  await fireEvent.press(screen.getByText(/^Se alle \d+$/));
  expect(await screen.findByText(/^\d+ vurderinger · ★/)).toBeTruthy();
  expect((await screen.findAllByText(/Ryddig og punktlig/)).length).toBeGreaterThan(0);
});

test('?fane=vurderinger opens the reviews sheet straight away', async () => {
  await renderWithProviders(<ProfileScreen initialTab="rev" />);
  expect(await screen.findByText(/^\d+ vurderinger · ★/, {}, { timeout: 5000 })).toBeTruthy();
});

test('blocking someone from the menu asks first; unblocking asks too', async () => {
  const toggle = jest.spyOn(apiClient, 'toggleBlock');
  await renderWithProviders(<ProfileScreen profileId="u-andreas" />);
  await waitFor(() => expect(screen.getByText('Andreas')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Valg for profilen'));
  await fireEvent.press(await screen.findByText('Blokker Andreas'));
  expect(await screen.findByText('Blokkere Andreas?')).toBeTruthy();
  expect(screen.getByText('Dere kan ikke sende meldinger til hverandre. Andreas får ikke beskjed.')).toBeTruthy();
  expect(toggle).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Blokker'));
  await waitFor(() => expect(toggle).toHaveBeenCalledWith('u-andreas'));
  expect(await screen.findByText('Du har blokkert Andreas.')).toBeTruthy();
  expect(screen.queryByText('Legg til fast')).toBeNull();

  await fireEvent.press(screen.getByText('Opphev'));
  expect(await screen.findByText('Oppheve blokkeringen?')).toBeTruthy();
  expect(screen.getByText('Andreas kan se profilen din og skrive til deg igjen.')).toBeTruthy();
  const buttons = screen.getAllByText('Opphev');
  await fireEvent.press(buttons[buttons.length - 1]);
  await waitFor(() => expect(toggle).toHaveBeenCalledTimes(2));
  expect(await screen.findByText('Legg til fast')).toBeTruthy();
});

test('the review count is the same number in the stats, «Se alle» and the sheet; tabs split by role', async () => {
  await renderWithProviders(<ProfileScreen />);
  await waitFor(() => expect(screen.getByText('Marius B.')).toBeTruthy());
  const statLabel = screen.getByTestId('profile-stat-reviews').props.accessibilityLabel as string;
  const n = statLabel.match(/(\d+) vurdering/)![1];
  expect(screen.getByText(`Se alle ${n}`)).toBeTruthy();
  expect(screen.getAllByText(/^Som hjelper · \d+$/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/^Som oppdragsgiver · \d+$/).length).toBeGreaterThan(0);
  await fireEvent.press(screen.getByTestId('profile-stat-reviews'));
  expect(await screen.findByText(new RegExp(`^${n} vurderinger · ★`))).toBeTruthy();
});

test('the name is the only level-1 header, the sections are level 2; the empty top-bar title is not one', async () => {
  await renderWithProviders(<ProfileScreen profileId="u-andreas" />);
  await waitFor(() => expect(screen.getByText('Andreas')).toBeTruthy());
  const headers = levelOneHeaders();
  expect(headers).toHaveLength(1);
  expect(headers[0].props.children).toBe('Andreas');
  expect(screen.getByRole('header', { name: 'Om Andreas' }).props['aria-level']).toBe(2);
});

test('the numbers open «Alle vurderinger» and «Pålitelighet»; «Merker og takk» is an info sheet with ✕', async () => {
  await renderWithProviders(<ProfileScreen profileId="u-andreas" />);
  await waitFor(() => expect(screen.getByText('Andreas')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('profile-stat-rel'));
  expect(await screen.findByText('Vi teller avtaler som ble gjennomført, avlyst eller der noen ikke møtte opp.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Merker og takk'));
  expect(await screen.findByText(/merker? · \d+ takk fra naboer/)).toBeTruthy();
});

test('"Slik ser andre deg" hides private details and editing', async () => {
  await renderWithProviders(<ProfileScreen />);
  await waitFor(() => expect(screen.getByText('Marius B.')).toBeTruthy());
  await fireEvent.press(screen.getByRole('tab', { name: 'Slik ser andre deg' }));
  expect(screen.getByText('Forhåndsvisning. Private detaljer og innstillinger er skjult.')).toBeTruthy();
  expect(screen.queryByText('Rediger profil')).toBeNull();
  expect(screen.queryByText('Privat – bare for deg')).toBeNull();
  expect(screen.queryByLabelText('Feriemodus')).toBeNull();
  // the same buttons a neighbour sees: «Legg til fast» – no "Be om tilbud" (rule 1)
  expect(screen.getByText('Legg til fast')).toBeTruthy();
  expect(screen.queryByText('Be om tilbud')).toBeNull();
});

test('edit profile hydrates with the current values; save is enabled only when dirty', async () => {
  await renderWithProviders(<EditProfileScreen />);
  await waitFor(() => expect(screen.getByLabelText('Visningsnavn').props.value).toBe('Marius B.'));
  expect(screen.getByText('Bekreftet med Vipps')).toBeTruthy();
  // final 2027: the top-bar pill reads «Lagret» (grey, mute text) until something changes
  expect(screen.getByRole('button', { name: 'Lagret' })).toBeDisabled();

  await fireEvent.changeText(screen.getByLabelText('Om meg'), 'Hjelper gjerne med hagen.');
  expect(screen.getByRole('button', { name: 'Lagre' })).toBeEnabled();
  // Område opens a sheet with every area of the kommune at once (round 11)
  await fireEvent.press(screen.getByLabelText(/^Område: /));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Søre Ål' }));
  expect(screen.getAllByText('Søre Ål, Lillehammer').length).toBeGreaterThan(0);

  await fireEvent.press(screen.getByRole('button', { name: 'Lagre' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Lagret' })).toBeTruthy());
  const me = profileRepository.getProfile(profileRepository.currentUserId);
  expect(me?.presentation).toBe('Hjelper gjerne med hagen.');
  expect(me?.location.place).toBe('Søre Ål');
});

test('the område chips list the nabolag from the database, not a built-in list', async () => {
  await renderWithProviders(<EditProfileScreen />);
  await waitFor(() => expect(screen.getByLabelText('Visningsnavn').props.value).toBe('Marius B.'));
  await fireEvent.press(screen.getByLabelText(/^Område: /));
  // «Vingnes» is a nabolag in the database but was never in the app's own list
  expect(await screen.findByRole('radio', { name: 'Vingnes' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Vingrom' })).toBeTruthy();
});

test('edit profile blocks saving a blank display name', async () => {
  const meId = profileRepository.currentUserId;
  const before = profileRepository.getProfile(meId)?.displayName;
  await renderWithProviders(<EditProfileScreen />);
  await waitFor(() => expect(screen.getByLabelText('Visningsnavn').props.value).toBe('Marius B.'));

  await fireEvent.changeText(screen.getByLabelText('Visningsnavn'), '   ');
  expect(screen.getByText('Skriv inn et visningsnavn')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Lagre' }));
  expect(profileRepository.getProfile(meId)?.displayName).toBe(before);

  // leaving with changes asks first; «Forkast endringene» puts everything back
  await fireEvent.press(screen.getByLabelText('Tilbake'));
  expect(await screen.findByText('Lagre endringene?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Forkast endringene'));
  expect(screen.getByLabelText('Visningsnavn').props.value).toBe('Marius B.');
});

test('with a Vipps name, Rediger profil only offers that name and its short forms', async () => {
  jest
    .spyOn(apiClient, 'getMyAccount')
    .mockResolvedValue({ vipps: true, youth: false, age: 30, birthYear: 1996, fullName: 'Marius Berg', phoneMasked: '' });
  const meId = profileRepository.currentUserId;
  await renderWithProviders(<EditProfileScreen />);
  expect(await screen.findByRole('radio', { name: 'Marius B.', checked: true })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Marius Berg' })).toBeTruthy();
  expect(screen.queryByPlaceholderText('F.eks. Mari H.')).toBeNull();

  await fireEvent.press(screen.getByRole('radio', { name: 'Marius' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Lagre' }));
  await waitFor(() => expect(profileRepository.getProfile(meId)?.displayName).toBe('Marius'));
});

test('an old visningsnavn from before the rule stays selectable until the person picks another', async () => {
  jest
    .spyOn(apiClient, 'getMyAccount')
    .mockResolvedValue({ vipps: true, youth: false, age: 30, birthYear: 1996, fullName: 'Marius Bakken Olsen', phoneMasked: '' });
  await renderWithProviders(<EditProfileScreen />);
  // the saved name «Marius B.» isn't one of «Marius Bakken Olsen», «Marius O.», «Marius»
  expect(await screen.findByRole('radio', { name: 'Marius B.', checked: true })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Marius O.' })).toBeTruthy();
});

test('pausing the profile shows the paused banner and hides own listings', async () => {
  const meId = profileRepository.currentUserId;
  const { repositories } = require('@mocks/data/repositories');
  const before = repositories.listings.list().filter((l: { owner: { id: string } }) => l.owner.id === meId).length;
  expect(before).toBeGreaterThan(0);

  await renderWithProviders(<ProfileScreen />);
  await waitFor(() => expect(screen.getByText('Marius B.')).toBeTruthy());

  await fireEvent.press(screen.getByLabelText('Feriemodus'));

  await waitFor(() => expect(screen.getByText('Feriemodus er på – oppføringene dine er skjult')).toBeTruthy());
  expect(
    repositories.listings.list().filter((l: { owner: { id: string } }) => l.owner.id === meId),
  ).toHaveLength(0);
});

test('"Anbefal" is only offered after an avtale together', async () => {
  chatRepository._reset();
  await renderWithProviders(<ProfileScreen profileId="u-emma" />);
  await waitFor(() => expect(screen.getByText('Emma Larsen')).toBeTruthy());
  await fireEvent.press(screen.getByText(/^Hagearbeid/));
  expect(await screen.findByText('3 naboer anbefaler')).toBeTruthy();
  await new Promise((r) => setTimeout(r, 200));
  expect(screen.queryByLabelText('Anbefal Hagearbeid')).toBeNull();
});

test('endorsing a skill on another profile increments the count', async () => {
  chatRepository._reset();
  chatRepository.respondToProposal('p-emma-klippe', 'ACCEPT', 'RECIPIENT'); // an avtale with Emma
  await renderWithProviders(<ProfileScreen profileId="u-emma" />);
  await waitFor(() => expect(screen.getByText('Emma Larsen')).toBeTruthy());

  // Hagearbeid is seeded with 3 endorsements, none from the current user.
  await fireEvent.press(screen.getByText(/^Hagearbeid/));
  expect(await screen.findByText('3 naboer anbefaler')).toBeTruthy();
  // the button appears once the "completed avtale together" lookup has answered
  await fireEvent.press(await screen.findByLabelText('Anbefal Hagearbeid', {}, { timeout: 5000 }));
  await waitFor(() => expect(screen.getByText('4 naboer anbefaler')).toBeTruthy(), { timeout: 5000 });
});

test('a helper profile shows their portfolio gallery', async () => {
  await renderWithProviders(<ProfileScreen profileId="u-andreas" />);
  await waitFor(() => expect(screen.getByText('Bilder fra jobber')).toBeTruthy());
  await fireEvent.press((await screen.findAllByLabelText(/^Tidligere jobb 2.*Åpne stort$/))[0]);
  // the tile and the viewer's heading
  await waitFor(() => expect(screen.getAllByText('Tidligere jobb 2').length).toBeGreaterThan(0));
});

test('following a helper from their profile adds them to the follow list', async () => {
  const { followStore } = require('@mocks/data/followStore');
  await renderWithProviders(<ProfileScreen profileId="u-andreas" />);
  await waitFor(() => expect(screen.getByText('Andreas')).toBeTruthy());

  expect(followStore.isFollowing('u-andreas')).toBe(false);
  await fireEvent.press(screen.getByText('Legg til fast'));
  await waitFor(() => expect(followStore.isFollowing('u-andreas')).toBe(true));
  expect(await screen.findByText('Fast hjelper')).toBeTruthy();
  // The label flips at once, but the button stays busy until the server answers and ignores a press meanwhile;
  // on a loaded machine the test pressed in that moment and the unfollow never happened.
  await waitFor(() => expect(screen.getByLabelText('Fast hjelper').props.accessibilityState?.busy).toBeFalsy());
  await fireEvent.press(screen.getByText('Fast hjelper'));
  await waitFor(() => expect(followStore.isFollowing('u-andreas')).toBe(false));
});

test('reliability score is computed from completions and no-shows', () => {
  const before = profileRepository.reliabilityFor('u-sara');
  profileRepository.reportNoShow('u-sara');
  const after = profileRepository.reliabilityFor('u-sara');
  expect(after.noShows).toBe(before.noShows + 1);
});

test('notifications list can be marked all read', async () => {
  await renderWithProviders(<NotificationsScreen />);
  await waitFor(() => expect(screen.getByText('Nytt tilbud fra Emma Larsen')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  await fireEvent.press(screen.getByText('Merk alle som lest'));
  await waitFor(() =>
    expect(profileRepository.unreadNotificationCount()).toBe(0),
  );
});

test('the counterpart has confirmed; confirming completes the job and offers the review', async () => {
  // seed: Martin has already confirmed p-martin-flytting
  await renderWithProviders(<CompletionScreen proposalId="p-martin-flytting" />);
  await waitFor(() => expect(screen.getByText('Bekreft at jobben er gjort')).toBeTruthy());
  expect(screen.getByText('Venter på deg')).toBeTruthy();
  // who confirmed loads after the button – wait instead of racing it
  expect(await screen.findByText(/^Bekreftet \d/)).toBeTruthy();
  expect(screen.queryByText('Gi Martin en vurdering')).toBeNull();

  await fireEvent.press(screen.getByText('Bekreft at jobben er gjort'));
  await waitFor(() => expect(screen.getByText('Jobben er fullført')).toBeTruthy());
  expect(screen.getByText('Gi Martin en vurdering')).toBeTruthy();
});

test('"Noe er ikke i orden?" opens «Noe gikk galt» for the oppdragsgiver while it is open', async () => {
  await renderWithProviders(<CompletionScreen proposalId="p-martin-flytting" />);
  await waitFor(() => expect(screen.getByText('Noe er ikke i orden?')).toBeTruthy());
  await fireEvent.press(screen.getByText('Noe er ikke i orden?'));
  expect(router.push).toHaveBeenCalledWith('/uteblitt/ny?avtale=p-martin-flytting');
});

test('submitting a review needs stars, records tags and «Anbefales» as a recommendation, then shows the preview', async () => {
  await renderWithProviders(<ReviewScreen proposalId="p-emma-klippe" />);
  expect(await screen.findByText('Hvordan gikk det?')).toBeTruthy();
  expect(await screen.findByText(/Emma hjalp deg/)).toBeTruthy();
  expect(screen.getByText('Trykk på en stjerne')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('5 stjerner – Fantastisk'));
  expect(screen.getByText('Fantastisk')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Punktlig'));
  await fireEvent.press(screen.getByLabelText('Anbefales'));
  await fireEvent.press(screen.getByText('Send vurdering'));

  await waitFor(() =>
    expect(profileRepository.hasReviewed('p-emma-klippe', profileRepository.currentUserId)).toBe(true),
  );
  const mine = profileRepository
    .reviewsWrittenBy(profileRepository.currentUserId)
    .find((r) => r.agreementProposalId === 'p-emma-klippe');
  expect(mine?.rating).toBe(5);
  expect(mine?.tags).toEqual(expect.arrayContaining(['Punktlig', 'Anbefales']));
  expect(await screen.findByText('Vurdering sendt')).toBeTruthy();
  expect(screen.getByText('Vurderingen vises på profilen til Emma.')).toBeTruthy();
});

test('Rediger profil never fills in a kommune the person did not choose', async () => {
  const real = apiClient.getProfile.bind(apiClient);
  jest.spyOn(apiClient, 'getProfile').mockImplementation(async (id: string) => {
    const p = await real(id);
    return { ...p, location: { ...p.location, municipality: '', place: '' } };
  });
  const update = jest.spyOn(apiClient, 'updateProfile');
  await renderWithProviders(<EditProfileScreen />);
  await fireEvent.changeText(await screen.findByLabelText('Om meg'), 'Hjelper gjerne med hagen.');
  await fireEvent.press(screen.getByRole('button', { name: 'Lagre' }));
  await waitFor(() => expect(update).toHaveBeenCalled());
  expect(update.mock.calls[0][0]).not.toHaveProperty('municipality', 'Lillehammer');
  expect(update.mock.calls[0][0].municipality).toBeUndefined();
});

test('Rediger profil: Om meg stops at 400 characters and the field names equal their labels', async () => {
  await renderWithProviders(<EditProfileScreen />);
  const bio = await screen.findByLabelText('Om meg');
  expect(bio.props.maxLength).toBe(400);
  await fireEvent.press(screen.getByLabelText(/^Hjemmenotater, /));
  expect(await screen.findByLabelText('Hjemmenotater')).toBeTruthy();
  // a phone number in the notes is caught before saving
  await fireEvent.changeText(screen.getByLabelText('Hjemmenotater'), 'Ring 91234567');
  expect(screen.getByText('Ikke skriv telefonnummer her. Del det i chatten.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Ferdig' })).toBeDisabled();
});

test('Rediger profil: the Område sheet lists every area at once and picking one closes it', async () => {
  await renderWithProviders(<EditProfileScreen />);
  await fireEvent.press(await screen.findByLabelText(/^Område: /));
  const radios = await screen.findAllByRole('radio');
  // more than the old 7-row scroll box showed
  expect(radios.length).toBeGreaterThan(7);
  await fireEvent.press(screen.getByRole('radio', { name: 'Vingrom' }));
  expect(await screen.findByText('Vingrom, Lillehammer')).toBeTruthy();
});
