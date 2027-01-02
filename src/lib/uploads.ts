import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from './supabase';
import { publicUrl } from './storage';
import { UserError, backendError } from './errors';
import { MAX_VIDEO_BYTES, MAX_VIDEO_MS, videoFileType } from './media';
import nb from '@/i18n/nb';

/** `report-attachments` is private (reporter + admins only); the others are public-read. */
export type UploadBucket = 'avatars' | 'listing-images' | 'chat-attachments' | 'report-attachments' | 'police-certificates';

/** The picked file before it is shrunk: a 48 MP iPhone photo or a big PNG can be this large. */
const MAX_BYTES = 30 * 1024 * 1024;

type Asset = { mimeType?: string | null; fileSize?: number | null; uri?: string; duration?: number | null; type?: string | null };

/**
 * Any picture format (HEIC, PNG, GIF, WebP, TIFF …) is fine: every photo is made a JPEG before upload, so it shows
 * on every phone and browser (decided 2026-12-31). Returns a Norwegian error string, or null when it can be used.
 */
export function validateImage(asset: Asset): string | null {
  const mime = (asset.mimeType ?? '').toLowerCase();
  if (mime && !mime.startsWith('image/')) return nb.media.notImage;
  if (asset.fileSize && asset.fileSize > MAX_BYTES) return nb.media.photoTooBig;
  return null;
}

/** Up to a minute and 100 MB. `duration` is in milliseconds; a little slack for how phones round it. */
export function validateVideo(asset: Asset): string | null {
  if (asset.duration && asset.duration > MAX_VIDEO_MS + 900) return nb.media.tooLong;
  if (asset.fileSize && asset.fileSize > MAX_VIDEO_BYTES) return nb.media.tooBig;
  return null;
}

const isVideoAsset = (a: Asset) => a.type === 'video' || (a.mimeType ?? '').startsWith('video/');

const rand = () => Math.random().toString(36).slice(2, 10);

async function compress(uri: string): Promise<string> {
  try {
    const out = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1600 } }], {
      compress: 0.8,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    return out.uri;
  } catch {
    // a format this device can't open (e.g. HEIC in a browser): say so instead of a technical error
    throw new UserError(nb.media.cantRead);
  }
}

/** A video is stored as it is (the picker has already shrunk it), under its own ending: .mp4 / .mov / .webm. */
async function uploadVideo(bucket: UploadBucket, folder: string, asset: Asset & { uri: string }): Promise<PickResult> {
  const err = validateVideo(asset);
  if (err) throw new UserError(err);
  const { contentType, ext } = videoFileType(asset.uri, asset.mimeType);
  const res = await fetch(asset.uri);
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength > MAX_VIDEO_BYTES) throw new UserError(nb.media.tooBig);
  const path = `${folder}/${Date.now()}-${rand()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType, upsert: true });
  if (error) throw backendError(error);
  const open = bucket === 'avatars' || bucket === 'listing-images';
  return { path, publicUrl: open ? publicUrl(bucket, path)! : '', localUri: asset.uri, bytes: bytes.byteLength, video: true };
}

/** One picked file, photo or video. */
async function uploadAsset(bucket: UploadBucket, folder: string, asset: Asset & { uri: string }): Promise<PickResult> {
  if (isVideoAsset(asset)) return uploadVideo(bucket, folder, asset);
  const err = validateImage(asset);
  if (err) throw new UserError(err);
  return uploadUri(bucket, folder, asset.uri);
}

/** Picker settings: photos only, or photos and up to a minute of video at a size that uploads in reasonable time. */
function pickerMedia(video: boolean | undefined) {
  if (!video) return { mediaTypes: ['images'] as ImagePicker.MediaType[] };
  return {
    mediaTypes: ['images', 'videos'] as ImagePicker.MediaType[],
    videoMaxDuration: MAX_VIDEO_MS / 1000,
    videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
  };
}

async function uploadUri(
  bucket: UploadBucket,
  folder: string,
  uri: string,
): Promise<PickResult> {
  const compressed = await compress(uri);
  const res = await fetch(compressed);
  const bytes = await res.arrayBuffer();
  const path = `${folder}/${Date.now()}-${rand()}.jpg`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
  if (error) throw backendError(error);
  return {
    path,
    // private buckets have no public link (chat photos are shown through signed links)
    publicUrl: bucket === 'report-attachments' || bucket === 'chat-attachments' || bucket === 'police-certificates' ? '' : publicUrl(bucket, path)!,
    localUri: compressed,
    bytes: bytes.byteLength,
  };
}

/** `publicUrl` is empty for the private buckets; `localUri` / `bytes` describe the uploaded file. */
/** A file made in the app (a covered photo): the same compression and storage as a picked one. */
export const uploadCaptured = (bucket: UploadBucket, folder: string, uri: string): Promise<PickResult> => uploadUri(bucket, folder, uri);

/** `video` is set when the file is a video (its path ends in .mp4 / .mov / .webm). */
export type PickResult = { path: string; publicUrl: string; localUri?: string; bytes?: number; video?: boolean };

/**
 * Ask for permission, open the camera or library, validate + compress, and
 * upload to Storage under `{folder}/…`. Returns null if the user cancels.
 * Throws with a Norwegian message on a real failure.
 */
export async function pickAndUpload(opts: {
  bucket: UploadBucket;
  folder: string;
  source: 'camera' | 'library';
  /** let the person crop before it is uploaded («Bilde med beskjæring», 0109) */
  edit?: boolean;
  /** videos too, up to a minute (everywhere but profile pictures and documents, 2026-12-31) */
  video?: boolean;
}): Promise<PickResult | null> {
  const { bucket, folder, source, edit, video } = opts;

  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new UserError('MinNabo trenger tilgang til kameraet.');
    const r = await ImagePicker.launchCameraAsync({ quality: 0.9, allowsEditing: !!edit, ...pickerMedia(video) });
    if (r.canceled) return null;
    return uploadAsset(bucket, folder, r.assets[0]);
  }

  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new UserError('MinNabo trenger tilgang til bildene dine.');
  const r = await ImagePicker.launchImageLibraryAsync({
    ...pickerMedia(video),
    quality: 0.9,
    allowsEditing: !!edit,
  });
  if (r.canceled) return null;
  return uploadAsset(bucket, folder, r.assets[0]);
}

/**
 * Pick several images at once from the library (up to `max`), validate, and
 * upload them in parallel. `onStart(n)` reports how many are uploading so the
 * UI can show placeholders. Invalid files are skipped with an error if none are left.
 */
export async function pickAndUploadMany(opts: {
  bucket: UploadBucket;
  folder: string;
  max: number;
  onStart?: (n: number) => void;
  /** videos too, up to a minute each */
  video?: boolean;
}): Promise<PickResult[]> {
  const { bucket, folder, max, onStart, video } = opts;
  if (max <= 0) return [];
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new UserError('MinNabo trenger tilgang til bildene dine.');
  const r = await ImagePicker.launchImageLibraryAsync({
    ...pickerMedia(video),
    quality: 0.9,
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    orderedSelection: true,
  });
  if (r.canceled) return [];
  const assets = r.assets.slice(0, max);
  const problem = (a: Asset) => (isVideoAsset(a) ? validateVideo(a) : validateImage(a));
  const ok = assets.filter((a) => problem(a) == null);
  if (!ok.length) throw new UserError(problem(assets[0]) ?? 'Kunne ikke bruke bildene.');
  onStart?.(ok.length);
  return Promise.all(ok.map((a) => uploadAsset(bucket, folder, a)));
}

/** A photo or video picked on the phone but not uploaded yet (the chat shows it first, to crop or remove). */
export type PickedMedia = Asset & { uri: string; video: boolean; width?: number; height?: number };

/**
 * Take a photo or pick up to `max` from the library, checked but not uploaded: the chat shows them first so they
 * can be cropped or removed before «Send». Returns [] if the person cancels. `video` lets the library give videos too.
 */
export async function pickMedia(opts: { source: 'camera' | 'library'; max: number; video?: boolean }): Promise<PickedMedia[]> {
  const { source, max, video } = opts;
  if (max <= 0) return [];
  let r: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new UserError('MinNabo trenger tilgang til kameraet.');
    r = await ImagePicker.launchCameraAsync({ quality: 0.9, mediaTypes: ['images'] });
  } else {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new UserError('MinNabo trenger tilgang til bildene dine.');
    r = await ImagePicker.launchImageLibraryAsync({ ...pickerMedia(video), quality: 0.9, allowsMultipleSelection: max > 1, selectionLimit: max, orderedSelection: true });
  }
  if (r.canceled) return [];
  const assets = r.assets.slice(0, max);
  const problem = (a: Asset) => (isVideoAsset(a) ? validateVideo(a) : validateImage(a));
  const ok = assets.filter((a) => problem(a) == null);
  if (!ok.length) throw new UserError(problem(assets[0]) ?? 'Kunne ikke bruke bildene.');
  return ok.map((a) => ({ ...a, video: isVideoAsset(a) }));
}

/** Upload one file from pickMedia (after any cropping): a photo is shrunk to JPEG, a video is stored as it is. */
export const uploadPicked = (bucket: UploadBucket, folder: string, media: PickedMedia): Promise<PickResult> => uploadAsset(bucket, folder, media);

/** Sound formats a recording can come out as: m4a on phones, webm in a browser. */
const AUDIO_TYPES: Record<string, string> = { m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', webm: 'audio/webm', caf: 'audio/x-caf' };

/** A voice clip larger than this is not a 2-minute talemelding. */
const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Upload a finished recording to the private chat-attachments bucket under `{folder}/…`.
 * The file type is read from the recording's own ending ("…/rec.m4a" → audio/mp4).
 */
export async function uploadVoice(uri: string, folder: string): Promise<PickResult> {
  const res = await fetch(uri);
  const ext = (/\.([a-z0-9]+)(?:\?|$)/i.exec(uri)?.[1] ?? '').toLowerCase();
  // a browser recording is a blob: link without an ending – the response's own type says what it is
  const given = res.headers?.get('content-type') ?? '';
  const type = AUDIO_TYPES[ext] ?? (given.startsWith('audio/') ? given.split(';')[0] : 'audio/mp4');
  const ending = Object.entries(AUDIO_TYPES).find(([, t]) => t === type)?.[0] ?? 'm4a';
  // the bytes from the response, like photos: React Native's Blob has no arrayBuffer(), so every voice message
  // failed on a phone while the web preview worked (2026-11-18)
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength > MAX_AUDIO_BYTES) throw new UserError('Talemeldingen er for lang.');
  const path = `${folder}/${Date.now()}-${rand()}.${ending}`;
  const { error } = await supabase.storage.from('chat-attachments').upload(path, bytes, { contentType: type, upsert: true });
  if (error) throw backendError(error);
  return { path, publicUrl: '', localUri: uri, bytes: bytes.byteLength };
}

/** A PDF in the chat, e.g. a quote from a business. */
const MAX_PDF_BYTES = 10 * 1024 * 1024;

async function uploadChatFile(uri: string, folder: string, contentType: string, ending: string, maxBytes: number, tooBig: string): Promise<PickResult> {
  const res = await fetch(uri);
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength > maxBytes) throw new UserError(tooBig);
  const path = `${folder}/${Date.now()}-${rand()}.${ending}`;
  const { error } = await supabase.storage.from('chat-attachments').upload(path, bytes, { contentType, upsert: true });
  if (error) throw backendError(error);
  return { path, publicUrl: '', localUri: uri, bytes: bytes.byteLength };
}

/** «Video» in the chat: pick or film up to a minute (was 15 s), upload to the private chat bucket. Null when cancelled. */
export async function pickAndUploadVideo(folder: string, source: 'camera' | 'library'): Promise<PickResult | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new UserError(source === 'camera' ? 'MinNabo trenger tilgang til kameraet.' : 'MinNabo trenger tilgang til bildene dine.');
  const opts = { mediaTypes: ['videos'] as ImagePicker.MediaType[], videoMaxDuration: MAX_VIDEO_MS / 1000, videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium, quality: 0.7 };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled) return null;
  const asset = r.assets[0];
  // `duration` is in milliseconds; a little slack for how phones round
  const err = validateVideo(asset);
  if (err) throw new UserError(err);
  const { contentType, ext } = videoFileType(asset.uri, asset.mimeType);
  return uploadChatFile(asset.uri, folder, contentType, ext, MAX_VIDEO_BYTES, nb.media.tooBig);
}

/** «PDF» in the chat. Null when cancelled. */
export async function pickAndUploadPdf(folder: string): Promise<(PickResult & { name: string }) | null> {
  const DocumentPicker = await import('expo-document-picker');
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  if (r.canceled) return null;
  const asset = r.assets[0];
  const name = asset.name || 'dokument.pdf';
  if (!/\.pdf$/i.test(name) && asset.mimeType !== 'application/pdf') throw new UserError('Bare PDF-filer kan sendes.');
  if (asset.size && asset.size > MAX_PDF_BYTES) throw new UserError('Filen kan være inntil 10 MB.');
  const up = await uploadChatFile(asset.uri, folder, 'application/pdf', 'pdf', MAX_PDF_BYTES, 'Filen kan være inntil 10 MB.');
  return { ...up, name: /\.pdf$/i.test(name) ? name : `${name}.pdf` };
}
