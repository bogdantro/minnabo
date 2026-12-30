/**
 * Logg inn – what the screen shows for each state (design/final-2027/source/Ny-LoggInn.html and its variants
 * Ny-LoggInn-Ny, -Ung, -Feil, -Venteliste). No logic here: LoginScreen runs the Vipps round-trip and picks the state.
 * Kept apart so the test login (dev/test-login) can show every designed state with demo data.
 */
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { VippsIcon } from '@/components/VippsLogo';
import { colors, fonts, radius, text } from '@/theme/theme';
import { Button, Icon, Spinner, SubHeader, VippsButton, type IconName } from '@/components/ui';

const t = nb.xStart.login;

/** opening → waiting (in Vipps) → signing (back in MinNabo, the code is swapped for a session). */
export type WaitPhase = 'opening' | 'waiting' | 'signing';
/** back = returning user, new = new adult, ung = new or returning youth. */
export type LoginWho = 'back' | 'new' | 'ung';

export type LoginViewState =
  | { kind: 'wait'; phase: WaitPhase }
  /** `ready` once the Vipps identity has loaded or failed to (the card and the button wait for it). */
  | { kind: 'ok'; who: LoginWho; ready: boolean; name: string; initials: string; first: string }
  | { kind: 'cancel' }
  | { kind: 'err'; message?: string }
  | { kind: 'full' };

export type LoginViewProps = {
  state: LoginViewState;
  onBack: () => void;
  onReopen: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onToStart: () => void;
  onProceed: () => void;
};

/** `.li-ic` – the 88 pt tile above the title. Its look says how the login went. */
function StateTile({ tone, icon, children }: { tone: 'warm' | 'lime' | 'danger'; icon?: IconName; children?: React.ReactNode }) {
  const bg = tone === 'lime' ? colors.lime : tone === 'danger' ? colors.dangerT : colors.warm;
  return (
    <View style={[styles.tile, { backgroundColor: bg }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {children ?? <Icon name={icon ?? 'check'} size={38} color={tone === 'danger' ? colors.danger : colors.ink} />}
    </View>
  );
}

/** `.li-st` – the three steps while Vipps waits. Step 1 is done once Vipps is asked to open. */
function Steps({ phase }: { phase: WaitPhase }) {
  const on = [true, phase !== 'opening', phase === 'signing'];
  return (
    <View style={styles.steps}>
      {t.steps.map((label, i) => (
        <View key={label} style={styles.stepRow}>
          <View style={[styles.stepN, on[i] && styles.stepOn]}>
            {i === 0 ? (
              <Icon name="check" size={13} color={colors.white} />
            ) : (
              <Text style={[styles.stepNum, on[i] && styles.stepNumOn]} maxFontSizeMultiplier={1.2}>
                {i + 1}
              </Text>
            )}
          </View>
          <Text style={styles.stepText}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

export function LoginView({ state, onBack, onReopen, onCancel, onRetry, onToStart, onProceed }: LoginViewProps) {
  const insets = useSafeAreaInsets();
  const wait = state.kind === 'wait';

  const ok =
    state.kind === 'ok'
      ? {
          back: { title: t.backTitle(state.first), body: t.backBody, button: t.toApp },
          new: { title: t.newTitle, body: t.newBody, button: t.continue },
          ung: { title: t.youthTitle(state.first), body: t.youthBody, button: t.toYouth },
        }[state.who]
      : null;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <SubHeader title={wait ? t.headWait : t.head} onBack={onBack} />

      <View style={styles.body}>
        {/* `.li-c` role=status: a screen reader hears each new state */}
        <View style={styles.center} accessibilityLiveRegion="polite">
          {state.kind === 'wait' ? (
            <>
              {/* The real Vipps icon (change log, round 14) – the design's phone icon was a stand-in. */}
              <StateTile tone="warm">
                <VippsIcon size={44} />
              </StateTile>
              {/* As wide as the title, so the steps start where the title starts (`.li-st` width:100% of `.li-c`). */}
              <View style={styles.waitGroup}>
                <Text style={styles.h1}>{t.waitTitle}</Text>
                <Text style={styles.lead}>{t.waitBody}</Text>
                <Steps phase={state.phase} />
              </View>
              <View style={styles.spin}>
                <Spinner size={28} thickness={3} color={colors.ink} trackColor={colors.line} />
              </View>
              <Text style={styles.waitText}>{state.phase === 'opening' ? t.opening : state.phase === 'signing' ? t.signing : t.waiting}</Text>
            </>
          ) : null}

          {state.kind === 'ok' && ok ? (
            <>
              <StateTile tone="lime" icon="check" />
              <Text style={styles.h1}>{ok.title}</Text>
              <Text style={styles.lead}>{ok.body}</Text>
              {state.name ? (
                <View style={styles.me}>
                  <View style={styles.meAv}>
                    <Text style={styles.meIni} maxFontSizeMultiplier={1.2}>
                      {state.initials}
                    </Text>
                  </View>
                  <View style={styles.meText}>
                    <Text style={styles.meName}>{state.name}</Text>
                    <View style={styles.meOk}>
                      <Icon name="verified" filled={false} size={13} color={colors.ok} />
                      <Text style={styles.meOkText}>{t.confirmed}</Text>
                    </View>
                  </View>
                </View>
              ) : !state.ready ? (
                <Spinner size={28} thickness={3} color={colors.ink} trackColor={colors.line} />
              ) : null}
            </>
          ) : null}

          {state.kind === 'cancel' ? (
            <>
              <StateTile tone="warm" icon="x" />
              <Text style={styles.h1}>{t.cancelTitle}</Text>
              <Text style={styles.lead}>{t.cancelBody}</Text>
            </>
          ) : null}

          {state.kind === 'err' ? (
            <>
              <StateTile tone="danger" icon="alert" />
              <Text style={styles.h1}>{t.errTitle}</Text>
              <Text style={styles.lead}>{state.message ?? t.errBody}</Text>
            </>
          ) : null}

          {state.kind === 'full' ? (
            <>
              <StateTile tone="warm" icon="hourglass" />
              <Text style={styles.h1}>{t.fullTitle}</Text>
              <Text style={styles.lead}>{t.fullBody}</Text>
            </>
          ) : null}
        </View>

        <View style={[styles.foot, { paddingBottom: Math.max(34, insets.bottom + 10) }]}>
          {state.kind === 'wait' ? (
            <>
              {/* «Åpne Vipps igjen» is not an approved Vipps button text, so it is a normal ink button.
                  Back in MinNabo the login is already being finished: opening Vipps again would only start over. */}
              <Button label={t.reopen} block onPress={onReopen} disabled={state.phase === 'signing'} />
              <Button label={t.cancel} variant="outline" block onPress={onCancel} />
            </>
          ) : null}
          {state.kind === 'ok' && ok ? <Button label={ok.button} block onPress={onProceed} disabled={!state.ready} /> : null}
          {state.kind === 'cancel' || state.kind === 'err' ? (
            <>
              <VippsButton onPress={onRetry} testID="login-retry" />
              <Button label={t.toStart} variant="outline" block onPress={onToStart} />
            </>
          ) : null}
          {state.kind === 'full' ? <Button label={t.toStart} block onPress={onToStart} /> : null}
          <Text style={styles.never}>{t.neverPayment}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  // `.li`: 28 either side, everything centred
  body: { flex: 1, paddingHorizontal: 28 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  tile: { width: 88, height: 88, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  h1: { ...text.flowTitle, textAlign: 'center' },
  lead: { ...text.startLead, textAlign: 'center', maxWidth: 310 },
  // `.li-st`
  // as wide as its longest row and centred, rows left-aligned inside (like the design's shrink-to-fit column)
  waitGroup: { gap: 10, maxWidth: 320 },
  steps: { alignSelf: 'stretch', marginTop: 18, gap: 10 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepN: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  stepOn: { backgroundColor: colors.ok },
  stepNum: { fontFamily: fonts.display, fontSize: 12.5, lineHeight: 14, color: colors.ink },
  stepNumOn: { color: colors.white },
  stepText: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 18.9, color: colors.ink },
  spin: { marginTop: 8 },
  waitText: { ...text.meta, marginTop: 6, textAlign: 'center' },
  // `.li-me` – who Vipps confirmed
  me: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.m, backgroundColor: colors.warm },
  meAv: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center' },
  meIni: { fontFamily: fonts.display, fontSize: 14, color: colors.ink2 },
  meText: { flexShrink: 1 },
  meName: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 18.6, color: colors.ink },
  meOk: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  meOkText: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.ok },
  // `.li-f`
  foot: { paddingTop: 12, gap: 8 },
  never: { marginTop: 4, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17.5, color: colors.mute, textAlign: 'center' },
});
