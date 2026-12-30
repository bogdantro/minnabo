/**
 * The suspended account's case, kept in memory from the moment AccountGuard finds the suspension until the app closes.
 * AccountGuard has to sign the person out, and after that the backend can't tell who they are – so the date the case
 * started and the appeal token (0120) are fetched first and handed to Suspendert here.
 */
import type { SuspensionCase } from '@/api/ApiClient';

let current: SuspensionCase | null = null;

export const suspensionCase = {
  get: (): SuspensionCase | null => current,
  set(next: SuspensionCase | null): void {
    current = next;
  },
};
