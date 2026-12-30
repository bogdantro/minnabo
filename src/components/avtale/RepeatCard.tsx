import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { AgreementSnapshot } from '@/domain/types';
import { REPEAT_CHOICES, monthEnds, type RepeatEvery } from '@/domain/repeat';
import { useSetAgreementRepeat } from '@/api/queries';
import { monthYear } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { colors, radius, sizes, text } from '@/theme/theme';
import { Button, Chip, Sheet } from '@/components/ui';

/** How many month ends «Til og med» offers (`EN` in Ny-Avtale: three months, then «Ingen sluttdato»). */
const MONTHS = 3;

/**
 * «Gjør avtalen fast» (0101; final 2027 Ny-Avtale `sFix`): how often and until when. The other person must
 * accept; one review for the whole season, after it ends. Also changes an active season («Lagre endring»).
 */
export function RepeatSheet({
  visible,
  onClose,
  proposalId,
  agreement,
  first,
}: {
  visible: boolean;
  onClose: () => void;
  proposalId: string;
  agreement: AgreementSnapshot;
  first: string;
}) {
  const t = nb.xa.ag;
  const save = useSetAgreementRepeat(proposalId);
  const editing = !!agreement.repeatEveryDays;
  // never a season end before the first time
  const firstDay = (agreement.scheduledAt ?? '').slice(0, 10);
  const ends = monthEnds(MONTHS + 1)
    .filter((d) => d >= firstDay)
    .slice(0, MONTHS);
  const [every, setEvery] = useState<RepeatEvery>((agreement.repeatEveryDays as RepeatEvery | undefined) ?? 7);
  const [until, setUntil] = useState<string | null>(editing ? (agreement.repeatUntil ?? null) : (ends[0] ?? null));

  const submit = () => {
    save.mutate(
      { everyDays: every, until },
      {
        onSuccess: () => {
          haptics.success();
          onClose();
          toast.success(t.fixToast(first), { icon: 'check' });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };

  return (
    <Sheet visible={visible} onClose={() => !save.isPending && onClose()} title={t.fixTitle} testID="repeat-sheet">
      <Text style={[text.meta, styles.sub]}>{t.fixSub(first)}</Text>
      <Text style={[text.xaFactB, styles.lab, styles.mt10]}>{t.fixHow}</Text>
      {/* `.mg-fed`: three 48 px buttons, ink when picked */}
      <View style={styles.fed} accessibilityRole="radiogroup" accessibilityLabel={t.fixHow}>
        {REPEAT_CHOICES.map((d) => {
          const on = every === d;
          return (
            <Pressable
              key={d}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => setEvery(d)}
              style={[styles.fedBtn, on && styles.fedOn]}
            >
              <Text style={[text.xaFactB, on && styles.onText]} numberOfLines={1}>
                {t.fixEvery[d]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[text.xaFactB, styles.lab, styles.mt16]}>{t.fixUntil}</Text>
      <View style={styles.chips}>
        {ends.map((d) => (
          <Chip key={d} label={t.fixMonth(monthYear(`${d}T12:00:00`).split(' ')[0])} selected={until === d} onPress={() => setUntil(d)} />
        ))}
        <Chip label={t.fixNoEnd} selected={until === null} onPress={() => setUntil(null)} />
      </View>
      <Text style={[text.meta, styles.mt16]}>{nb.fast.seasonNote}</Text>
      <Button label={editing ? t.fixSave : t.fixSend(first)} loading={save.isPending} onPress={submit} style={styles.mt18} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sub: { marginBottom: 6 },
  lab: { marginBottom: 8 },
  mt10: { marginTop: 10 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fed: { flexDirection: 'row', gap: 8 },
  // `.mg-fed button`: 48 high, radius 14, #CFD1D8 ring; on = ink
  fedBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: sizes.minTouch + 4,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.xaChkBox,
    borderWidth: 1,
    borderColor: colors.ringChip,
    backgroundColor: colors.white,
  },
  fedOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  onText: { color: colors.white },
});
