import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ThankCard, ThankCardKind } from '@/domain/types';
import { useProfile, useSendThankCard, useThankCards } from '@/api/queries';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import nb from '@/i18n/nb';
import { colors, radius, shadow, text } from '@/theme/theme';
import { Button, Chip, Icon, Sheet, type IconKey } from '@/components/ui';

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

/** The order of the chips on «Send takkekort» (Ny-Fullforing `.ff-card`); «Reddet dagen» is picked to start with. */
const SHEET_ORDER: ThankCardKind[] = ['SAVED', 'PRECISE', 'TIDY', 'STRONG', 'KIND'];

/**
 * «Send takkekort» after a finished job (design/final-2027 Ny-Fullforing): pick a card, see it, send.
 * Information sheet, so it keeps its ✕. `fromFirst` signs the preview («Takk fra Mari for hjelpen»).
 */
export function ThankCardSheet({
  visible,
  onClose,
  proposalId,
  toProfileId,
  first,
  fromFirst,
  onSent,
}: {
  visible: boolean;
  onClose: () => void;
  proposalId: string;
  toProfileId: string;
  first: string;
  fromFirst?: string;
  onSent: () => void;
}) {
  const send = useSendThankCard(toProfileId);
  const [pick, setPick] = useState<ThankCardKind>('SAVED');
  const t = nb.xEtter.ff;

  const submit = () => {
    if (send.isPending) return;
    send.mutate(
      { proposalId, card: pick },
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
    <Sheet visible={visible} onClose={() => !send.isPending && onClose()} title={t.cardTitle} subtitle={t.cardSub(first)}>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t.cardsLabel}>
        {SHEET_ORDER.map((id) => (
          <Chip
            key={id}
            label={nb.thanks.cards[id]}
            selected={pick === id}
            role="radio"
            onPress={() => {
              haptics.select();
              setPick(id);
            }}
          />
        ))}
      </View>
      {/* `.ff-prev` – the card as Jonas will see it */}
      <View style={styles.preview}>
        <Text style={[text.ffCardTitle, styles.center]}>{nb.thanks.cards[pick]}</Text>
        <Text style={[text.ffCardSub, styles.center, styles.mt6]}>{t.cardFrom(fromFirst ?? '')}</Text>
      </View>
      <Button label={t.send} loading={send.isPending} loadingLabel={t.sending} onPress={submit} style={styles.sendBtn} />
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
  preview: { marginTop: 14, padding: 20, borderRadius: radius.card, backgroundColor: colors.ink },
  center: { textAlign: 'center' },
  mt6: { marginTop: 6 },
  sendBtn: { marginTop: 16 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  msg: { marginVertical: 2 },
});
