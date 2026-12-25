/**
 * Voice messages failed on every phone (2026-11-18): React Native's Blob has no arrayBuffer() (only the browser's
 * does, so the web preview worked). The recording is read from the response instead, like photos.
 */
import { supabase } from '@/lib/supabase';
import { uploadVoice } from '@/lib/uploads';

const mockUpload = jest.fn(async () => ({ error: null }));
beforeEach(() => {
  // the shared Supabase mock (jest-setup.ts), with storage that records what was uploaded
  (supabase as unknown as { storage: unknown }).storage = { from: () => ({ upload: mockUpload }) };
});

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
  mockUpload.mockClear();
});

/** A response as on a phone: the bytes come from response.arrayBuffer(); its Blob has no arrayBuffer(). */
function phoneResponse(type: string) {
  const bytes = new Uint8Array([1, 2, 3, 4]).buffer;
  return {
    headers: { get: (h: string) => (h.toLowerCase() === 'content-type' ? type : null) },
    arrayBuffer: async () => bytes,
    blob: async () => ({ type, size: 4 }), // no arrayBuffer() – like React Native
  };
}

test('a recording on a phone uploads, with the type from its file ending', async () => {
  global.fetch = jest.fn(async () => phoneResponse('')) as never;
  const r = await uploadVoice('file:///data/user/0/cache/rec.m4a', 'c-1');
  expect(r.path).toMatch(/^c-1\/\d+-\w+\.m4a$/);
  expect(mockUpload).toHaveBeenCalledWith(r.path, expect.any(ArrayBuffer), { contentType: 'audio/mp4', upsert: true });
});

test('a browser recording (blob: link, no ending) takes its type from the response', async () => {
  global.fetch = jest.fn(async () => phoneResponse('audio/webm;codecs=opus')) as never;
  const r = await uploadVoice('blob:http://localhost/abc', 'c-1');
  expect(r.path).toMatch(/\.webm$/);
  expect(mockUpload).toHaveBeenCalledWith(r.path, expect.any(ArrayBuffer), { contentType: 'audio/webm', upsert: true });
});
