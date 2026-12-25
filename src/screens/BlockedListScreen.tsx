import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeOutLeft, LinearTransition } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { useBlockedProfileIds, useToggleBlock, useProfile } from '@/api/queries';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import { Avatar, Button, ErrorState, FadeUp, Icon, RowSkeleton, Screen, SubHeader } from '@/components/ui';

/**
 * Blokkerte brukere – the same rows and empty card as the list on Sikkerhet (redesigned 2026-11-17: this screen
 * still had the old look, with another background and heading colour).
 */
export function BlockedListScreen() {
  const router = useRouter();
  const { data: ids, isLoading, isError, refetch, isFetching } = useBlockedProfileIds();
  const toggle = useToggleBlock();

  const unblock = async (profileId: string) => {
    const ok = await confirm({
      title: nb.safety.unblockConfirmTitle,
      message: nb.safety.unblockConfirmBody,
      confirmLabel: nb.safety.unblock,
    });
    if (!ok) return;
    toggle.mutate(profileId, {
      onSuccess: () => toast.success(nb.safety.unblocked),
      onError: () => toast.error(nb.toast.genericError),
    });
  };

  const list = ids ?? [];
  return (
    <Screen scroll header={<SubHeader title="" onBack={() => (router.canGoBack() ? router.back() : router.replace('/sikkerhet'))} />}>
      <FadeUp style={[styles.px, styles.pt8]}>
        <Text style={text.h1} accessibilityRole="header">
          {nb.safety.blockedListTitle}
        </Text>
        <Text style={[text.meta, styles.mt8]}>{nb.safety.blockedListBody}</Text>
      </FadeUp>

      <FadeUp delay={60} style={[styles.px, styles.mt18]}>
        {isLoading ? (
          <View style={styles.gap10}>
            <RowSkeleton />
            <RowSkeleton />
          </View>
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <View style={[styles.list, shadow.card]}>
            {list.map((id, i) => (
              <BlockedRow key={id} profileId={id} divider={i > 0} pending={toggle.isPending && toggle.variables === id} onUnblock={() => void unblock(id)} />
            ))}
            {list.length === 0 ? (
              <View style={styles.none}>
                <View style={styles.noneIcon}>
                  <Icon name="check" size={22} color={colors.ok} />
                </View>
                <Text style={styles.noneTitle}>{nb.sikkerhet.noneTitle}</Text>
                <Text style={[text.meta, styles.center]}>{nb.sikkerhet.noneBody}</Text>
              </View>
            ) : null}
          </View>
        )}
      </FadeUp>
      <View style={styles.bottom} />
    </Screen>
  );
}

function BlockedRow({ profileId, divider, pending, onUnblock }: { profileId: string; divider: boolean; pending: boolean; onUnblock: () => void }) {
  const { data: profile } = useProfile(profileId);
  const name = profile?.displayName ?? '…';
  return (
    <Animated.View exiting={FadeOutLeft.duration(400)} layout={LinearTransition.duration(300)} style={[styles.row, divider && styles.divider]}>
      <Avatar uri={profile?.avatarUrl} initials={profile?.initials ?? '?'} seed={profileId} size={40} ring={false} />
      <View style={styles.flex}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[text.meta, styles.f125]} numberOfLines={1}>
          {profile?.location.place ?? nb.sikkerhet.blocked}
        </Text>
      </View>
      <Button
        label={nb.sikkerhet.unblock}
        variant="white"
        size="sm"
        block={false}
        loading={pending}
        accessibilityLabel={nb.sikkerhet.unblockAria(name)}
        onPress={onUnblock}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  pt8: { paddingTop: 8 },
  mt8: { marginTop: 8 },
  mt18: { marginTop: 18 },
  gap10: { gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  f125: { fontSize: 12.5 },
  bottom: { height: 60 },
  list: { backgroundColor: colors.surface, borderRadius: radius.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingRight: 14, paddingLeft: 16 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line2 },
  name: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  none: { padding: 22, alignItems: 'center', gap: 8 },
  noneIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.okTint, alignItems: 'center', justifyContent: 'center' },
  noneTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  center: { textAlign: 'center' },
});
