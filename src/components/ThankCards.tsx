import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ThankCard, ThankCardKind } from '@/domain/types';
import { useProfile, useSendThankCard, useThankCards } from '@/api/queries';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import nb from '@/i18n/nb';
import { colors, radius, shadow, text } from '@/theme/theme';
import { Button, Chip, Icon, Input, Sheet, type IconKey } from '@/components/ui';

const MESSAGE_MAX = 200;
/** On the profile: the newest, the rest is a number. */
const SHOWN = 3;

const CARDS: { id: ThankCardKind; icon: IconKey; bg: string; fg: string }[] = [
  { id: 'KIND', icon: 'heart', bg: colors.savedBg, fg: colors.heart },
  { id: 'SAVED', icon: 'star', bg: colors.warnTint, fg: colors.warn },
  { id: 'STRONG', icon: 'zap', bg: colors.limeTint, fg: colors.limeDeep },
  { id: 'PRECISE', icon: 'clock', bg: colors.cyanTint, fg: colors.cyanDeep },
  { id: 'TIDY', icon: 'sparkle', bg: colors.lavenderTint, fg: colors.lavender },
];
const cardOf = (k: ThankCardKind) => CARDS.find((c) => c.id === k) ?? CARDS[0];

/** «Send takkekort» after a finished job (Fullforing.dc.html): pick a card, add a line, send. */
export function ThankCardSheet({
  visible,
  onClose,
  proposalId,
  toProfileId,
  first,
  onSent,
}: {
  visible: boolean;
  onClose: () => void;
  proposalId: string;
  toProfileId: string;
  first: string;
  onSent: () => void;
}) {
  const send = useSendThankCard(toProfileId);
  const [pick, setPick] = useState<ThankCardKind | null>(null);
  const [message, setMessage] = useState('');
  const t = nb.etter.ff;

  const submit = () => {
    if (!pick || send.isPending) return;
    send.mutate(
      { proposalId, card: pick, message: message.trim() || undefined },
      {
        onSuccess: () => {
          haptics.success();
          onSent();
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: 112 }),
      },
    );
  };
  return (
    <Sheet visible={visible} onClose={() => !send.isPending && onClose()} title={t.thanksTitle(first)} subtitle={t.thanksHint}>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t.cardsLabel}>
        {CARDS.map((c) => (
          <Chip
            key={c.id}
            label={nb.thanks.cards[c.id]}
            selected={pick === c.id}
            onPress={() => {
              haptics.select();
              setPick(c.id);
            }}
          />
        ))}
      </View>
      <Input
        value={message}
        onChangeText={(v) => setMessage(v.slice(0, MESSAGE_MAX))}
        placeholder={t.msgPh}
        multiline
        maxLength={MESSAGE_MAX}
        accessibilityLabel={t.msgLabel}
        containerStyle={styles.msgBox}
        style={styles.msgInput}
      />
      {/* looks off until a card is picked, but stays tappable like every 2027 main button */}
      <Button label={t.send} inactive={!pick} loading={send.isPending} loadingLabel={t.sending} onPress={submit} style={styles.sendBtn} />
    </Sheet>
  );
}

function ThankRow({ card }: { card: ThankCard }) {
  const from = useProfile(card.fromProfileId).data;
  const c = cardOf(card.card);
  return (
    <View style={styles.row}>
      <View style={[styles.rowIcon, { backgroundColor: c.bg }]}>
        <Icon name={c.icon} size={18} color={c.fg} />
      </View>
      <View style={styles.flex}>
        <Text style={text.label}>{nb.thanks.cards[card.card]}</Text>
        {card.message ? <Text style={[text.body, styles.msg]}>{`«${card.message}»`}</Text> : null}
        <Text style={text.meta}>{(from?.displayName ?? '').split(' ')[0] || nb.questions.neighbour}</Text>
      </View>
    </View>
  );
}

/** «Takk fra naboer» on a profile. Nothing at all until there is a card. */
export function ProfileThanks({ profileId, style }: { profileId: string; style?: StyleProp<ViewStyle> }) {
  const cards = useThankCards(profileId).data ?? [];
  if (!cards.length) return null;
  const rest = cards.length - SHOWN;
  return (
    <View style={[styles.box, shadow.card, style]}>
      <Text style={[text.label, styles.title]}>{nb.thanks.profileTitle(cards.length)}</Text>
      {cards.slice(0, SHOWN).map((c) => (
        <ThankRow key={c.id} card={c} />
      ))}
      {rest > 0 ? <Text style={text.meta}>{nb.thanks.more(rest)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  box: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 10 },
  title: { fontSize: 15.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  msgBox: { marginTop: 16 },
  msgInput: { minHeight: 92 },
  sendBtn: { marginTop: 18 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  msg: { marginVertical: 2 },
});
