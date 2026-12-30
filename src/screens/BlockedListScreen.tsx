import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeOutLeft, LinearTransition } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { useBlockedProfileIds, useBlockedSince, useProfile, useToggleBlock } from '@/api/queries';
import { dayMonth } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { colors, screenPadding, sizes, text } from '@/theme/theme';
import { Button, ConfirmSheet, EmptyState, ErrorState, RowSkeleton, Screen, SubHeader } from '@/components/ui';

const first = (name: string) => name.split(' ')[0] || name;

/**
 * Blokkerte (design/final-2027/source/Ny-Blokkerte.html): everyone I have blocked, each with «Opphev».
 * Unblocking asks first (the same sheet as Profil) and the toast offers «Angre», which blocks again.
 */
export function BlockedListScreen() {
  const t = nb.xTrygg.bl;
  const router = useRouter();
  const { data: ids, isLoading, isError, refetch, isFetching } = useBlockedProfileIds();
  const { data: since = {} } = useBlockedSince();
  const toggle = useToggleBlock();
  const [ask, setAsk] = useState<{ id: string; name: string } | null>(null);

  const unblock = () => {
    if (!ask) return;
    const { id } = ask;
    setAsk(null);
    toggle.mutate(id, {
      onSuccess: () =>
        toast.success(t.unblocked, {
          action: { label: t.undo, onPress: () => toggle.mutate(id, { onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)) }) },
        }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };

  const list = ids ?? [];
  return (
    <Screen scroll header={<SubHeader title={t.title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/sikkerhet'))} />}>
      <Text style={[text.meta, styles.lead]}>{t.lead}</Text>
      {isLoading ? (
        <View style={styles.px}>
          <RowSkeleton />
          <RowSkeleton />
        </View>
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <>
          {list.map((id) => (
            <BlockedRow key={id} profileId={id} since={since[id]} pending={toggle.isPending && toggle.variables === id} onUnblock={(name) => setAsk({ id, name })} />
          ))}
          {list.length === 0 ? <EmptyState icon="ban" title={t.emptyTitle} body={t.emptyBody} /> : null}
        </>
      )}
      <Text style={[text.meta, styles.quiet]}>{t.quiet}</Text>
      <View style={styles.bottom} />

      <ConfirmSheet
        visible={!!ask}
        onClose={() => setAsk(null)}
        title={ask ? t.confirmTitle(ask.name) : ''}
        body={ask ? t.confirmBody(first(ask.name)) : ''}
        cancelLabel={t.cancel}
        confirmLabel={t.confirm}
        confirmVariant="ink"
        onConfirm={unblock}
      />
    </Screen>
  );
}

function BlockedRow({ profileId, since, pending, onUnblock }: { profileId: string; since?: string; pending: boolean; onUnblock: (name: string) => void }) {
  const t = nb.xTrygg.bl;
  const { data: profile } = useProfile(profileId);
  const name = profile?.displayName ?? '…';
  return (
    <Animated.View exiting={FadeOutLeft.duration(400)} layout={LinearTransition.duration(300)} style={styles.row}>
      {/* `.bl-r .xav` – a muted grey face, never the photo of someone I blocked */}
      <View style={styles.av}>
        <Text style={text.blInitials} maxFontSizeMultiplier={1.2}>
          {profile?.initials ?? '?'}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text style={text.tkName} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[text.rowSub, styles.mt2]} numberOfLines={1}>
          {t.sub(profile?.location.place ?? '', since ? dayMonth(since) : '')}
        </Text>
      </View>
      <Button
        label={t.unblock}
        variant="outline"
        size="sm"
        block={false}
        loading={pending}
        accessibilityLabel={t.unblockA11y(name)}
        onPress={() => onUnblock(name)}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding, gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  lead: { marginHorizontal: screenPadding, marginBottom: 8 },
  quiet: { marginTop: 16, marginHorizontal: screenPadding },
  bottom: { height: 40 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: screenPadding,
    borderBottomWidth: 1,
    borderBottomColor: colors.line2,
  },
  av: { width: sizes.avatar, height: sizes.avatar, borderRadius: sizes.avatar / 2, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
});
