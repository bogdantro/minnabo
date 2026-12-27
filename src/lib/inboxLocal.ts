import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Two Meldinger choices the backend has no column for yet, kept on this device (like mutedConversations):
 *  - «Merk som ulest»: the row shows as unread until the chat is opened again;
 *  - «Slett samtalen – Bare for deg»: the row is hidden until a newer message arrives.
 * Both are listed in docs/LEFT_OUT.md: they need a column on conversation_participants to follow the person
 * to another phone.
 */
const KEY = 'minnabo.inboxLocal.v1';

type State = { unread: string[]; hidden: Record<string, string> };

let state: State = { unread: [], hidden: {} };
let hydrated = false;
const listeners = new Set<() => void>();

function save(next: State) {
  state = next;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);
  listeners.forEach((l) => l());
}

async function hydrate() {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) state = { unread: [], hidden: {}, ...(JSON.parse(raw) as Partial<State>) };
  } catch {
    // a broken value is the same as nothing saved
  }
  listeners.forEach((l) => l());
}

export const inboxLocal = {
  setUnread(id: string, on: boolean) {
    const unread = state.unread.filter((x) => x !== id);
    save({ ...state, unread: on ? [...unread, id] : unread });
  },
  /** Hide a conversation whose newest message is `lastMessageAt`; a newer message shows it again. */
  hide(id: string, lastMessageAt: string) {
    save({ ...state, hidden: { ...state.hidden, [id]: lastMessageAt } });
  },
  unhide(id: string) {
    const hidden = { ...state.hidden };
    delete hidden[id];
    save({ ...state, hidden });
  },
  _reset() {
    state = { unread: [], hidden: {} };
    hydrated = false;
    listeners.forEach((l) => l());
  },
};

export function useInboxLocal() {
  const [snap, setSnap] = useState(state);
  useEffect(() => {
    void hydrate();
    const sync = () => setSnap(state);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return {
    markedUnread: (id: string) => snap.unread.includes(id),
    /** hidden, and nothing new has come since */
    isHidden: (id: string, lastMessageAt: string) => !!snap.hidden[id] && Date.parse(lastMessageAt) <= Date.parse(snap.hidden[id]),
  };
}
