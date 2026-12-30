import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import nb from '@/i18n/nb';
import { categoryArtId } from '@/domain/categories';
import { apiClient } from '@/api/client';
import { chatKeys, useConversations, useListing, useReplyMinutes, useStartConversation } from '@/api/queries';
import { useSession } from '@/auth/session';
import { replyTime } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { colors, fonts, radius, screenPadding } from '@/theme/theme';
import { listingPrice } from '@/components/OppdragCard';
import { Image } from '@/components/ui/Image';
import { Avatar, Button, Chip, ErrorState, FadeUp, Icon, PaymentNote, RowSkeleton, ScaleIn, SubHeader, type IconName } from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

type Sent = { text: string; status: 'sending' | 'sent' | 'failed' };

const x = nb.xProfil.start;
const s27 = nb.oppf.start;
const MAX_MSG = 1000;
/** `.ss-in textarea` grows to this height, then scrolls. */
const INPUT_MAX_H = 120;
// A browser textarea starts two rows high; the composer starts as one line like the design and grows
// from there. Native multiline inputs already start at one line (numberOfLines would cap them on iOS).
const WEB_ONE_ROW = (Platform.OS === 'web' ? { rows: 1 } : {}) as object;

/**
 * Ny samtale (design/final-2027/source/Ny-StartSamtale.html), from an oppdrag or a «Tilbyr hjelp» post.
 * The conversation is created on the first message, so just opening the screen leaves nothing behind;
 * an existing conversation about the same post opens instead. One message is sent here – the rest of
 * the talk happens in the chat («Gå til samtalen»).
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
  const [sent, setSent] = useState<Sent | null>(null);
  const [convId, setConvId] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);

  // Already talking about this post → go straight to that conversation. Only from a list fetched on this visit: the
  // saved cache can still hold a conversation that is gone (deleted, or new ids after a reload), and following it ends
  // on «Noe gikk galt» instead of letting the person write. The saved cache is restored after mount (so
  // isFetchedAfterMount is already true for it) but keeps its old time, so compare the time instead.
  const [openedAt] = useState(() => Date.now());
  const fresh = conversations.dataUpdatedAt >= openedAt && !conversations.isPlaceholderData ? conversations.data : undefined;
  const existing = (fresh ?? []).find((c) => c.listing.id === listingId && c.lastMessagePreview);
  useEffect(() => {
    if (existing && !sent) router.replace(`/chat/${existing.id}`);
  }, [existing, sent, router]);

  const back = () => (router.canGoBack() ? router.back() : router.replace(`/oppdrag/${listingId}`));
  const header = <SubHeader title={x.title} onBack={back} line />;

  if (!listing) {
    return (
      <View style={styles.wrap}>
        {header}
        {isError || !isLoading ? (
          <ErrorState title={isError ? undefined : x.notFound} onRetry={() => void refetch()} />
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
  const price = listingPrice(listing);
  const place = listing.location.place || listing.location.municipality;
  const priceText = price.label === nb.card.budget ? `ca. ${price.value}` : [price.label, price.value].filter(Boolean).join(' ').toLowerCase();
  const meta = [owner.displayName, priceText, place].filter(Boolean).join(' · ');
  const photo = listing.images[0]?.url;
  const openers = offer ? s27.openersOffer : s27.openersTask(listing.task?.scheduledText ?? null);
  // one message from here; after that the button stays off (the design's `dis`) unless it failed
  const canSend = draft.trim().length > 0 && !sent;
  // the same record as every other screen (change log §3): rating and count from the owner's profile
  const rating = owner.rating?.count ? x.rating(owner.rating.average.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), owner.rating.count) : null;

  const deliver = async (text: string) => {
    try {
      let id = convId;
      if (!userId) throw new Error('not signed in');
      if (!id) {
        const conv = await startConversation.mutateAsync(listing.id);
        id = conv.id;
        setConvId(id);
      }
      await apiClient.sendMessage(id, text);
      qc.invalidateQueries({ queryKey: chatKeys.messages(id) });
      qc.invalidateQueries({ queryKey: ['conversations'] });
      setSent({ text, status: 'sent' });
    } catch {
      setSent({ text, status: 'failed' });
    }
  };

  const send = () => {
    const t = draft.trim().slice(0, MAX_MSG);
    if (!t || sent) return;
    setDraft('');
    setSent({ text: t, status: 'sending' });
    void deliver(t);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };

  const retry = () => {
    if (!sent) return;
    setSent({ text: sent.text, status: 'sending' });
    void deliver(sent.text);
  };

  // «Hei! Kan du måke i morgen tidlig?» – a suggestion is added to what is already written
  const addOpener = (o: string) => setDraft((d) => `${d.trim() ? d.trim() : x.hello} ${o}`.slice(0, MAX_MSG));

  const status = sent?.status === 'sending' ? x.sending : sent?.status === 'sent' ? x.sent(first) : x.failed;

  return (
    // padding on Android too: it draws edge-to-edge, so the window no longer shrinks for the keyboard
    <KeyboardAvoidingView style={styles.wrap} behavior="padding">
      {header}

      <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* `.ss-who` */}
        <View style={styles.who}>
          <ScaleIn>
            <Avatar initials={owner.initials} uri={owner.avatarUrl} seed={owner.id} size={84} />
          </ScaleIn>
          <Text style={styles.hello} {...HEADING_2}>{sent ? x.sentTo(first) : x.sayHi(first)}</Text>
          <View style={styles.vline}>
            <Icon name="verified" filled={false} size={14} color={colors.ok} />
            <Text style={styles.small}>{rating ? `${x.vipps} · ${rating}` : x.vipps}</Text>
          </View>
          {replyMinutes != null ? <Text style={[styles.small, styles.mt2]}>{nb.detail.replyWithin(replyTime(replyMinutes, true))}</Text> : null}
        </View>

        {/* `.ss-ctx` – the post this is about */}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={offer ? s27.seeOffer(listing.title) : s27.seeTask(listing.title)}
          onPress={() => safePush(`/oppdrag/${listing.id}`)}
          style={({ pressed }) => [styles.ctx, pressed && styles.dim]}
        >
          {photo ? (
            <Image source={{ uri: photo }} style={styles.ctxPh} resizeMode="cover" accessibilityIgnoresInvertColors />
          ) : (
            <View style={[styles.ctxPh, styles.ctxArt]}>
              <Icon name={categoryArtId(listing.category.slug) as IconName} size={24} color={colors.ink} />
            </View>
          )}
          <View style={styles.flex}>
            <Text style={styles.ctxTitle} numberOfLines={2}>
              {listing.title}
            </Text>
            <Text style={styles.ctxMeta} numberOfLines={1}>
              {meta}
            </Text>
          </View>
        </Pressable>

        {/* `.ss-safe` */}
        <View style={styles.safe}>
          <Icon name="shield" size={18} color={colors.ink2} />
          <Text style={[styles.safeText, styles.flex]}>{s27.note}</Text>
        </View>
        {/* rule 4: the card above shows a price */}
        <PaymentNote style={styles.pay} />

        {sent ? (
          <FadeUp style={styles.sentWrap}>
            <View style={styles.bubble}>
              <Text style={styles.bubbleText}>{sent.text}</Text>
            </View>
            <View style={styles.stRow}>
              <Text style={[styles.st, sent.status === 'failed' && styles.fail]}>{status}</Text>
              {sent.status === 'failed' ? (
                <Pressable accessibilityRole="button" onPress={retry} hitSlop={12}>
                  <Text style={[styles.st, styles.fail, styles.underline]}>{x.retry}</Text>
                </Pressable>
              ) : null}
            </View>
            {sent.status === 'sent' ? (
              <Button
                label={x.goToChat}
                variant="fill"
                size="sm"
                block={false}
                onPress={() => router.replace(convId ? `/chat/${convId}` : '/innboks')}
                style={styles.go}
              />
            ) : null}
          </FadeUp>
        ) : null}
      </ScrollView>

      {/* `.ss-sug` – until the message is sent */}
      {!sent ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.sugRow}
          contentContainerStyle={styles.sug}
          keyboardShouldPersistTaps="handled"
          accessibilityLabel={x.suggestions}
        >
          {openers.map((o) => (
            <Chip key={o} label={o} onPress={() => addOpener(o)} />
          ))}
        </ScrollView>
      ) : null}

      {/* `.ss-in` */}
      <View style={[styles.composer, { paddingBottom: Math.max(30, insets.bottom + 12) }]}>
        <TextInput
          value={draft}
          onChangeText={(v) => setDraft(v.slice(0, MAX_MSG))}
          onSubmitEditing={send}
          multiline
          {...WEB_ONE_ROW}
          submitBehavior="submit"
          returnKeyType="send"
          placeholder={x.placeholder(first)}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={x.inputLabel(first)}
          style={styles.input}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={x.send}
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={send}
          style={[styles.sendBtn, canSend && styles.sendOn]}
        >
          <Icon name="send" size={20} color={canSend ? colors.lime : colors.mute} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.75 },
  mt2: { marginTop: 2 },
  skel: { marginTop: 20 },
  content: { flexGrow: 1, paddingHorizontal: screenPadding, paddingBottom: 20 },
  // `.ss-who`
  who: { alignItems: 'center', paddingTop: 24, paddingBottom: 8 },
  hello: { marginTop: 12, fontFamily: fonts.display, fontSize: 22, lineHeight: 26.4, color: colors.ink, textAlign: 'center' },
  vline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6 },
  small: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 17.55, color: colors.mute, textAlign: 'center', flexShrink: 1 },
  // `.ss-ctx`
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, padding: 12, borderRadius: radius.l, borderWidth: 1, borderColor: colors.ringCard },
  ctxPh: { width: 52, height: 52, borderRadius: 12, backgroundColor: colors.warm },
  ctxArt: { alignItems: 'center', justifyContent: 'center' },
  ctxTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  ctxMeta: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  // `.ss-safe`
  safe: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  safeText: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.ink2 },
  pay: { marginTop: 14 },
  // `.ss-sent` sits at the bottom of the scroll area (margin-top: auto)
  sentWrap: { marginTop: 'auto', paddingTop: 20, alignItems: 'flex-end' },
  bubble: { maxWidth: '80%', paddingVertical: 12, paddingHorizontal: 16, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: 20, borderBottomRightRadius: 6, backgroundColor: colors.ink },
  bubbleText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.white },
  stRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  st: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 15, color: colors.mute },
  fail: { color: colors.danger },
  underline: { textDecorationLine: 'underline' },
  go: { marginTop: 10 },
  // `.ss-sug`
  sugRow: { flexGrow: 0 },
  sug: { gap: 8, paddingHorizontal: screenPadding, paddingBottom: 10 },
  // `.ss-in`
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingTop: 10, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    maxHeight: INPUT_MAX_H,
    borderRadius: 23,
    paddingTop: 13,
    paddingBottom: 13,
    paddingHorizontal: 16,
    backgroundColor: colors.line2,
    fontFamily: fonts.body,
    fontSize: 15.5,
    lineHeight: 20.9,
    color: colors.ink,
  },
  sendBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  sendOn: { backgroundColor: colors.ink },
});
