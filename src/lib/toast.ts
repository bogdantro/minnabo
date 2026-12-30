import { useEffect } from 'react';
import type { IconName } from '@/components/ui/Icon';
import { haptics } from './haptics';

export type ToastKind = 'success' | 'error' | 'info';
export type ToastAction = { label: string; onPress: () => void };
export type ToastItem = {
  id: number;
  kind: ToastKind;
  text: string;
  /** Icon in the lime circle; defaults per kind. */
  icon?: IconName;
  /** Right-hand action, e.g. "Angre". */
  action?: ToastAction;
  /** Distance from the bottom edge (above the home indicator) for this one toast; wins over `useToastOffset`. */
  bottom?: number;
};

type Listener = (t: ToastItem) => void;

let seq = 0;
const listeners = new Set<Listener>();

type Extra = { icon?: IconName; action?: ToastAction; bottom?: number };

function push(kind: ToastKind, text: string, extra?: Extra) {
  const item: ToastItem = { id: ++seq, kind, text, ...extra };
  listeners.forEach((l) => l(item));
}

/** Imperative toast API. `<ToastHost/>` (mounted at the app root) renders them. */
export const toast = {
  success: (text: string, extra?: Extra) => push('success', text, extra),
  error: (text: string, extra?: Extra) => {
    haptics.error();
    return push('error', text, extra);
  },
  info: (text: string, extra?: Extra) => push('info', text, extra),
  subscribe: (fn: Listener): (() => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};

// ------------------------------------------------------------
// Where the toast sits. Default: above the tab bar (tab screens) or near the bottom. A screen with a fixed action
// bar or quick replies registers its own offset while it is mounted, so the toast never covers a control
// (change log › Toasts: Chat 132, For meg 208, MinNabo above the input).
// ------------------------------------------------------------
type OffsetListener = (bottom: number | null) => void;
const offsets: number[] = [];
const offsetListeners = new Set<OffsetListener>();

function emitOffset() {
  const top = offsets.length ? offsets[offsets.length - 1] : null;
  offsetListeners.forEach((l) => l(top));
}

export const toastOffset = {
  /** The offset of the screen on top (the last one registered), or null for the default. */
  current: (): number | null => (offsets.length ? offsets[offsets.length - 1] : null),
  subscribe(fn: OffsetListener): () => void {
    offsetListeners.add(fn);
    return () => {
      offsetListeners.delete(fn);
    };
  },
};

/**
 * While the calling screen is mounted, toasts sit `bottom` pt above the bottom edge (plus the home indicator),
 * i.e. above its fixed action bar. Pass null to use the default.
 */
export function useToastOffset(bottom: number | null) {
  useEffect(() => {
    if (bottom == null) return;
    offsets.push(bottom);
    emitOffset();
    return () => {
      const i = offsets.lastIndexOf(bottom);
      if (i >= 0) offsets.splice(i, 1);
      emitOffset();
    };
  }, [bottom]);
}
