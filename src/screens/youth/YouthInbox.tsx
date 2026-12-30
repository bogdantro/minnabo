import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import type { Conversation } from '@/domain/types';
import { safePush } from '@/lib/nav';
import { ConversationRow, ThreadRow } from '@/components/inbox/ConversationRow';
import { colors, radius, safeTopExtra, screenPadding, text } from '@/theme/theme';
import { Avatar, Button, ErrorState, FadeUp, Icon, RowGroupSkeleton } from '@/components/ui';
import type { SentRow } from '@/screens/MineTilbudScreen';

type Props = {
  /** Live tilbud this youth gave – each one is a conversation the youth may write in. */
  chats: SentRow[];
  /** Chats a nabo started on the youth's own «Tilbyr hjelp» (0084). */
  offerChats: Conversation[];
  loading: boolean;
  error: boolean;
  retrying: boolean;
  onRetry: () => void;
  onFind: () => void;
};

/**
 * Ung · Meldinger: only the conversations a youth may be in (rule 5) – the ones their tilbud opened and the ones
 * a nabo started on their offer. The adult inbox is not reused, since it offers things a youth cannot do.
 */
export function YouthInbox({ chats, offerChats, loading, error, retrying, onRetry, onFind }: Props) {
  const insets = useSafeAreaInsets();
  const total = chats.length + offerChats.length;
  return (
    <View style={[styles.stack, { paddingTop: insets.top + safeTopExtra }]}>
      <View style={styles.px}>
        <Text style={text.pageTitle} accessibilityRole="header">
          {nb.xUng.inbox.title}
        </Text>
        <Text style={[text.meta, styles.mt4]}>{nb.youth.inboxCount(total)}</Text>
      </View>
      {offerChats.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.faces}>
          {offerChats.map((c) => (
            <Pressable key={c.id} accessibilityRole="link" accessibilityLabel={c.counterpart.displayName} onPress={() => safePush(`/chat/${c.id}`)} style={styles.face}>
              <View style={[styles.faceRing, c.unread && styles.faceRingOn]}>
                <Avatar initials={c.counterpart.initials} uri={c.counterpart.avatarUrl} seed={c.counterpart.id} size={54} online={c.counterpart.online} ring={false} />
              </View>
              <Text style={[styles.faceName, c.unread && styles.faceNameOn]} numberOfLines={1}>
                {c.counterpart.displayName.split(' ')[0]}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {loading ? (
        <View style={styles.px}>
          <RowGroupSkeleton count={3} />
        </View>
      ) : error ? (
        <View style={styles.errorBox}>
          <ErrorState onRetry={onRetry} retrying={retrying} />
        </View>
      ) : total === 0 ? (
        <FadeUp style={[styles.px, styles.empty]}>
          <View style={styles.emptyDisc}>
            <Icon name="msg" size={26} color={colors.ink} />
          </View>
          <Text style={[text.label, styles.center, styles.emptyText]}>{nb.youth.noChats}</Text>
          <Button label={nb.youth.findMore} icon="search" size="sm" block={false} align="center" onPress={onFind} />
        </FadeUp>
      ) : (
        <View style={[styles.px]}>
          <View style={styles.panel}>
            {offerChats.map((c, n) => (
              <View key={c.id}>
                <ConversationRow c={c} unread={!!c.unread} onPress={() => safePush(`/chat/${c.id}`)} extraTag={c.unread ? { label: nb.youth.askedYou, tone: 'dark' } : undefined} />
                {n < offerChats.length - 1 || chats.length ? <View style={styles.sep} /> : null}
              </View>
            ))}
            {chats.map((c, n) => (
              <View key={c.id}>
                <ThreadRow
                  name={c.who}
                  initials={c.who.slice(0, 2).toUpperCase()}
                  seed={c.who}
                  title={c.title}
                  preview={`${nb.youth.you}${c.message}`}
                  tag={c.status === 'acc' ? { label: nb.youth.accepted, tone: 'ok' } : undefined}
                  onPress={c.conversationId ? () => safePush(`/chat/${c.conversationId}`) : undefined}
                />
                {n < chats.length - 1 ? <View style={styles.sep} /> : null}
              </View>
            ))}
          </View>
        </View>
      )}
      <View style={[styles.lockNote, styles.mx]}>
        <Icon name="lock" size={16} color={colors.mute} />
        <Text style={[text.meta, styles.lockNoteText]}>{nb.youth.inboxNote}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  mx: { marginHorizontal: screenPadding },
  mt4: { marginTop: 4 },
  center: { textAlign: 'center' },
  stack: { gap: 12 },
  faces: { gap: 14, paddingHorizontal: screenPadding, paddingTop: 4 },
  face: { width: 62, alignItems: 'center', gap: 5 },
  faceRing: { padding: 2.5, borderRadius: 34, borderWidth: 2, borderColor: 'transparent' },
  faceRingOn: { borderColor: colors.lime },
  faceName: { fontFamily: text.bodySemi.fontFamily, fontSize: 12, color: colors.ink2, maxWidth: 62 },
  faceNameOn: { fontFamily: text.label.fontFamily, color: colors.ink },
  errorBox: { height: 360 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  emptyDisc: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 16, lineHeight: 22, maxWidth: 300 },
  panel: { borderRadius: radius.listingCard, backgroundColor: colors.white, overflow: 'hidden' },
  sep: { height: 1, marginLeft: 82, backgroundColor: colors.line2 },
  lockNote: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.card, backgroundColor: colors.warm },
  lockNoteText: { flex: 1, color: colors.ink2 },
});
