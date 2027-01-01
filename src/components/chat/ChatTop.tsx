import { useEffect, useRef, useState } from 'react';
import { chatDrafts } from '@/lib/chatDrafts';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Conversation, PublicProfile } from '@/domain/types';
import nb from '@/i18n/nb';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { ReplyBar, ShareHint } from './MessageExtras';
import { RecordingBar, useVoiceRecorder, type VoiceClip } from './Voice';
import { colors, fonts, radius, sizes } from '@/theme/theme';
import { ChatHead, ChatInput, chatStyles } from './ChatParts';
import { Avatar, Button, CategoryArt, Chip, FadeUp, Icon, IconButton, VerifiedIcon } from '@/components/ui';
import type { StatusTagTone } from '@/components/ui/Badges';
import type { CategoryId } from '@/theme/theme';

const C = nb.meld27.chat;

/* ---------- header (`.xch-hd`): who I talk to, then the oppdrag strip (`.xch-ctx`) ---------- */

const X = nb.xChat.chat;

/**
 * The header bar (Ny-Chat): ‹, face with the green «Aktiv nå» dot, the name (the screen's one header),
 * «Bekreftet med Vipps» and the status, ⋯. The face and name open the profile. When the person is not
 * active, the line under the name shows rating, reviews and jobs from the same profile record as Profil.
 */
export function ChatTopBar({
  c,
  profile,
  verified,
  online,
  typing,
  blocked,
  muted,
  onBack,
  onProfile,
  onMore,
  children,
}: {
  c: Conversation;
  /** useProfile(counterpart) – the one source for rating, reviews and jobs */
  profile?: PublicProfile;
  verified: boolean;
  online: boolean;
  typing: boolean;
  blocked: boolean;
  muted: boolean;
  onBack: () => void;
  onProfile: () => void;
  onMore: () => void;
  /** the oppdrag strip under the bar */
  children?: React.ReactNode;
}) {
  const facts = profile ? X.facts(profile.rating, profile.completedTasks ?? 0) : '';
  const status = blocked ? C.status.blocked : typing ? C.status.typing : online ? C.status.active : facts;
  const a11yStatus = blocked ? C.statusA11y.blocked : online && !typing ? C.statusA11y.active : status;
  return (
    <View style={styles.head}>
      <ChatHead
        onBack={onBack}
        face={<Avatar initials={c.counterpart.initials} uri={profile?.avatarUrl ?? c.counterpart.avatarUrl} seed={c.counterpart.id} size={sizes.chatHeadFace} ring={false} online={online && !blocked} />}
        title={c.counterpart.displayName}
        titleAfter={
          <>
            {verified ? (
              <View accessible accessibilityLabel={X.vipps}>
                <VerifiedIcon size={16} />
              </View>
            ) : null}
            {muted ? (
              <View accessible accessibilityLabel={C.mutedA11y}>
                <Icon name="belloff" size={16} color={colors.mute} />
              </View>
            ) : null}
          </>
        }
        sub={status || undefined}
        onWho={onProfile}
        whoA11y={X.whoA11y(c.counterpart.displayName, a11yStatus)}
        right={<IconButton icon="more" variant="flat" accessibilityLabel={C.options} onPress={onMore} />}
      />
      {children}
    </View>
  );
}

/* ---------- the oppdrag strip (`.xch-ctx`) ---------- */

/**
 * One warm strip for what the conversation is about: photo, title and where it stands
 * («Nytt tilbud · ca. 1 200 kr», «Avtalt · man 28. des kl. 10»). «Se tilbud» goes to the tilbud,
 * «Avtale» opens the avtale.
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
  title,
  imageUrl,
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
  /** a chat about an oppslag («Selges») shows the item, not the conversation's listing */
  title?: string;
  imageUrl?: string;
}) {
  const quiet = tone === 'plain';
  const shownTitle = title ?? c.listing.title;
  return (
    <View style={styles.ctx} testID={testID}>
      <Pressable accessibilityRole="link" accessibilityLabel={C.ctx.a11y(kind, shownTitle, line)} onPress={onOpen} style={styles.ctxLink}>
        <CategoryArt category={categorySlug} uri={imageUrl ?? c.listing.imageUrl} width={40} height={40} radius={radius.chatCtx} iconSize={20} />
        <View style={styles.ctxText}>
          <Text style={styles.ctxTitle} numberOfLines={1}>
            {shownTitle}
          </Text>
          <Text style={[styles.ctxLine, quiet && styles.ctxQuiet]} numberOfLines={1}>
            {line}
          </Text>
        </View>
      </Pressable>
      {action && onAction ? <Button label={action === 'agreement' ? X.ctx.agreement : X.ctx.seeOffer} variant="fill" size="sm" block={false} onPress={onAction} /> : null}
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
  // `.xch-qr`: hurtigsvar only while the field is empty
  const chips = can ? [] : [...suggested.map((q) => ({ q, kind: 's' as const })), ...myReplies.map((q) => ({ q, kind: 'm' as const })), ...replies.filter((q) => !suggested.includes(q) && !myReplies.includes(q)).map((q) => ({ q, kind: 'r' as const }))];

  if (voice.active) {
    return (
      <View style={[styles.composer, { paddingBottom: keyboardOpen ? 8 : Math.max(30, insets.bottom + 8) }]}>
        {above}
        <RecordingBar elapsedMs={voice.elapsedMs} onCancel={cancelVoice} onSend={() => void sendVoice()} />
      </View>
    );
  }
  return (
    <ChatInput
      value={value}
      onChangeText={change}
      onSend={submit}
      inputRef={input}
      placeholder={X.placeholder}
      accessibilityLabel={nb.xChat.inputLabel}
      sendLabel={nb.xChat.send}
      mic={!!onVoice}
      onMic={() => void startVoice()}
      left={<IconButton icon="plus" variant="flat" accessibilityLabel={X.attach} onPress={onAttach} />}
      above={
        <>
          {above}
          {chips.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={chatStyles.qr} accessibilityLabel={X.quickReplies}>
              {chips.map(({ q, kind }) => (
                <Chip
                  key={`${kind}-${q}`}
                  label={q}
                  size="sm"
                  onPress={() => onSend(q)}
                  onLongPress={kind === 'm' && onRemoveReply ? () => onRemoveReply(q) : undefined}
                  accessibilityHint={kind === 'm' ? nb.innboks.chat.removeReply : undefined}
                  accessibilityLabel={kind === 's' ? `${nb.innboks.chat.suggested}: ${q}` : kind === 'm' ? `${nb.innboks.chat.myReplies}: ${q}` : q}
                  style={chatStyles.qrChip}
                />
              ))}
            </ScrollView>
          ) : null}
          {replyTo ? <ReplyBar name={replyTo.name} preview={replyTo.preview} onCancel={() => onCancelReply?.()} /> : null}
          <ShareHint draft={value} hasAgreement={!!hasAgreement} />
        </>
      }
    />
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
  head: { zIndex: 6 },
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: colors.warm, boxShadow: `0 1px 0 ${colors.sand}`, zIndex: 4 },
  ctxLink: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  ctxText: { flex: 1, minWidth: 0 },
  ctxTitle: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18, color: colors.ink },
  ctxLine: { marginTop: 2, fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15, color: colors.limeDeep },
  ctxQuiet: { color: colors.mute },
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  pressed: { transform: [{ scale: 0.92 }] },
  bar2: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 4, paddingRight: 4, paddingLeft: 14, borderRadius: 14, backgroundColor: colors.bg },
  bar2White: { backgroundColor: colors.white },
  bar2Text: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.ink },
  bar2Link: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10 },
  bar2LinkText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink, textDecorationLine: 'underline' },
  bar2X: { width: 40, height: 40 },
  composer: { backgroundColor: colors.chatBg, paddingTop: 2, zIndex: 6 },
  qr: { gap: 8, paddingHorizontal: 10, paddingTop: 4, paddingBottom: 6 },
  qrChip: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, minHeight: 38, borderRadius: 19 },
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
