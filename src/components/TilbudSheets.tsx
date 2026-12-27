import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { colors, radius, screenPadding, shadow, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  Card,
  Checkbox,
  Chip,
  DrawnCheck,
  ErrorText,
  FadeUp,
  Field,
  IconButton,
  Input,
  KeyValueRow,
  PaymentNote,
  ScaleIn,
  Sheet,
  Shake,
} from '@/components/ui';

/**
 * The sheets behind «Godta», «Avslå» and «Be om endring», and the «Avtalen er inngått» page
 * (design/2027/screens/TilbudDetaljer.dc.html; Sammenlign uses Godta and the success page too).
 */
export type AgreementSummary = {
  task: string;
  helper: string;
  price: string;
  when?: string;
  duration?: string;
  place?: string;
  caveats?: string;
};

// ------------------------------------------------------------------
// Godta
// ------------------------------------------------------------------

export function GodtaSheet({
  visible,
  onClose,
  first,
  summary,
  onConfirm,
  title,
}: {
  visible: boolean;
  onClose: () => void;
  first: string;
  summary: AgreementSummary;
  onConfirm: () => Promise<boolean>;
  /** Sammenlign names the helper: «Godta Jonas?» */
  title?: string;
}) {
  const t = nb.tb27.td;
  const [ack, setAck] = useState(false);
  const [err, setErr] = useState(0);
  const [busy, setBusy] = useState(false);

  // the agreement basis: Forbehold is not drawn, but it becomes part of the avtale, so it is shown when there is one
  const rows: [string, string | undefined][] = [
    [t.kvHelper, summary.helper],
    [t.kvPrice, summary.price],
    [t.kvWhen, summary.when],
    [t.kvPlace, summary.place],
    [t.kvCaveats, summary.caveats],
  ];
  const shown = rows.filter((r): r is [string, string] => !!r[1]);

  const confirm = async () => {
    if (busy) return;
    if (!ack) {
      setErr((n) => n + 1);
      return;
    }
    setBusy(true);
    const ok = await onConfirm();
    setBusy(false);
    if (ok) setAck(false);
  };

  return (
    <Sheet visible={visible} onClose={() => !busy && onClose()} title={title ?? t.godtaTitle} scroll dismissible={!busy}>
      <Card tone="fill" style={styles.kvCard}>
        {shown.map(([k, v], i) => (
          <KeyValueRow key={k} label={k} value={v} last={i === shown.length - 1} />
        ))}
      </Card>
      <Shake shakeKey={err} style={styles.mt14}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: ack }}
          onPress={() => setAck((a) => !a)}
          style={[styles.opt, ack && styles.optOn]}
        >
          <Checkbox checked={ack} />
          <Text style={[text.optionName, styles.flex]}>{t.ack(first)}</Text>
        </Pressable>
      </Shake>
      {err > 0 && !ack ? (
        <View style={styles.mt8}>
          <ErrorText>{t.ackErr}</ErrorText>
        </View>
      ) : null}
      <Text style={[text.cap, styles.cap]}>{t.othersTold}</Text>
      <PaymentNote style={styles.mt10} />
      <Button
        label={t.confirm}
        size="lg"
        onPress={confirm}
        loading={busy}
        loadingLabel={t.confirming}
        style={styles.mt16}
        accessibilityLabel={t.confirm}
      />
    </Sheet>
  );
}

// ------------------------------------------------------------------
// Avslå
// ------------------------------------------------------------------

export function AvslaSheet({
  visible,
  onClose,
  first,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  first: string;
  onConfirm: (reasons: string[]) => void;
}) {
  const t = nb.tb27.td;
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (r: string) => setPicked((p) => (p.includes(r) ? p.filter((x) => x !== r) : [...p, r]));
  return (
    <Sheet visible={visible} onClose={onClose} title={t.avslaTitle}>
      <Text style={[text.body, styles.muted]}>{t.avslaSub(first)}</Text>
      <Text style={[text.tLabel, styles.label]}>{t.reasonLabel}</Text>
      <View style={styles.chips}>
        {t.reasons.map((r) => (
          <Chip key={r} label={r} selected={picked.includes(r)} onPress={() => toggle(r)} />
        ))}
      </View>
      <View style={styles.actions}>
        <Button label={t.cancel} variant="fill" block={false} onPress={onClose} style={styles.flex} />
        <Button
          label={t.decline}
          variant="danger"
          block={false}
          onPress={() => {
            onConfirm(picked);
            setPicked([]);
          }}
          style={styles.flex}
        />
      </View>
    </Sheet>
  );
}

// ------------------------------------------------------------------
// Be om endring
// ------------------------------------------------------------------

export function EndringSheet({
  visible,
  onClose,
  first,
  onSend,
  sending,
}: {
  visible: boolean;
  onClose: () => void;
  first: string;
  onSend: (concerns: string[], message: string) => void;
  sending: boolean;
}) {
  const t = nb.tb27.td;
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState(0);
  const toggle = (r: string) => {
    setPicked((p) => (p.includes(r) ? p.filter((x) => x !== r) : [...p, r]));
    setErr(0);
  };
  const send = () => {
    if (!picked.length) {
      setErr((n) => n + 1);
      return;
    }
    onSend(picked, msg.trim());
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t.endringTitle} scroll>
      <Text style={[text.tLabel, styles.labelFirst]}>{t.concerns}</Text>
      <Shake shakeKey={err}>
        <View style={styles.chips}>
          {t.chips.map((c) => (
            <Chip key={c} label={c} selected={picked.includes(c)} onPress={() => toggle(c)} />
          ))}
        </View>
      </Shake>
      {err > 0 ? (
        <View style={styles.mt10}>
          <ErrorText>{t.chipsErr}</ErrorText>
        </View>
      ) : null}
      <Field label={t.changeMsg(first)} style={styles.mt20}>
        <Input
          value={msg}
          onChangeText={(v) => setMsg(v.slice(0, 300))}
          multiline
          placeholder={t.changePh}
          accessibilityLabel={t.changeMsg(first)}
          style={styles.textarea}
        />
      </Field>
      <Button label={t.send} variant="ink" size="lg" onPress={send} loading={sending} style={styles.mt18} />
    </Sheet>
  );
}

// ------------------------------------------------------------------
// Avtalen er inngått
// ------------------------------------------------------------------

export function AcceptedOverlay({
  meInitials,
  meAvatar,
  them,
  summary,
  onClose,
  onAgreement,
  onChat,
}: {
  meInitials: string;
  meAvatar?: string;
  them: { initials: string; avatarUrl?: string; id: string };
  summary: AgreementSummary;
  onClose: () => void;
  onAgreement: () => void;
  onChat: () => void;
}) {
  const t = nb.tb27.td;
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.success, { paddingTop: insets.top + 8, paddingBottom: Math.max(34, insets.bottom + 14) }]} accessibilityViewIsModal accessibilityLabel={t.successTitle}>
      <View style={styles.successTop}>
        <IconButton icon="x" variant="card" accessibilityLabel={t.close} onPress={onClose} />
      </View>
      <View style={styles.successBody}>
        <ScaleIn>
          <DrawnCheck size={72} bg={colors.lime} tickColor={colors.ink} ring={shadow.none} tickSize={34} />
        </ScaleIn>
        <FadeUp delay={100}>
          <Text style={[text.h1, styles.center, styles.mt10]} accessibilityRole="header">
            {t.successTitle}
          </Text>
        </FadeUp>
        <FadeUp delay={150}>
          <Text style={[text.body, styles.muted, styles.center]}>{t.successSub}</Text>
        </FadeUp>
        <FadeUp delay={200} style={styles.stretch}>
          <Card pad style={styles.sumCard}>
            <View style={styles.stack}>
              <Avatar initials={meInitials} uri={meAvatar} me size={40} />
              <Avatar initials={them.initials} uri={them.avatarUrl} seed={them.id} size={40} style={styles.overlap} />
            </View>
            <View style={styles.flex}>
              <Text style={text.title} numberOfLines={1}>
                {summary.task}
              </Text>
              <Text style={text.tSmall} numberOfLines={2}>
                {[summary.when, summary.price].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </Card>
        </FadeUp>
        <FadeUp delay={250} style={styles.stretch}>
          <PaymentNote style={styles.mt4} />
        </FadeUp>
      </View>
      <View style={styles.successActions}>
        <Button label={t.seeAgreement} size="lg" onPress={onAgreement} />
        <Button label={t.openChat} icon="msg" variant="white" onPress={onChat} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
  muted: { color: colors.mute },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt20: { marginTop: 20 },
  kvCard: { paddingVertical: 2, paddingHorizontal: 16 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, paddingHorizontal: 18, borderRadius: radius.option, backgroundColor: colors.white, ...shadow.inputLine },
  optOn: { ...shadow.focus },
  cap: { marginTop: 14, marginHorizontal: 2 },
  label: { marginTop: 20, marginBottom: 10, marginHorizontal: 2 },
  labelFirst: { marginBottom: 10, marginHorizontal: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 26 },
  textarea: { minHeight: 96, textAlignVertical: 'top' },
  success: { ...StyleSheet.absoluteFill, zIndex: 70, backgroundColor: colors.bg, paddingHorizontal: screenPadding },
  successTop: { flexDirection: 'row', justifyContent: 'flex-end' },
  successBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  sumCard: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 18 },
  stack: { flexDirection: 'row' },
  overlap: { marginLeft: -10 },
  successActions: { gap: 10 },
});
