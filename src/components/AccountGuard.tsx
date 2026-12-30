import { useEffect } from 'react';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { useSession, signOut } from '@/auth/session';
import { useMyAccountStatus } from '@/api/queries';
import { reportError } from '@/lib/reporting';
import { suspensionCase } from '@/lib/suspension';

/**
 * Signs a suspended account out and shows /suspendert. The backend already
 * bans the auth user (no new logins, no token refresh – 0034); this covers the
 * access token that is still valid for up to an hour.
 */
export function AccountGuard() {
  const { status } = useSession();
  const active = status === 'authed';
  const q = useMyAccountStatus(active);
  const suspended = !!q.data?.suspended;

  useEffect(() => {
    if (!suspended) return;
    // The case (its date and the «Tror du det er feil?» token) can only be fetched while still signed in.
    // A failure here must never keep a suspended account signed in.
    void apiClient
      .getMySuspension()
      .then((c) => suspensionCase.set(c))
      .catch((e: unknown) => reportError(e, { where: 'AccountGuard.suspension' }))
      .finally(() => void signOut().finally(() => router.replace('/suspendert')));
  }, [suspended]);

  return null;
}
