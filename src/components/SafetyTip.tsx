import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMyAgreements } from '@/api/queries';
import type { AgendaItem } from '@/domain/types';
import nb from '@/i18n/nb';
import { haptics } from '@/lib/haptics';
import { colors, radius, text } from '@/theme/theme';
import { FadeUp, Icon } from './ui';

const KEY = (proposalId: string) => `minnabo.safetyTip.hidden.${proposalId}`;

/** True when no earlier avtale with this person has been finished – the first job together. */
export function firstJobWith(items: AgendaItem[] | undefined, counterpartId: string, proposalId: string): boolean {
  return !(items ?? []).some((a) => a.counterpartId === counterpartId && a.proposalId !== proposalId && a.fullyCompleted && !a.cancelled);
}

/**
 * `.xd-safe` (final 2027 Avtale): «Første gang med Jonas?» – one calm line before the first job with someone
 * new. The small ✕ hides it for good on this avtale (kept from before 2027).
 */
export function SafetyTip({ proposalId, counterpartId, first }: { proposalId: string; counterpartId: string; first: string }) {
  const { data } = useMyAgreements();
  // unknown until storage has answered, so a hidden tip never flashes on screen
  const [hidden, setHidden] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(KEY(proposalId))
      .then((v) => alive && setHidden(v === '1'))
      .catch(() => alive && setHidden(false));
    return () => {
      alive = false;
    };
  }, [proposalId]);

  if (hidden !== false || !data || !firstJobWith(data, counterpartId, proposalId)) return null;

  const hide = () => {
    haptics.light();
    setHidden(true);
    AsyncStorage.setItem(KEY(proposalId), '1').catch(() => undefined);
  };

  return (
    <FadeUp style={styles.card} testID="safety-tip">
      <Icon name="users" size={22} color={colors.ink} />
      <View style={styles.body}>
        <Text style={text.odSafeB}>{nb.safetyTip.title(first)}</Text>
        <Text style={[text.odSafeSmall, styles.mt3]}>{nb.safetyTip.body}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={nb.safetyTip.hide} onPress={hide} hitSlop={12} style={styles.close}>
        <Icon name="x" size={16} color={colors.mute} />
      </Pressable>
    </FadeUp>
  );
}

const styles = StyleSheet.create({
  // `.xd-safe`: gap 14, padding 16, radius 20, warm + sand ring
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 16, borderRadius: radius.l, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  body: { flex: 1, minWidth: 0 },
  mt3: { marginTop: 3 },
  close: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: -4, marginRight: -6 },
});
