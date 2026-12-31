-- 0190: Videos wherever photos can be added (decided 2026-12-31)
--
-- Oppdrag, «Tilbyr hjelp», oppslag, reviews, Ukas bilde, Utlån, projects, the portfolio and Jobbdagen all keep their
-- pictures in the `listing-images` bucket, and the chat in `chat-attachments`. Both now take up to a minute of
-- video, 100 MB at most – the same limits as the app (src/lib/media.ts). A video is stored under its own ending
-- (.mp4 / .mov / .webm), so the existing image lists hold videos as they are: no new column, and every count
-- («up to 6 photos», «one Ukas bilde a week») counts a video as one picture.
--
-- Photos are still made JPEG in the app before upload (HEIC, PNG, GIF … all become .jpg), so the photo types stay
-- as they were. Profile pictures (`avatars`) and reports stay photos only.
--
-- NB: Supabase also has a project-wide upload limit (Storage → Settings, 50 MB on the free plan). It must be at
-- least 100 MB for the larger videos to go through – see docs/APPLY_MIGRATIONS_2027.md.

update storage.buckets
   set file_size_limit = 100 * 1024 * 1024,  -- 100 MB, the video limit
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp',
                                  'video/mp4', 'video/quicktime', 'video/webm']
 where id = 'listing-images';

update storage.buckets
   set file_size_limit = 100 * 1024 * 1024,  -- 100 MB, the video limit (was 40 MB for 15 s)
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'audio/*',
                                  'video/mp4', 'video/quicktime', 'video/webm', 'application/pdf']
 where id = 'chat-attachments';
