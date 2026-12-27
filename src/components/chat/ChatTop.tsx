import { useEffect, useRef, useState } from 'react';
import { chatDrafts } from '@/lib/chatDrafts';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Conversation } from '@/domain/types';
import nb from '@/i18n/nb';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { ReplyBar, ShareHint } from './MessageExtras';
import { RecordingBar, useVoiceRecorder, type VoiceClip } from './Voice';
import { colors, fonts, shadow } from '@/theme/theme';
import { Avatar, Button, CategoryArt, Chip, FadeUp, Icon, IconButton, StatusTag, VerifiedIcon } from '@/components/ui';
import type { StatusTagTone } from '@/components/ui/Badges';
import type { CategoryId } from '@/theme/theme';

const C = nb.meld27.chat;

/* ---------- header (`.ch-h`): who I talk to, and the oppdrag card under it ---------- */

export function ChatTopBar({
  c,
  verified,
  online,
  typing,
  blocked,
  muted,
  onBack,
  onMore,
  children,
}: {
  c: Conversation;
  verified: boolean;
  online: boolean;
  typing: boolean;
  blocked: boolean;
  muted: boolean;
  onBack: () => void;
  onMore: () => void;
  /** `.ch-top`: the oppdrag card, the pinned message, the address and the notes */
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const status = blocked ? C.status.blocked : typing ? C.status.typing : online ? C.status.active : '';
  const a11yStatus = blocked ? C.statusA11y.blocked : online ? C.statusA11y.active : '';
  return (
    <View style={styles.head}>
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="back" variant="ghost" accessibilityLabel={nb.chat.back} onPress={onBack} />
        {/* the whole name is a button: it opens the same menu as «…» */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={C.whoA11y(c.counterpart.displayName, a11yStatus || status)}
          onPress={onMore}
          style={({ pressed }) => [styles.who, pressed && styles.whoPressed]}
        >
          <Avatar initials={c.counterpart.initials} uri={c.counterpart.avatarUrl} seed={c.counterpart.id} size={40} ring={false} online={online && !blocked} />
          <View style={styles.whoText}>
            <View style={styles.nmRow}>
              <Text style={styles.nm} numberOfLines={1}>
                {c.counterpart.displayName}
              </Text>
              {verified ? <VerifiedIcon size={16} /> : null}
              {muted ? (
                <View accessible accessibilityLabel={C.mutedA11y}>
                  <Icon name="belloff" size={16} color={colors.mute} />
                </View>
              ) : null}
            </View>
            {status ? <Text style={[styles.st, online && !blocked && !typing && styles.stOn]}>{status}</Text> : null}
          </View>
        </Pressable>
        <IconButton icon="more" variant="ghost" accessibilityLabel={C.options} onPress={onMore} />
      </View>
      {children ? <View style={styles.top}>{children}</View> : null}
    </View>
  );
}

/* ---------- the oppdrag card (`.ch-ctx`) ---------- */

/**
 * One card for what the conversation is about: photo, title and where it stands
 * («Nytt tilbud · 600 kr», «Avtalt · i morgen kl. 17:00»). «Se tilbud» scrolls to the tilbud,
 * «Se avtale» opens the avtale. It replaces the old oppdrag strip and the green avtale banner.
 */
export function ContextCard({
  c,
  categorySlug,
  kind,
  line,
  tone,
  action,
  onOpen,
  onAction,
  testID,
}: {
  c: Conversation;
  categorySlug: CategoryId;
  kind: string;
  line: string;
  tone: StatusTagTone;
  action?: 'offer' | 'agreement';
  onOpen: () => void;
  onAction?: () => void;
  testID?: string;
}) {
  return (
    <View style={styles.ctx} testID={testID}>
      <Pressable accessibilityRole="link" accessibilityLabel={C.ctx.a11y(kind, c.listing.title, line)} onPress={onOpen} style={styles.ctxLink}>
        <CategoryArt category={categorySlug} uri={c.listing.imageUrl} width={48} height={48} radius={13} iconSize={22} />
        <View style={styles.ctxText}>
          <Text style={styles.ctxTitle} numberOfLines={1}>
            {c.listing.title}
          </Text>
          <StatusTag label={line} tone={tone} style={styles.shrink} />
        </View>
      </Pressable>
      {action === 'agreement' && onAction ? (
        <Button label={C.ctx.seeAgreement} variant="ink" size="sm" block={false} onPress={onAction} style={styles.ctxBtn} />
      ) : action === 'offer' && onAction ? (
        <Button label={C.ctx.seeOffer} variant="white" size="sm" block={false} onPress={onAction} style={styles.ctxBtn} />
      ) : null}
    </View>
  );
}

/* ---------- a grey bar in the header or over the composer (`.ch-bar2`) ---------- */

export function InfoBar({
  icon,
  children,
  onClose,
  closeLabel,
  linkLabel,
  onLink,
  white = false,
  right,
  testID,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  children: React.ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  linkLabel?: string;
  onLink?: () => void;
  white?: boolean;
  /** e.g. «Opphev» on the blocked bar */
  right?: React.ReactNode;
  testID?: string;
}) {
  return (
    <FadeUp>
      <View style={[styles.bar2, white && styles.bar2White]} testID={testID}>
        <Icon name={icon} size={16} color={colors.mute} />
        <View style={styles.flex}>{children}</View>
        {linkLabel && onLink ? (
          <Pressable accessibilityRole="button" onPress={onLink} style={styles.bar2Link} hitSlop={6}>
            <Text style={styles.bar2LinkText}>{linkLabel}</Text>
          </Pressable>
        ) : null}
        {right}
        {onClose && closeLabel ? <IconButton icon="x" iconSize={16} variant="ghost" accessibilityLabel={closeLabel} onPress={onClose} style={styles.bar2X} /> : null}
      </View>
    </FadeUp>
  );
}

export function PinBar({ textValue, onUnpin }: { textValue: string; onUnpin: () => void }) {
  return (
    <InfoBar icon="pinned" onClose={onUnpin} closeLabel={nb.chat.unpinA11y}>
      <Text style={styles.bar2Text} numberOfLines={1}>
        {textValue}
      </Text>
    </InfoBar>
  );
}

/* ---------- composer (`.ch-comp`) ---------- */

export function Composer({
  first,
  onSend,
  onAttach,
  onCamera,
  onTyping,
  replies,
  onVoice,
  replyTo,
  onCancelReply,
  hasAgreement,
  conversationId,
  myReplies = [],
  suggested = [],
  onSaveReply,
  onRemoveReply,
  above,
}: {
  first: string;
  /** keeps unsent text as a draft (0109) */
  conversationId?: string;
  /** «Mine hurtigsvar» (0109), first in the row */
  myReplies?: string[];
  /** «Forslag» to the last message (0109) */
  suggested?: string[];
  onSaveReply?: (text: string) => void;
  onRemoveReply?: (text: string) => void;
  /** set while answering a specific message */
  replyTo?: { name: string; preview: string } | null;
  onCancelReply?: () => void;
  /** before an avtale we warn about sharing an address or a number too early */
  hasAgreement?: boolean;
  onSend: (t: string) => void;
  onAttach: () => void;
  /** the camera inside the empty field: one tap to take and send a photo */
  onCamera?: () => void;
  onTyping?: () => void;
  /** Hurtigsvar for where the conversation is (see domain/quickReplies) */
  replies: string[];
  /** a finished talemelding; without it there is no microphone */
  onVoice?: (clip: VoiceClip) => void;
  /** bars that sit over the text field, like «Sendes i morgen kl. 08» */
  above?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardVisible();
  const [value, setValue] = useState(() => (conversationId ? chatDrafts.get(conversationId) : ''));
  const lastPing = useRef(0);
  const input = useRef<TextInput>(null);
  const can = value.trim().length > 0;
  // «Svar»: straight to the keyboard
  useEffect(() => {
    if (replyTo) input.current?.focus();
  }, [replyTo]);

  const change = (v: string) => {
    setValue(v);
    if (conversationId) chatDrafts.set(conversationId, v);
    if (v && onTyping && Date.now() - lastPing.current > 2000) {
      lastPing.current = Date.now();
      onTyping();
    }
  };
  const submit = () => {
    const t = value.trim();
    if (!t) return;
    onSend(t);
    setValue('');
    if (conversationId) chatDrafts.set(conversationId, '');
  };

  // ---- talemelding: the round button is a microphone while the text field is empty
  const voice = useVoiceRecorder();
  const startVoice = async () => {
    const r = await voice.start();
    if (r === 'denied') toast.error(nb.chat.voiceDenied, { icon: 'mic', action: { label: nb.chat.voiceOpenSettings, onPress: () => void Linking.openSettings() } });
    else if (r === 'failed') toast.error(nb.chat.voiceFailed, { icon: 'mic' });
  };
  const sendVoice = async () => {
    const clip = await voice.finish().catch(() => null);
    if (!clip) {
      toast.info(nb.chat.voiceTooShort, { icon: 'mic' });
      return;
    }
    haptics.success();
    onVoice?.(clip);
  };
  const cancelVoice = () => {
    void voice.cancel();
    haptics.light();
    toast.info(nb.chat.voiceCancelled, { icon: 'trash' });
  };
  const showMic = !!onVoice && !can;

  return (
    <View style={[styles.composer, { paddingBottom: keyboardOpen ? 10 : Math.max(28, insets.bottom + 10) }]}>
      {above}
      {replies.length || myReplies.length || suggested.length || (onSaveReply && can) ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.qr}
          accessibilityLabel={nb.chat.quickRepliesLabel}
        >
          {/* what I typed can become one of «Mine hurtigsvar» */}
          {onSaveReply && can && !myReplies.includes(value.trim()) ? (
            <Chip label={nb.innboks.chat.saveReply} icon="bookmark" size="sm" onPress={() => onSaveReply(value.trim())} style={styles.qrChip} />
          ) : null}
          {suggested.map((q) => (
            <Chip key={`s-${q}`} label={q} size="sm" onPress={() => onSend(q)} accessibilityLabel={`${nb.innboks.chat.suggested}: ${q}`} style={styles.qrChip} />
          ))}
          {myReplies.map((q) => (
            <Chip
              key={`m-${q}`}
              label={q}
              icon="bookmark"
              size="sm"
              onPress={() => onSend(q)}
              onLongPress={onRemoveReply ? () => onRemoveReply(q) : undefined}
              accessibilityHint={nb.innboks.chat.removeReply}
              accessibilityLabel={`${nb.innboks.chat.myReplies}: ${q}`}
              style={styles.qrChip}
            />
          ))}
          {replies.filter((q) => !suggested.includes(q) && !myReplies.includes(q)).map((q) => (
            <Chip key={q} label={q} size="sm" onPress={() => onSend(q)} accessibilityLabel={q} style={styles.qrChip} />
          ))}
        </ScrollView>
      ) : null}
      {replyTo ? <ReplyBar name={replyTo.name} preview={replyTo.preview} onCancel={() => onCancelReply?.()} /> : null}
      <ShareHint draft={value} hasAgreement={!!hasAgreement} />
      {voice.active ? (
        <RecordingBar elapsedMs={voice.elapsedMs} onCancel={cancelVoice} onSend={() => void sendVoice()} />
      ) : (
        <View style={styles.crow}>
          <IconButton icon="plus" variant="ghost" accessibilityLabel={nb.chat.attachA11y} onPress={onAttach} />
          <View style={[styles.field, shadow.card]}>
            <TextInput
              ref={input}
              value={value}
              onChangeText={change}
              onSubmitEditing={submit}
              returnKeyType="send"
              placeholder={C.placeholder}
              placeholderTextColor={colors.mute}
              accessibilityLabel={nb.chat.composerA11y(first)}
              style={styles.input}
            />
            {!can && onCamera ? (
              <Pressable accessibilityRole="button" accessibilityLabel={C.camera} onPress={onCamera} style={styles.cam} hitSlop={4}>
                <Icon name="camera" size={21} color={colors.mute} />
              </Pressable>
            ) : null}
          </View>
          {showMic ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={nb.chat.voiceRecord}
              onPress={() => void startVoice()}
              style={({ pressed }) => [styles.go, pressed && styles.pressed]}
              testID="voice-record"
            >
              <Icon name="mic" size={21} color={colors.white} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={nb.chat.sendMessageA11y}
              accessibilityState={{ disabled: !can }}
              disabled={!can}
              onPress={submit}
              style={({ pressed }) => [styles.go, !can && styles.goOff, pressed && styles.pressed]}
            >
              <Icon name="send" size={21} color={can ? colors.lime : colors.mute} />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

/** «Du har blokkert Jonas.» with «Opphev» where the text field was. */
export function BlockedBar({ first, onUnblock }: { first: string; onUnblock: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.composer, { paddingBottom: Math.max(28, insets.bottom + 10) }]}>
      <View style={styles.blockedWrap}>
        <InfoBar
          icon="ban"
          white
          right={<Button label={C.unblock} variant="white" size="sm" block={false} onPress={onUnblock} accessibilityLabel={nb.chat.unblockTitle} />}
        >
          <Text style={styles.bar2Text}>{C.blocked(first)}</Text>
        </InfoBar>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  pressed: { transform: [{ scale: 0.92 }] },
  head: { backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line, zIndex: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingBottom: 6 },
  who: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2, paddingHorizontal: 4, borderRadius: 14 },
  whoPressed: { backgroundColor: colors.pressTint },
  whoText: { flex: 1, minWidth: 0, gap: 3 },
  nmRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nm: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 20, color: colors.ink, flexShrink: 1 },
  st: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16, color: colors.mute },
  stOn: { color: colors.ok },
  top: { gap: 8, paddingTop: 2, paddingHorizontal: 12, paddingBottom: 12 },
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 18, backgroundColor: colors.bg },
  ctxLink: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  ctxText: { flex: 1, minWidth: 0, gap: 5 },
  ctxTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  ctxBtn: { height: 40, paddingHorizontal: 16 },
  bar2: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 4, paddingRight: 4, paddingLeft: 14, borderRadius: 14, backgroundColor: colors.bg },
  bar2White: { backgroundColor: colors.white },
  bar2Text: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.ink },
  bar2Link: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10 },
  bar2LinkText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink, textDecorationLine: 'underline' },
  bar2X: { width: 40, height: 40 },
  composer: { backgroundColor: colors.chatBg, paddingTop: 2, zIndex: 6 },
  qr: { gap: 8, paddingHorizontal: 10, paddingTop: 4, paddingBottom: 6 },
  qrChip: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, height: 38, borderRadius: 19 },
  crow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, paddingTop: 4, paddingRight: 10, paddingLeft: 4 },
  field: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    borderRadius: 23,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 3,
  },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 10, fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  cam: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  go: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  goOff: { backgroundColor: colors.fill2 },
  blockedWrap: { marginTop: 8, marginHorizontal: 12 },
});
