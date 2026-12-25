/**
 * «Fest melding» failed on every phone (2026-11-18): the app wrote `pinned` straight into messages, which has no
 * update rule. It goes through the server function set_pinned_message (0113) now, like editing a message.
 */
import { supabase } from '@/lib/supabase';
import { SupabaseApiClient } from '@/api/supabaseClient';

test('pinning calls set_pinned_message and never updates messages directly', async () => {
  const rpc = supabase.rpc as jest.Mock;
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  const from = supabase.from as jest.Mock;
  const updates: string[] = [];
  from.mockImplementation((t: string) => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit', 'in', 'is', 'maybeSingle']) b[m] = () => b;
    b.update = () => {
      updates.push(t);
      return b;
    };
    b.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
    return b;
  });
  const client = new SupabaseApiClient();
  await client.setPinnedMessage('c1', 'm1').catch(() => undefined);
  expect(rpc).toHaveBeenCalledWith('set_pinned_message', { p_conversation: 'c1', p_message: 'm1' });
  expect(updates).toEqual([]);
});

test('unpinning sends null', async () => {
  const rpc = supabase.rpc as jest.Mock;
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  const client = new SupabaseApiClient();
  await client.setPinnedMessage('c1', null).catch(() => undefined);
  expect(rpc).toHaveBeenCalledWith('set_pinned_message', { p_conversation: 'c1', p_message: null });
});
