import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { colors, fonts, motion, shadow, sizes, text } from '@/theme/theme';
import nb from '@/i18n/nb';
import { Button } from './Button';
import { DrawnCheck } from './Celebrate';
import { Icon, type IconName } from './Icon';
import { TextLink } from './TextLink';

export type IllustrationTone = 'need' | 'error' | 'neutral' | 'offer';

/** Icon colour in the `.ei` circle; only errors are coloured (Tilstander: «Noe gikk galt»). */
const ILL_FG: Record<IllustrationTone, string> = {
  need: colors.ink,
  error: colors.danger,
  neutral: colors.ink,
  offer: colors.ink,
};

/** `.xempty .ei` – 64 px warm circle with a 28 px icon (`.ts-err .ei`: danger tint with a red icon). Scales in. */
export function StateIllustration({ icon, tone = 'need' }: { icon: IconName; tone?: IllustrationTone }) {
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(motion.spring.damping).stiffness(motion.spring.stiffness)}
      style={[styles.ei, tone === 'error' && styles.eiError]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name={icon} size={28} color={ILL_FG[tone]} />
    </Animated.View>
  );
}

export type StateViewProps = {
  icon: IconName;
  tone?: IllustrationTone;
  title: string;
  body?: string;
  actionLabel?: string;
  actionIcon?: IconName;
  onAction?: () => void | Promise<void>;
  actionLoading?: boolean;
  /** A second, outlined button left of the main one (Tilstander «Tom»: «Endre område» · «Legg ut»). */
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** the second button's look: outlined (default) or soft grey (`.xbtn.soft`, Hjem «Alle kategorier») */
  secondaryVariant?: 'outline' | 'fill';
  /** `.empty` inside a list (Meldinger): an 18 px title, small mute text and a small button, white unless `ink`. */
  compact?: boolean;
  /** with `compact`: an ink button instead of a white one («Finn oppdrag») */
  ink?: boolean;
  /** Underlined text link under the button (`.tlink`, e.g. «Legg ut oppdrag»). */
  linkLabel?: string;
  onLink?: () => void;
  /** Extra content under the action (e.g. a confirmation pill). */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * `.xempty` (final 2027) – 64 px warm icon circle, 16/600 title, one mute help line, one small button
 * (or an outlined + an ink one side by side), optional text link.
 */
export function StateView({
  icon,
  tone,
  title,
  body,
  actionLabel,
  actionIcon,
  onAction,
  actionLoading,
  secondaryLabel,
  onSecondary,
  secondaryVariant = 'outline',
  compact = false,
  ink = false,
  linkLabel,
  onLink,
  children,
  style,
}: StateViewProps) {
  return (
    <View style={[styles.center, style]} accessibilityLiveRegion="polite">
      <StateIllustration icon={icon} tone={tone} />
      {/* not a header: the screen's top-bar title is its one header (change log › one screen title) */}
      <Text style={[text.emptyTitle, styles.centerText]} textBreakStrategy="balanced">{title}</Text>
      {body ? <Text style={[text.stateBody, styles.centerText]} textBreakStrategy="balanced">{body}</Text> : null}
      {actionLabel && onAction ? (
        <View style={styles.actionRow}>
          {secondaryLabel && onSecondary ? (
            <Button label={secondaryLabel} variant={secondaryVariant} size="sm" block={false} onPress={onSecondary} />
          ) : null}
          <Button
            label={actionLabel}
            icon={actionIcon}
            variant={compact && !ink && !secondaryLabel ? 'outline' : 'ink'}
            size="sm"
            block={false}
            onPress={onAction}
            loading={actionLoading}
          />
        </View>
      ) : null}
      {linkLabel && onLink ? <TextLink label={linkLabel} onPress={onLink} /> : null}
      {children}
    </View>
  );
}

/** Tom – nothing to show. */
export function EmptyState(props: Omit<StateViewProps, 'tone'> & { tone?: IllustrationTone }) {
  return <StateView tone="need" {...props} />;
}

/** Feil (`.ts-err`) – red icon circle, «Noe gikk galt», a calm line, small «Prøv igjen» («Prøver …» while retrying). */
export function ErrorState({
  onRetry,
  retrying,
  title = nb.ui.errorTitle,
  body = nb.ui.errorBody,
}: {
  onRetry?: () => void | Promise<void>;
  retrying?: boolean;
  title?: string;
  body?: string;
}) {
  return (
    <StateView
      icon="alert"
      tone="error"
      title={title}
      body={body}
      actionLabel={retrying ? nb.ui.retrying : nb.ui.retry}
      onAction={onRetry}
      actionLoading={retrying}
    />
  );
}

/**
 * Bekreftelse (`.ts-ok`, Tilstander) – a lime-tint card: 56 px lime circle with a check, title, one line and up to
 * two small buttons («Til Hjem» outlined · «Åpne chatten» ink).
 */
export function ConfirmationCard({
  title,
  body,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  style,
}: {
  title: string;
  body?: string;
  primaryLabel?: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.ok, style]} accessibilityRole="summary" accessibilityLiveRegion="polite">
      <View style={styles.okCircle}>
        <Icon name="check" size={26} color={colors.ink} />
      </View>
      <Text style={[text.emptyTitle, styles.centerText]} textBreakStrategy="balanced">{title}</Text>
      {body ? <Text style={[text.stateBody, styles.centerText]} textBreakStrategy="balanced">{body}</Text> : null}
      {primaryLabel && onPrimary ? (
        <View style={[styles.actionRow, styles.okActions]}>
          {secondaryLabel && onSecondary ? (
            <Button label={secondaryLabel} variant="outline" size="sm" block={false} onPress={onSecondary} />
          ) : null}
          <Button label={primaryLabel} size="sm" block={false} onPress={onPrimary} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * `.ts-up` – the quiet line under a list: «Sist oppdatert kl. 09:12» (clock) while offline, «Oppdatert nå» (check)
 * when the list is fresh.
 */
export function UpdatedLine({ time, offline }: { time?: string; offline: boolean }) {
  const label = offline && time ? nb.ui.updatedAt(time) : nb.ui.updatedNow;
  return (
    <View style={styles.up} accessible accessibilityLabel={label}>
      <Icon name={offline ? 'clock' : 'check'} size={13} color={colors.mute} />
      <Text style={styles.upText}>{label}</Text>
    </View>
  );
}

/** Ingen tilgang – protected pages (admin, youth-locked features). */
export function NoAccess({
  title = 'Denne siden er bare for administratorer',
  body = 'Tror du dette er feil? Ta kontakt med MinNabo.',
  actionLabel = 'Til forsiden',
  onAction,
}: {
  title?: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return <StateView icon="lock" tone="neutral" title={title} body={body} actionLabel={actionLabel} onAction={onAction} />;
}

/** Suksess – 72 px ink circle with a lime check that draws in, title, body and optional actions underneath. */
export function SuccessState({
  title,
  body,
  children,
  playKey,
}: {
  title: string;
  body?: string;
  children?: ReactNode;
  playKey?: number;
}) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <DrawnCheck size={72} playKey={playKey} bg={colors.ink} tickColor={colors.lime} ring={shadow.none} tickSize={30} />
      <Text style={[styles.title, styles.centerText, styles.successTitle]} accessibilityRole="header">
        {title}
      </Text>
      {body ? <Text style={[styles.body, styles.centerText]}>{body}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // `.xempty`: padding 36 30, gap 8
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 30, paddingVertical: 36 },
  centerText: { textAlign: 'center' },
  actionRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 8 },
  successTitle: { marginTop: 10 },
  ei: { width: sizes.emptyIcon, height: sizes.emptyIcon, borderRadius: sizes.emptyIcon / 2, backgroundColor: colors.emptyIcon, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  eiError: { backgroundColor: colors.dangerT },
  // `.ts-ok`
  ok: { marginHorizontal: 20, marginTop: 16, padding: 22, borderRadius: 22, backgroundColor: colors.limeT, alignItems: 'center', gap: 8 },
  okCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  okActions: { marginTop: 6 },
  // `.ts-up`
  up: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8 },
  upText: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  // `.ts-h`
  title: { fontFamily: fonts.bodySemi, fontSize: 22, lineHeight: 26.4, letterSpacing: -0.44, color: colors.ink },
  body: { ...text.body, color: colors.mute },
});
