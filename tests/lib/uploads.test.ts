import { validateImage, validateVideo } from '@/lib/uploads';
import { isVideoUri, videoFileType } from '@/lib/media';

test('validateImage rejects a file that is not a picture', () => {
  expect(validateImage({ mimeType: 'application/pdf', fileSize: 100 })).toMatch(/bilde/i);
});

test('validateImage rejects a photo larger than 30 MB', () => {
  expect(validateImage({ mimeType: 'image/jpeg', fileSize: 31 * 1024 * 1024 })).toMatch(/for stort/i);
});

test('validateImage accepts a normal jpeg', () => {
  expect(validateImage({ mimeType: 'image/jpeg', fileSize: 400_000 })).toBeNull();
});

test('every photo format is accepted (they are made JPEG before upload): HEIC, PNG, GIF, WebP, TIFF', () => {
  for (const mimeType of ['image/heic', 'image/heif', 'image/png', 'image/gif', 'image/webp', 'image/tiff', 'image/bmp']) {
    expect(validateImage({ mimeType, fileSize: 2_000_000 })).toBeNull();
  }
});

test('a 12 MB iPhone photo is fine now (it was refused over 8 MB)', () => {
  expect(validateImage({ mimeType: 'image/heic', fileSize: 12 * 1024 * 1024 })).toBeNull();
});

test('validateImage accepts an asset with no metadata', () => {
  expect(validateImage({})).toBeNull();
});

test('a video may be up to a minute and 100 MB', () => {
  expect(validateVideo({ duration: 59_000, fileSize: 80 * 1024 * 1024 })).toBeNull();
  expect(validateVideo({ duration: 60_500, fileSize: 1000 })).toBeNull(); // phones round the length
  expect(validateVideo({ duration: 75_000, fileSize: 1000 })).toMatch(/1 minutt/);
  expect(validateVideo({ duration: 30_000, fileSize: 101 * 1024 * 1024 })).toMatch(/100 MB/);
});

test('a stored file is a video by its ending, query and hash ignored', () => {
  expect(isVideoUri('https://x.supabase.co/storage/v1/object/public/listing-images/u/1-a.mp4')).toBe(true);
  expect(isVideoUri('https://x/1-a.MOV?token=abc')).toBe(true);
  expect(isVideoUri('https://x/1-a.jpg')).toBe(false);
  expect(isVideoUri('https://x/mp4/1-a.jpg#mp4')).toBe(false);
  expect(isVideoUri(null)).toBe(false);
});

test('a picked video keeps .mov as QuickTime, everything else is stored as mp4', () => {
  expect(videoFileType('file:///a/IMG_1.MOV')).toEqual({ contentType: 'video/quicktime', ext: 'mov' });
  expect(videoFileType('file:///a/clip.mp4')).toEqual({ contentType: 'video/mp4', ext: 'mp4' });
  expect(videoFileType('blob:http://localhost/123', 'video/webm')).toEqual({ contentType: 'video/webm', ext: 'webm' });
});
