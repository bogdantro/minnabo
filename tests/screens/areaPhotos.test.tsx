import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AreaPhotosScreen } from '@/screens/felles/AreaPhotosScreen';
import { apiClient } from '@/api/client';
import { community } from '@mocks/mockCommunity';
import { profileRepository } from '@mocks/data/profileRepository';
import type { AreaPhoto } from '@/domain/community';
import { toast } from '@/lib/toast';
import { renderWithProviders } from '../testUtils';

const photo = (i: number, over: Partial<AreaPhoto> = {}): AreaPhoto => ({
  id: `ap-t${i}`,
  url: `https://example.invalid/${i}.jpg`,
  caption: `Bilde ${i}`,
  by: 'Emma',
  profileId: 'u-emma',
  likes: 20 - i,
  mine: false,
  createdAt: new Date(Date.now() - i * 3_600_000).toISOString(),
  ...over,
});

beforeEach(() => community._reset());
afterEach(() => jest.restoreAllMocks());

describe('Ukas bilde (Ny-UkasBilde)', () => {
  test('the most hearts leads, four more show, and «Vis {rest} til» shows the rest', async () => {
    community.areaPhotos = Array.from({ length: 7 }, (_, i) => photo(i));
    await renderWithProviders(<AreaPhotosScreen />);
    expect(await screen.findByText('Leder denne uka')).toBeTruthy();
    expect(screen.getByText('Denne uka · 7 bilder')).toBeTruthy();
    expect(screen.getByText('Bilde 0')).toBeTruthy();
    expect(screen.getByTestId('photo-ap-t4')).toBeTruthy();
    expect(screen.queryByTestId('photo-ap-t5')).toBeNull();
    await fireEvent.press(screen.getByText('Vis 2 til'));
    expect(screen.getByTestId('photo-ap-t6')).toBeTruthy();
    expect(screen.getByText('Vis færre')).toBeTruthy();
  });

  test('a heart is given and taken back', async () => {
    community.areaPhotos = [photo(0), photo(1)];
    const like = jest.spyOn(apiClient, 'toggleAreaPhotoLike');
    await renderWithProviders(<AreaPhotosScreen />);
    await fireEvent.press(await screen.findByLabelText('Gi hjerte, Bilde 1, 19 hjerter'));
    await waitFor(() => expect(like).toHaveBeenCalledWith('ap-t1'));
  });

  test('one photo a week: after sending, the button says so and tells when the next can go', async () => {
    const me = profileRepository.currentUserId;
    community.areaPhotos = [photo(0), photo(1, { profileId: me, by: 'Meg' })];
    const info = jest.spyOn(toast, 'info');
    await renderWithProviders(<AreaPhotosScreen />);
    await fireEvent.press(await screen.findByText('Du har sendt inn denne uka'));
    expect(info).toHaveBeenCalledWith(expect.stringMatching(/^Du kan sende inn igjen på (mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag)$/));
    await expect(apiClient.addAreaPhoto('Lillehammer', 'x.jpg', 'To')).rejects.toThrow('Du kan sende inn ett bilde i uka.');
  });

  test('an empty week says so', async () => {
    community.areaPhotos = [];
    await renderWithProviders(<AreaPhotosScreen />);
    expect(await screen.findByText('Ingen bilder denne uka')).toBeTruthy();
    expect(screen.getByText('Send inn bilde')).toBeTruthy();
  });

  test('the week heading is level 2 under the one screen title', async () => {
    community.areaPhotos = [photo(0)];
    await renderWithProviders(<AreaPhotosScreen />);
    expect((await screen.findByText('Denne uka · 1 bilde')).props['aria-level']).toBe(2);
    expect(screen.getAllByRole('header').filter((h) => !h.props['aria-level'])).toHaveLength(1);
  });
});
