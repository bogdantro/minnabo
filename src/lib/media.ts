/**
 * Photos and videos share the same lists (listing images, oppslag photos, review photos …): a stored file is a
 * video when its name ends in a video extension. Uploads give videos their real extension (src/lib/uploads.ts),
 * photos are always made .jpg, so the name is enough – no extra column anywhere.
 */

/** Up to a minute of video wherever photos can be added (decided 2026-12-31). */
export const MAX_VIDEO_MS = 60 * 1000;
/** A minute of phone video, already shrunk by the picker, fits well under this. Same limit on the buckets (0190). */
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|3gp)$/i;

/** 'https://…/a/123.mp4?token=x' -> true; '…/123.jpg' -> false. Query and hash are ignored. */
export function isVideoUri(uri: string | null | undefined): boolean {
  if (!uri) return false;
  const bare = uri.split(/[?#]/)[0];
  return VIDEO_EXT.test(bare);
}

/** The content type and file ending to store a picked video with: .mov stays QuickTime, everything else mp4. */
export function videoFileType(uri: string, mimeType?: string | null): { contentType: string; ext: string } {
  const ending = (uri.split(/[?#]/)[0].split('.').pop() ?? '').toLowerCase();
  if (ending === 'mov' || mimeType === 'video/quicktime') return { contentType: 'video/quicktime', ext: 'mov' };
  if (ending === 'webm' || mimeType === 'video/webm') return { contentType: 'video/webm', ext: 'webm' };
  return { contentType: 'video/mp4', ext: 'mp4' };
}
