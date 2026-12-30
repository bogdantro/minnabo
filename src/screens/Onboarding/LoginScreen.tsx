import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import nb from '@/i18n/nb';
import { useMyAccount, useVippsIdentity } from '@/auth/identity';
import {
  cancelVippsWindow,
  closeVippsWindow,
  completeVippsLogin,
  startVippsLogin,
  traceStep,
  vippsConfigured,
  waitForSession,
  type VippsCallback,
} from '@/auth/vipps';
import { signOut } from '@/auth/session';
import { LoginView, type LoginViewState, type LoginWho } from './LoginView';

/**
 * opening → waiting (in Vipps) → signing (code swapped for a session) → done (who Vipps confirmed).
 * error / cancelled / closed are the calm endings with a way back.
 */
type Step = 'opening' | 'waiting' | 'signing' | 'done' | 'error' | 'cancelled' | 'closed';

/** After «returned» the /vipps/callback screen logs in on top; if no session comes, this one says so. */
const RETURN_WAIT_MS = 20_000;

/**
 * Onboarding · Logg inn (design/final-2027/source/Ny-LoggInn.html + Ny-LoggInn-Ny, -Ung, -Feil, -Venteliste).
 * Vipps only, and Vipps opens by itself when the screen opens. With EXPO_PUBLIC_VIPPS_CLIENT_ID set this is the
 * real Vipps round-trip (`src/auth/vipps.ts`): the person approves in Vipps, Vipps sends them back to
 * `/vipps/callback`, which renders this screen with `callback`. The look of each state is in LoginView.
 */
export function LoginScreen({ callback }: { callback?: { code?: string; state?: string; error?: string } }) {
  const router = useRouter();
  const qc = useQueryClient();
  const id = useVippsIdentity();
  // The button must not wait forever for a name: an account without a Vipps link still gets in.
  const account = useMyAccount();
  const [step, setStep] = useState<Step>(callback ? 'signing' : 'opening');
  const [result, setResult] = useState<{ isNew: boolean; youth: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Every start or cancel begins a new run; whatever an older run hears back is ignored, so
  // «Avbryt» really stops it (and a late session from a cancelled run is signed out again).
  const run = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const current = (r: number) => alive.current && run.current === r;

  // Swap what Vipps sent back for a session. It stays on «Logger inn» until that is really
  // decided: an error only shows when no session has appeared after a few seconds (another link
  // from Vipps may still be finishing the same login – see auth/vipps.ts).
  const finish = (cb: VippsCallback, r: number) => {
    setError(null);
    setStep('signing');
    completeVippsLogin(cb)
      .then(async (res) => {
        await qc.invalidateQueries({ queryKey: ['my-account'] }).catch(() => undefined);
        if (!alive.current) return;
        if (run.current !== r) {
          // cancelled while it was logging in: «Ingenting er lagret» must stay true
          void signOut();
          return;
        }
        setResult(res);
        setStep('done');
      })
      .catch(async (e: unknown) => {
        if ((e as { code?: string }).code === 'REGISTRATION_CLOSED') {
          if (current(r)) setStep('closed');
          return;
        }
        const loggedIn = await waitForSession();
        if (!current(r)) return;
        if (loggedIn) {
          // the login worked after all: go in. The tabs route youth / onboarding correctly.
          router.replace('/');
          return;
        }
        traceStep('shown:error');
        // auth/vipps.ts and the Vipps function write their errors for people («Kontoen din er suspendert …»)
        setError(e instanceof Error ? e.message : null);
        setStep('error');
      });
  };

  const start = () => {
    const r = ++run.current;
    setError(null);
    setResult(null);
    if (!vippsConfigured) {
      setError(nb.xStart.login.notConfigured);
      setStep('error');
      return;
    }
    setStep('opening');
    startVippsLogin(() => current(r) && setStep('waiting'))
      .then(async (res) => {
        if (!current(r)) return;
        if (res === 'cancel') {
          setStep('cancelled');
        } else if (res === 'returned') {
          // the link opened /vipps/callback, which logs in on top of this screen
          setStep('signing');
          const loggedIn = await waitForSession(RETURN_WAIT_MS);
          if (current(r) && !loggedIn) setStep('error');
        } else {
          finish(res, r);
        }
      })
      .catch(() => {
        if (current(r)) setStep('error');
      });
  };

  // Vipps opens by itself (the design's componentDidMount → arm()); back from Vipps, the
  // callback is finished instead – once, and the login window behind it is closed.
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    if (callback) {
      closeVippsWindow();
      finish(callback, run.current);
    } else {
      start();
    }
    // start/finish only read refs and stable setters; run once per screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Stops the run that is going: a late answer from Vipps is ignored (and a late session signed out). */
  const stopRun = () => {
    run.current += 1;
    if (step === 'opening' || step === 'waiting') cancelVippsWindow();
  };

  const cancel = () => {
    stopRun();
    setError(null);
    setStep('cancelled');
  };

  // «Åpne Vipps igjen»: the window from before is closed and Vipps is asked again
  const reopen = () => {
    stopRun();
    start();
  };

  const toStart = () => router.replace('/velkommen');

  // Leaving the screen before going on keeps nothing: a running login stops, a finished one is signed out.
  const back = () => {
    if (step === 'done') void signOut();
    else stopRun();
    if (router.canGoBack()) router.back();
    else toStart();
  };

  // The age comes from Vipps: new youths open Ungdomskonto, new adults the consents, the rest go in.
  const proceed = () => {
    if (!result) return;
    router.replace(result.youth ? (result.isNew ? '/ungdomskonto' : '/ung') : result.isNew ? '/samtykker' : '/');
  };

  const who: LoginWho = result && !result.isNew ? 'back' : result?.youth ? 'ung' : 'new';
  const state: LoginViewState =
    step === 'opening' || step === 'waiting' || step === 'signing'
      ? { kind: 'wait', phase: step }
      : step === 'done'
        ? { kind: 'ok', who, ready: !!id || !account.isFetching, name: id?.name ?? '', initials: id?.initials ?? '', first: id?.firstName ?? '' }
        : step === 'cancelled'
          ? { kind: 'cancel' }
          : step === 'closed'
            ? { kind: 'full' }
            : { kind: 'err', message: error ?? undefined };

  return (
    <LoginView state={state} onBack={back} onReopen={reopen} onCancel={cancel} onRetry={start} onToStart={toStart} onProceed={proceed} />
  );
}
