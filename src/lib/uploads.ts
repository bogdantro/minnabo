import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from './supabase';
import { publicUrl } from './storage';
import { UserError, backendError } from './errors';

/** `report-attachments` is private (reporter + admins only); the others are public-read. */
export type UploadBucket = 'avatars' | 'listing-images' | 'chat-attachments' | 'report-attachments' | 'police-certificates';

const MAX_BYTES = 8 * 1024 * 1024;
const OK_MIME = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

type Asset = { mimeType?: string | null; fileSize?: number | null; uri?: string };

/** Returns a Norwegian error string, or null when the asset is acceptable. */
export function validateImage(asset: Asset): string | null {
  const mime = (asset.mimeType ?? '').toLowerCase();
  if (mime && !OK_MIME.includes(mime)) {
    return 'Filen må være et bilde (JPG, PNG eller WEBP).';
  }
  if (asset.fileSize && asset.fileSize > MAX_BYTES) {
    return 'Bildet er for stort. Maks 8 MB.';
  }
  return null;
}

const rand = () => Math.random().toString(36).slice(2, 10);

async function compress(uri: string): Promise<string> {
  const out = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1600 } }], {
    compress: 0.8,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return out.uri;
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

export type PickResult = { path: string; publicUrl: string; localUri?: string; bytes?: number };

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
}): Promise<PickResult | null> {
  const { bucket, folder, source, edit } = opts;

  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new UserError('MinNabo trenger tilgang til kameraet.');
    const r = await ImagePicker.launchCameraAsync({ quality: 0.9, allowsEditing: !!edit });
    if (r.canceled) return null;
    const asset = r.assets[0];
    const err = validateImage(asset);
    if (err) throw new UserError(err);
    return uploadUri(bucket, folder, asset.uri);
  }

  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new UserError('MinNabo trenger tilgang til bildene dine.');
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: !!edit,
  });
  if (r.canceled) return null;
  const asset = r.assets[0];
  const err = validateImage(asset);
  if (err) throw new UserError(err);
  return uploadUri(bucket, folder, asset.uri);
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
}): Promise<PickResult[]> {
  const { bucket, folder, max, onStart } = opts;
  if (max <= 0) return [];
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new UserError('MinNabo trenger tilgang til bildene dine.');
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    orderedSelection: true,
  });
  if (r.canceled) return [];
  const assets = r.assets.slice(0, max);
  const ok = assets.filter((a) => validateImage(a) == null);
  if (!ok.length) throw new UserError(validateImage(assets[0]) ?? 'Kunne ikke bruke bildene.');
  onStart?.(ok.length);
  return Promise.all(ok.map((a) => uploadUri(bucket, folder, a.uri)));
}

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

/** Up to 15 seconds of video for the chat (0109). */
export const MAX_VIDEO_MS = 15 * 1000;
/** A phone video of 15 s is well under this. */
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;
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

/** «Video» in the chat: pick or film up to 15 seconds, upload to the private chat bucket. Null when cancelled. */
export async function pickAndUploadVideo(folder: string, source: 'camera' | 'library'): Promise<PickResult | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new UserError(source === 'camera' ? 'MinNabo trenger tilgang til kameraet.' : 'MinNabo trenger tilgang til bildene dine.');
  const opts = { mediaTypes: ['videos'] as ImagePicker.MediaType[], videoMaxDuration: MAX_VIDEO_MS / 1000, quality: 0.7 };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled) return null;
  const asset = r.assets[0];
  // `duration` is in milliseconds; a little slack for how phones round
  if (asset.duration && asset.duration > MAX_VIDEO_MS + 900) throw new UserError('Videoen kan være inntil 15 sekunder.');
  const ending = (/\.([a-z0-9]+)(?:\?|$)/i.exec(asset.uri)?.[1] ?? 'mp4').toLowerCase();
  return uploadChatFile(asset.uri, folder, ending === 'mov' ? 'video/quicktime' : 'video/mp4', ending === 'mov' ? 'mov' : 'mp4', MAX_VIDEO_BYTES, 'Videoen er for stor.');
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
