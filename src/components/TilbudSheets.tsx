import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { colors, radius, shadow, text } from '@/theme/theme';
import { PayTick } from '@/components/avtale/Xa';
import { Avatar, Button, Chip, DrawnCheck, Field, Input, OptionRow, ScaleIn, Sheet } from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

/**
 * The sheets behind «Godta tilbud», «Avslå» and «Be om endring» (design/final-2027/source/Ny-TilbudDetaljer.html;
 * Ny-Sammenlign uses Godta too). Accepting ends inside the same sheet with «Avtalen er klar».
 */

export type GodtaContext = {
  /** «ca. 450 kr · søn 27. des kl. 09:00» */
  line: string;
  /** «Måke innkjørsel · Jonas Lie» */
  sub: string;
  helper: { id: string; initials: string; avatarUrl?: string };
};

// ------------------------------------------------------------------
// Godta tilbudet
// ------------------------------------------------------------------

export function GodtaSheet({
  visible,
  onClose,
  first,
  context,
  onConfirm,
  onChat,
  onAgreement,
}: {
  visible: boolean;
  onClose: () => void;
  first: string;
  /** `.xctx` card with the price and time (Tilbud). Sammenlign has none and uses the shorter copy. */
  context?: GodtaContext;
  onConfirm: () => Promise<boolean>;
  /** «Åpne chat» on the done step (Tilbud only) */
  onChat?: () => void;
  onAgreement: () => void;
}) {
  const t = nb.xa.td;
  const [ack, setAck] = useState(false);
  const [tried, setTried] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const close = () => {
    if (busy) return;
    onClose();
    // the next opening starts on the form again (`openAccept` resets chk/tried/accDone)
    setAck(false);
    setTried(0);
    setDone(false);
  };
  const accept = async () => {
    if (busy) return;
    if (!ack) {
      setTried((n) => n + 1);
      return;
    }
    setBusy(true);
    const ok = await onConfirm();
    setBusy(false);
    if (ok) setDone(true);
  };

  if (done) {
    return (
      <Sheet visible={visible} onClose={close} kind="menu" testID="godta-done">
        <View style={styles.ok}>
          <ScaleIn>
            <DrawnCheck size={72} bg={colors.lime} tickColor={colors.ink} ring={shadow.none} tickSize={34} />
          </ScaleIn>
          <Text style={[text.sectionTitle, styles.center]} {...HEADING_2}>{t.doneTitle}</Text>
          <Text style={[text.meta, styles.center]}>{context ? t.doneBody(first) : t.doneBodyShort(first)}</Text>
          {onChat ? (
            <View style={styles.okBtns}>
              <Button label={nb.xa.openChat} variant="outline" block={false} onPress={onChat} style={styles.flex} />
              <Button label={nb.xa.seeAgreement} block={false} onPress={onAgreement} style={styles.flex} />
            </View>
          ) : (
            <Button label={nb.xa.seeAgreement} onPress={onAgreement} style={styles.okOne} />
          )}
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} onClose={close} title={t.godtaTitle(first)} dismissible={!busy} testID="godta-sheet">
      {context ? (
        <View style={styles.ctx}>
          <Avatar initials={context.helper.initials} uri={context.helper.avatarUrl} seed={context.helper.id} size={52} />
          <View style={styles.flex}>
            <Text style={text.odCtxB}>{context.line}</Text>
            <Text style={[text.odCtxSmall, styles.mt3]}>{context.sub}</Text>
          </View>
        </View>
      ) : null}
      <Text style={[text.meta, context ? styles.mt12 : null]}>{context ? t.othersTold : t.othersToldShort}</Text>
      <PayTick
        checked={ack}
        onToggle={() => setAck((a) => !a)}
        label={nb.tb27.td.ack(first)}
        error={tried > 0 && !ack ? t.ackErr : undefined}
        shakeKey={tried}
      />
      <Button label={t.accept} onPress={accept} loading={busy} loadingLabel={t.accepting} style={styles.mt16} testID="godta-confirm" />
    </Sheet>
  );
}

// ------------------------------------------------------------------
// Avslå tilbudet – a confirm sheet (no ✕); the reason is optional and only goes to the chat
// ------------------------------------------------------------------

export function AvslaSheet({ visible, onClose, first, onConfirm }: { visible: boolean; onClose: () => void; first: string; onConfirm: (reason: string | null) => void }) {
  const t = nb.xa.td;
  const [reason, setReason] = useState<string | null>(null);
  return (
    <Sheet visible={visible} onClose={onClose} title={t.avslaTitle} kind="menu" testID="avsla-sheet">
      <Text style={[text.meta, styles.mb6]}>{t.avslaSub(first)}</Text>
      <View accessibilityRole="radiogroup">
        {t.reasons.map((r, i) => (
          <OptionRow key={r} title={r} selected={reason === r} onPress={() => setReason(reason === r ? null : r)} last={i === t.reasons.length - 1} />
        ))}
      </View>
      <Button
        label={t.decline}
        variant="danger"
        onPress={() => {
          onConfirm(reason);
          setReason(null);
        }}
        style={styles.mt14}
        testID="avsla-confirm"
      />
    </Sheet>
  );
}

// ------------------------------------------------------------------
// Be om endring
// ------------------------------------------------------------------

/** Under 3 characters a message alone is not a request (`chgDis` in the design). */
const MIN_CHANGE_TEXT = 3;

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
  const t = nb.xa.td;
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const toggle = (c: string) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
  const disabled = !picked.length && msg.trim().length < MIN_CHANGE_TEXT;
  return (
    <Sheet visible={visible} onClose={onClose} title={t.chgTitle} scroll testID="endring-sheet">
      <Text style={[text.label, styles.lab]}>{t.chgWhat}</Text>
      <View style={styles.chips}>
        {t.chgChips.map((c) => (
          <Chip key={c} label={c} selected={picked.includes(c)} onPress={() => toggle(c)} />
        ))}
      </View>
      <Field label={t.chgMsg(first)} style={styles.mt16}>
        <Input
          value={msg}
          onChangeText={(v) => setMsg(v.slice(0, 300))}
          multiline
          placeholder={t.chgPh}
          accessibilityLabel={t.chgMsg(first)}
        />
      </Field>
      <Button
        label={t.chgSend}
        onPress={() => {
          onSend(picked, msg.trim());
          setPicked([]);
          setMsg('');
        }}
        disabled={disabled}
        loading={sending}
        style={styles.mt14}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  mt3: { marginTop: 3 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mb6: { marginBottom: 6 },
  lab: { marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // `.xctx`: gap 12, margin-top 8 (Tilbud), padding 12, radius 16, warm + sand ring
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 12, borderRadius: radius.m, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  // `.td-ok`: centred column, gap 10, padding-top 6
  ok: { alignItems: 'center', gap: 10, paddingTop: 6 },
  okBtns: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', marginTop: 10 },
  okOne: { alignSelf: 'stretch', marginTop: 8 },
});
