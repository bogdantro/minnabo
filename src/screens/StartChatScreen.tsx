import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import nb from '@/i18n/nb';
import { categoryArtId } from '@/domain/categories';
import { apiClient } from '@/api/client';
import { chatKeys, useConversations, useListing, useReplyMinutes, useStartConversation } from '@/api/queries';
import { useSession } from '@/auth/session';
import { formatTime, replyTime } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { colors, radius, safeTopExtra, screenPadding, shadow, text } from '@/theme/theme';
import { listingPrice } from '@/components/OppdragCard';
import {
  Avatar,
  Bubble,
  Button,
  Card,
  ChipRow,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  NoteBox,
  PaymentNote,
  RowSkeleton,
  ScaleIn,
  Tile,
  VerifiedIcon,
  type IconName,
} from '@/components/ui';

type Sent = { id: number; text: string; time: string; status: 'sending' | 'sent' | 'failed' };

const s27 = nb.oppf.start;
const MAX_MSG = 1000;
const STATUS: Record<Sent['status'], { icon: IconName; label: string }> = {
  sending: { icon: 'clock', label: nb.startChat.sending },
  sent: { icon: 'check', label: nb.startChat.sent },
  failed: { icon: 'alert', label: nb.startChat.failed },
};

/**
 * Ny samtale (design/2027/screens/StartSamtale.dc.html), from an oppdrag or a «Tilbyr hjelp» post.
 * The conversation is created on the first message, so just opening the screen leaves nothing behind;
 * an existing conversation about the same post opens instead.
 */
export function StartChatScreen({ listingId }: { listingId: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const { userId } = useSession();
  const { data: listing, isLoading, isError, refetch } = useListing(listingId);
  const conversations = useConversations();
  const startConversation = useStartConversation();
  const replyMinutes = useReplyMinutes(listing?.owner.id).data;

  const [draft, setDraft] = useState('');
  const [msgs, setMsgs] = useState<Sent[]>([]);
  const [convId, setConvId] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);

  // Already talking about this post → go straight to that conversation.
  const existing = (conversations.data ?? []).find((c) => c.listing.id === listingId && c.lastMessagePreview);
  useEffect(() => {
    if (existing && msgs.length === 0) router.replace(`/chat/${existing.id}`);
  }, [existing, msgs.length, router]);

  const back = () => (router.canGoBack() ? router.back() : router.replace(`/oppdrag/${listingId}`));
  const nav = (
    <View style={[styles.nav, { paddingTop: insets.top + safeTopExtra }]}>
      <IconButton icon="back" variant="ghost" accessibilityLabel={nb.a11y.back} onPress={back} />
      <Text style={[text.title, styles.navTitle]} accessibilityRole="header">
        {nb.startChat.title}
      </Text>
      <IconButton icon="shield" variant="ghost" accessibilityLabel={nb.startChat.safety} onPress={() => safePush('/sikkerhet')} />
    </View>
  );

  if (!listing) {
    return (
      <View style={styles.wrap}>
        {nav}
        {isError || !isLoading ? (
          <ErrorState title={isError ? undefined : nb.startChat.notFound} onRetry={() => void refetch()} />
        ) : (
          <View style={styles.skel}>
            <RowSkeleton />
            <RowSkeleton />
          </View>
        )}
      </View>
    );
  }

  const offer = listing.type === 'SERVICE_OFFER';
  const owner = listing.owner;
  const first = owner.displayName.split(' ')[0];
  const cat = categoryArtId(listing.category.slug);
  const price = listingPrice(listing);
  const place = listing.location.place || listing.location.municipality;
  const priceText = price.label === nb.card.budget ? `ca. ${price.value}` : [price.label, price.value].filter(Boolean).join(' ').toLowerCase();
  const meta = [owner.displayName, priceText, place].filter(Boolean).join(' · ');
  const openers = offer ? s27.openersOffer : s27.openersTask(listing.task?.scheduledText ?? null);
  const canSend = draft.trim().length > 0;
  const started = msgs.length > 0;
  const done = msgs.some((m) => m.status === 'sent');
  const rating = owner.rating?.count ? s27.rating(owner.rating.average.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), owner.rating.count) : null;

  const deliver = async (m: Sent) => {
    try {
      let id = convId;
      if (!userId) throw new Error('not signed in');
      if (!id) {
        const conv = await startConversation.mutateAsync(listing.id);
        id = conv.id;
        setConvId(id);
      }
      await apiClient.sendMessage(id, m.text);
      qc.invalidateQueries({ queryKey: chatKeys.messages(id) });
      qc.invalidateQueries({ queryKey: ['conversations'] });
      setMsgs((all) => all.map((x) => (x.id === m.id ? { ...x, status: 'sent' } : x)));
    } catch {
      setMsgs((all) => all.map((x) => (x.id === m.id ? { ...x, status: 'failed' } : x)));
    }
  };

  const send = () => {
    const t = draft.trim();
    if (!t) return;
    const m: Sent = { id: Date.now(), text: t.slice(0, MAX_MSG), time: formatTime(new Date().toISOString()), status: 'sending' };
    setDraft('');
    setMsgs((all) => [...all, m]);
    void deliver(m);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };

  const retry = (m: Sent) => {
    setMsgs((all) => all.map((x) => (x.id === m.id ? { ...x, status: 'sending' } : x)));
    void deliver(m);
  };

  return (
    // padding on Android too: it draws edge-to-edge, so the window no longer shrinks for the keyboard
    <KeyboardAvoidingView style={styles.wrap} behavior="padding">
      {/* bar + the post this is about (`.ss-top`) */}
      <View style={styles.top}>
        {nav}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={offer ? s27.seeOffer(listing.title) : s27.seeTask(listing.title)}
          onPress={() => safePush(`/oppdrag/${listing.id}`)}
          style={({ pressed }) => [styles.ctx, shadow.card, pressed && styles.dim]}
        >
          <Tile icon={cat as IconName} size={40} />
          <View style={styles.flex}>
            <Text style={styles.ctxTitle} numberOfLines={1}>
              {listing.title}
            </Text>
            <Text style={styles.ctxMeta} numberOfLines={1}>
              {meta}
            </Text>
          </View>
          <Icon name="right" size={18} color={colors.mute} />
        </Pressable>
      </View>

      <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!started ? (
          <View>
            <View style={styles.hello}>
              <ScaleIn>
                <Avatar initials={owner.initials} uri={owner.avatarUrl} seed={owner.id} size={80} online />
              </ScaleIn>
              <Text style={[text.h1, styles.center, styles.mt12]} accessibilityRole="header">
                {nb.startChat.sayHi(first)}
              </Text>
              {replyMinutes != null ? <Text style={styles.mute}>{nb.detail.replyWithin(replyTime(replyMinutes, true))}</Text> : null}
              <View style={styles.vrow}>
                <VerifiedIcon size={16} />
                <Text style={styles.mute}>{nb.startChat.vipps}</Text>
                {rating ? (
                  <>
                    <Text style={styles.mute} accessibilityElementsHidden>
                      ·
                    </Text>
                    <Icon name="star" size={14} color={colors.ink} filled />
                    <Text style={styles.mute}>{rating}</Text>
                  </>
                ) : null}
              </View>
            </View>
            <View style={styles.notes}>
              <NoteBox icon="shield">{s27.note}</NoteBox>
              <PaymentNote />
            </View>
          </View>
        ) : (
          <View style={styles.thread}>
            <Text style={styles.daysep}>{nb.startChat.today}</Text>
            <View style={styles.sys}>
              <Icon name="shield" size={14} color={colors.mute} />
              <Text style={styles.sysText}>{nb.startChat.keepHere}</Text>
            </View>
            {msgs.map((m) => (
              <FadeUp key={m.id}>
                <Bubble outgoing showMeta={false}>
                  {m.text}
                </Bubble>
                <View style={styles.st}>
                  <Icon name={STATUS[m.status].icon} size={13} color={m.status === 'failed' ? colors.danger : colors.mute} />
                  <Text style={[styles.stText, m.status === 'failed' && styles.fail]}>{`${m.time} · ${STATUS[m.status].label}`}</Text>
                  {m.status === 'failed' ? (
                    <Pressable accessibilityRole="button" onPress={() => retry(m)} hitSlop={10} style={styles.retry}>
                      <Text style={[styles.stText, styles.fail, styles.underline]}>{nb.startChat.retry}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </FadeUp>
            ))}
            {done ? (
              <ScaleIn style={styles.mt24}>
                <Card pad>
                  <View style={styles.row12}>
                    <Tile icon="check" size={40} tone="lime" />
                    <View style={styles.flex}>
                      <Text style={text.title}>{nb.startChat.bannerTitle}</Text>
                      <Text style={styles.mute}>{s27.bannerSub(first)}</Text>
                    </View>
                  </View>
                  <Button label={s27.continue} variant="ink" onPress={() => router.replace(convId ? `/chat/${convId}` : '/innboks')} style={styles.mt16} />
                </Card>
              </ScaleIn>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* «Forslag» above the composer until the first message */}
      {!started ? (
        <View style={styles.chips}>
          <Text style={[text.label, styles.chipsLabel]}>{s27.suggestions}</Text>
          <ChipRow>
            {openers.map((o) => (
              <Pressable key={o} accessibilityRole="button" onPress={() => setDraft(o)} style={({ pressed }) => [styles.qr, pressed && styles.dim]}>
                <Text style={styles.qrText}>{o}</Text>
              </Pressable>
            ))}
          </ChipRow>
        </View>
      ) : null}

      <View style={[styles.composer, { paddingBottom: Math.max(30, insets.bottom + 12) }]}>
        <View style={[styles.field, shadow.card]}>
          <TextInput
            value={draft}
            onChangeText={(v) => setDraft(v.slice(0, MAX_MSG))}
            onSubmitEditing={send}
            returnKeyType="send"
            placeholder={s27.placeholder}
            placeholderTextColor={colors.placeholder}
            accessibilityLabel={s27.inputLabel(first)}
            style={styles.input}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={nb.startChat.send}
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={send}
          style={[styles.go, canSend && styles.goOn]}
        >
          <Icon name="send" size={19} color={canSend ? colors.white : colors.mute} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  dim: { opacity: 0.75 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mt24: { marginTop: 24 },
  row12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skel: { marginTop: 20 },
  mute: { ...text.tSmall, color: colors.mute },
  nav: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 6 },
  navTitle: { flex: 1, textAlign: 'center' },
  top: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.line, zIndex: 10 },
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2, marginHorizontal: screenPadding, marginBottom: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.fact, backgroundColor: colors.card },
  ctxTitle: { ...text.bodySemi, fontSize: 15 },
  ctxMeta: { ...text.tSmall, color: colors.mute },
  content: { paddingBottom: 20 },
  hello: { alignItems: 'center', gap: 6, paddingTop: 36, paddingHorizontal: 24 },
  vrow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  notes: { gap: 16, marginTop: 28, paddingHorizontal: screenPadding },
  thread: { gap: 6, paddingHorizontal: screenPadding, paddingTop: 6 },
  daysep: { ...text.cap, alignSelf: 'center', paddingTop: 16, paddingBottom: 8 },
  sys: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6, paddingBottom: 10 },
  sysText: { ...text.cap, color: colors.mute },
  st: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, paddingTop: 6, paddingRight: 4 },
  stText: { ...text.cap, color: colors.mute },
  fail: { color: colors.danger },
  underline: { textDecorationLine: 'underline' },
  retry: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 4 },
  chips: { backgroundColor: colors.bg, paddingTop: 6 },
  chipsLabel: { paddingHorizontal: screenPadding, paddingBottom: 6 },
  qr: { height: 40, paddingHorizontal: 15, borderRadius: radius.pill, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  qrText: { ...text.chip, color: colors.ink },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingTop: 8, paddingHorizontal: 12, backgroundColor: colors.bg },
  field: { flex: 1, minWidth: 0, minHeight: 44, borderRadius: radius.bubble, backgroundColor: colors.card, justifyContent: 'center', paddingLeft: 18, paddingRight: 6 },
  input: { ...text.input, minWidth: 0, paddingVertical: 11 },
  go: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.fill2, alignItems: 'center', justifyContent: 'center' },
  goOn: { backgroundColor: colors.ink },
});
