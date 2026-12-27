import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { AgreementSnapshot } from '@/domain/types';
import { REPEAT_CHOICES, monthEnds, type RepeatEvery } from '@/domain/repeat';
import { useSetAgreementRepeat } from '@/api/queries';
import { monthYear } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { text } from '@/theme/theme';
import { Button, Chip, Segmented, Sheet } from '@/components/ui';

/**
 * «Gjør avtalen fast» (0101, Avtale 2027 «Mer» sheet): how often and for how long.
 * One review for the whole season, after it ends. Also used to change an active season.
 */
export function RepeatSheet({ visible, onClose, proposalId, agreement }: { visible: boolean; onClose: () => void; proposalId: string; agreement: AgreementSnapshot }) {
  const t = nb.fast;
  const save = useSetAgreementRepeat(proposalId);
  const [every, setEvery] = useState<RepeatEvery>((agreement.repeatEveryDays as RepeatEvery | undefined) ?? 7);
  const [until, setUntil] = useState<string | null>(agreement.repeatUntil ?? null);
  // never a season end before the first time
  const firstDay = (agreement.scheduledAt ?? '').slice(0, 10);
  const ends = monthEnds(4).filter((d) => d >= firstDay);

  const submit = () => {
    save.mutate(
      { everyDays: every, until },
      {
        onSuccess: () => {
          haptics.success();
          onClose();
          toast.success(t.savedToast(t.everyShort[every]), { icon: 'repeat', bottom: 150 });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: 150 }),
      },
    );
  };

  return (
    <Sheet visible={visible} onClose={() => !save.isPending && onClose()} title={t.sheetTitle}>
      <View style={styles.sheet}>
        <Text style={[text.tLabel, styles.label]}>{t.howOften}</Text>
        <Segmented
          options={REPEAT_CHOICES.map((d) => ({ value: String(d), label: t.every[d] }))}
          value={String(every)}
          onChange={(v) => setEvery(Number(v) as RepeatEvery)}
          accessibilityLabel={t.howOften}
        />
        <Text style={[text.tLabel, styles.label, styles.mt22]}>{t.untilLabel}</Text>
        <View style={styles.chips}>
          <Chip label={t.noEnd} selected={until === null} onPress={() => setUntil(null)} />
          {ends.map((d) => (
            <Chip key={d} label={t.untilMonth(monthYear(`${d}T12:00:00`).split(' ')[0])} selected={until === d} onPress={() => setUntil(d)} />
          ))}
        </View>
        <Text style={[text.tSmall, styles.mt16]}>{t.seasonNote}</Text>
        <Button label={t.save} size="lg" loading={save.isPending} onPress={submit} style={styles.mt16} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 0 },
  label: { marginHorizontal: 2, marginBottom: 10 },
  mt22: { marginTop: 22 },
  mt16: { marginTop: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
