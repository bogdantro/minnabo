import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { colors, fonts, motion, shadow, text } from '@/theme/theme';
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

/** `.empty .ei` – 64 px white circle (sh-1) with a 26 px icon. Scales in. */
export function StateIllustration({ icon, tone = 'need' }: { icon: IconName; tone?: IllustrationTone }) {
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(motion.spring.damping).stiffness(motion.spring.stiffness)}
      style={[styles.ei, shadow.sh1]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name={icon} size={26} color={ILL_FG[tone]} />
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

/** `.empty` – centred circle icon, 22 px title, mute body, ink button and an optional text link. */
export function StateView({
  icon,
  tone,
  title,
  body,
  actionLabel,
  actionIcon,
  onAction,
  actionLoading,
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
      <Text style={[compact ? text.h3 : styles.title, styles.centerText]} accessibilityRole="header">
        {title}
      </Text>
      {body ? <Text style={[compact ? styles.bodySm : styles.body, styles.centerText]}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          icon={actionIcon}
          variant={compact && !ink ? 'white' : 'ink'}
          size={compact ? 'sm' : undefined}
          block={false}
          onPress={onAction}
          loading={actionLoading}
          style={compact ? styles.actionSm : styles.action}
        />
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

/** Feil – "Noe gikk galt" + "Prøv igjen" (spinner "Prøver …" while retrying). */
export function ErrorState({
  onRetry,
  retrying,
  title = 'Noe gikk galt',
  body = 'Vi fikk ikke kontakt med MinNabo. Prøv igjen om litt.',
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
      actionLabel={retrying ? 'Prøver …' : 'Prøv igjen'}
      actionIcon="refresh"
      onAction={onRetry}
      actionLoading={retrying}
    />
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 32, paddingVertical: 56 },
  centerText: { textAlign: 'center' },
  // `.b` in `.empty` has margin-top 14 on top of the 10 px gap
  action: { alignSelf: 'center', marginTop: 14 },
  successTitle: { marginTop: 10 },
  ei: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  // `.ts-h`
  title: { fontFamily: fonts.bodySemi, fontSize: 22, lineHeight: 26.4, letterSpacing: -0.44, color: colors.ink },
  body: { ...text.body, color: colors.mute },
  bodySm: { ...text.hint, fontSize: 14 },
  actionSm: { alignSelf: 'center', marginTop: 6 },
});
