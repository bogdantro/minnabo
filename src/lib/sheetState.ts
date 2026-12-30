/**
 * How many bottom sheets are open right now. The toast reads it: while a sheet is open the toast moves to the
 * top of the screen so it never covers the sheet's buttons (change log › Toasts: never cover a control).
 */
type Listener = (open: number) => void;

let open = 0;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((l) => l(open));
}

export const sheetState = {
  opened() {
    open += 1;
    emit();
  },
  closed() {
    open = Math.max(0, open - 1);
    emit();
  },
  count: () => open,
  subscribe(fn: Listener): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};
