import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Proposal } from '@/domain/types';
import { formatPrice } from '@/domain/price';
import nb from '@/i18n/nb';
import { midLine } from '@/lib/midLine';
import { colors, fonts, radius, sizes } from '@/theme/theme';
import { Button, Checkbox, PaymentNote, Pill, Sheet, type PillTone } from '@/components/ui';

const O = nb.xChat.chat.offer;
const A = nb.xChat.chat.accept;

export type ChatOfferState = 'pending' | 'accepted' | 'declined' | 'withdrawn';

/**
 * `.xch-offer` (Ny-Chat): a tilbud in the thread. «Tilbud fra Jonas» with a pill, the price, when and
 * how long, the helper's note, then Avslå / Godta for the one it is sent to, or «Se avtalen» once
 * accepted. The short payment note sits under the buttons (product rule: near every price).
 */
export function ChatOfferCard({
  p,
  mineSent,
  first,
  state,
  canRespond,
  pendingLabel,
  closedSub,
  onAccept,
  onDecline,
  onAgreement,
}: {
  p: Proposal;
  mineSent: boolean;
  /** the other person's first name */
  first: string;
  state: ChatOfferState;
  canRespond: boolean;
  /** «Venter» states the server knows about: on hold, expired, waiting for a change */
  pendingLabel?: string;
  /** a line under a closed tilbud («Trukket av Jonas», «Emma takket nei») */
  closedSub?: string;
  onAccept: () => void;
  onDecline: () => void;
  onAgreement?: () => void;
}) {
  const pill: { label: string; tone: PillTone } =
    state === 'accepted'
      ? { label: O.accepted, tone: 'green' }
      : state === 'withdrawn'
        ? { label: O.withdrawn, tone: 'sand' }
        : state === 'declined'
          ? { label: O.declined, tone: 'sand' }
          : { label: pendingLabel ?? (canRespond ? O.waitingYou : O.waitingThem), tone: 'lime' };
  const meta = [p.scheduledText, midLine(p.durationText)].filter(Boolean).join(' · ');
  return (
    <View style={[styles.card, mineSent ? styles.mine : styles.theirs]} testID="chat-offer">
      <View style={styles.head}>
        <Text style={styles.from} numberOfLines={1}>
          {mineSent ? O.fromMe : O.from(first)}
        </Text>
        <Pill label={pill.label} tone={pill.tone} size="sm" />
      </View>
      <Text style={[styles.price, state !== 'pending' && state !== 'accepted' && styles.closed]}>{formatPrice(p.price)}</Text>
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      {p.message ? <Text style={styles.msg}>{`«${p.message}»`}</Text> : null}
      {p.caveats ? <Text style={styles.msg}>{p.caveats}</Text> : null}
      {closedSub && state !== 'pending' && state !== 'accepted' ? <Text style={styles.meta}>{closedSub}</Text> : null}
      {canRespond && state === 'pending' ? (
        <View style={styles.actions}>
          <Button label={O.decline} variant="outline" size="sm" block={false} onPress={onDecline} style={styles.flex} />
          <Button label={O.accept} size="sm" block={false} onPress={onAccept} style={styles.flex} />
        </View>
      ) : null}
      {state === 'accepted' && onAgreement ? <Button label={O.seeAgreement} variant="fill" size="sm" onPress={onAgreement} style={styles.mt14} /> : null}
      <PaymentNote short style={styles.mt12} />
    </View>
  );
}

/** «Godta tilbudet?» – the summary and a box to tick before «Godta» works (Ny-Chat). */
export function AcceptOfferSheet({
  proposal,
  first,
  busy,
  onClose,
  onConfirm,
}: {
  proposal: Proposal | null;
  first: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const [shownFor, setShownFor] = useState<string | null>(null);
  // a new tilbud starts unticked (set during render, not in an effect – React Compiler rule)
  if ((proposal?.id ?? null) !== shownFor) {
    setShownFor(proposal?.id ?? null);
    setChecked(false);
  }
  const summary = proposal ? [formatPrice(proposal.price), midLine(proposal.scheduledText)].filter(Boolean).join(' · ') : '';
  return (
    <Sheet visible={!!proposal} onClose={() => !busy && onClose()} title={A.title}>
      <Text style={styles.body}>{A.body(summary)}</Text>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => setChecked(!checked)} style={styles.chk}>
        <Checkbox checked={checked} />
        <Text style={styles.chkText}>{A.check(first)}</Text>
      </Pressable>
      <Button label={A.confirm} disabled={!checked} loading={busy} onPress={onConfirm} style={styles.mt16} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  card: {
    width: sizes.chatCard,
    maxWidth: '86%',
    marginTop: 8,
    marginBottom: 8,
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderRadius: radius.chatBubble,
    backgroundColor: colors.white,
    boxShadow: `inset 0 0 0 1px ${colors.ringIb}`,
  },
  theirs: { marginLeft: 36, alignSelf: 'flex-start' },
  mine: { alignSelf: 'flex-end' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  from: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 17, color: colors.mute },
  price: { marginTop: 8, fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.ink },
  closed: { color: colors.mute, textDecorationLine: 'line-through' },
  meta: { marginTop: 4, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.ink2 },
  msg: { marginTop: 8, fontFamily: fonts.body, fontStyle: 'italic', fontSize: 13.5, lineHeight: 19, color: colors.mute },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.mute },
  chk: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, marginTop: 14 },
  chkText: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 20, color: colors.ink },
});
