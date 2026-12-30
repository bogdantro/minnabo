import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeOutLeft, LinearTransition } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { useTrustedContacts, type TrustedContact } from '@/lib/trustedContacts';
import { openSms } from '@/components/TryggTurCard';
import { colors, screenPadding, sizes, text } from '@/theme/theme';
import { Avatar, Button, Chip, ConfirmSheet, EmptyState, ErrorText, Icon, IconButton, Input, Sheet, Screen, SubHeader } from '@/components/ui';

const first = (name: string) => name.split(' ')[0] || name;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
/** "92411380" → "924 11 380" */
const fmtPhone = (digits: string) => digits.replace(/(\d{3})(\d{0,2})(\d{0,3})/, (_m, a, b, c) => [a, b, c].filter(Boolean).join(' '));
/** A Norwegian mobile number: 8 digits starting with 4 or 9 (a +47 in front is fine). */
const mobileDigits = (raw: string) => raw.replace(/\D/g, '').replace(/^(0047|47)(?=\d{8}$)/, '');
const isMobile = (digits: string) => /^[49]\d{7}$/.test(digits);

/**
 * Trygge kontakter (design/final-2027/source/Ny-TryggeKontakter.html). The one list of trusted contacts that
 * Trygghetssenter › Trygg tur, Jobbdag and Avtale «Del trygt» all read (change log §3, `lib/trustedContacts`).
 */
export function TrustedContactsScreen() {
  const t = nb.xTrygg.tk;
  const router = useRouter();
  const { contacts, add, remove, full } = useTrustedContacts();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<'about' | null>(null);
  const [ask, setAsk] = useState<TrustedContact | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/sikkerhet'));

  return (
    <Screen
      scroll
      spacer="none"
      header={
        <SubHeader
          title={t.title}
          onBack={back}
          right={<IconButton icon="info" variant="flat" accessibilityLabel={t.about} onPress={() => setSheet('about')} />}
        />
      }
    >
      <Text style={[text.meta, styles.px]}>{t.lead}</Text>
      <View style={styles.head}>
        <Text style={text.groupHead}>{t.yours.toUpperCase()}</Text>
        <Text style={text.tkCount}>{t.count(contacts.length)}</Text>
      </View>

      {contacts.map((c) => (
        <Animated.View key={c.id} exiting={FadeOutLeft.duration(300)} layout={LinearTransition.duration(250)} style={styles.row}>
          <Avatar initials={initials(c.name)} size={sizes.avatar} ring={false} />
          <View style={styles.flex}>
            <Text style={text.tkName}>{c.name}</Text>
            <Text style={[text.rowSub, styles.mt2]}>{t.sub(c.relation, c.phone)}</Text>
          </View>
          <IconButton icon="trash" variant="flat" accessibilityLabel={t.removeA11y(c.name)} onPress={() => setAsk(c)} />
        </Animated.View>
      ))}
      {contacts.length === 0 ? <EmptyState icon="users" title={t.emptyTitle} body={t.emptyBody} /> : null}

      <View style={styles.actions}>
        <Button label={full ? t.full : t.add} icon={full ? undefined : 'plus'} disabled={full} onPress={() => setOpen(true)} />
        <Button label={t.startTrip} variant="outline" onPress={() => safePush('/sikkerhet')} />
      </View>
      <View style={styles.private}>
        <Icon name="lock" size={15} color={colors.mute} />
        <Text style={[text.meta, styles.flex]}>{t.private}</Text>
      </View>
      <View style={styles.bottom} />

      <AddSheet
        visible={open}
        onClose={() => setOpen(false)}
        onAdd={(name, phone, relation) => {
          add(name, phone, relation);
          setOpen(false);
          haptics.success();
          toast.success(t.added(first(name)));
          // the copy promises an SMS: the phone's SMS app opens with a short note to the new contact
          void openSms([{ id: 'new', name, phone }], t.sms);
        }}
      />

      <Sheet visible={sheet === 'about'} onClose={() => setSheet(null)} title={t.about}>
        <Text style={[text.meta, styles.sheetText]}>{t.aboutBody}</Text>
      </Sheet>

      <ConfirmSheet
        visible={!!ask}
        onClose={() => setAsk(null)}
        title={ask ? t.removeTitle(first(ask.name)) : ''}
        body={t.removeBody}
        cancelLabel={t.cancel}
        confirmLabel={t.remove}
        onConfirm={() => {
          if (!ask) return;
          remove(ask.id);
          setAsk(null);
          toast.success(t.removed);
        }}
      />
    </Screen>
  );
}

function AddSheet({ visible, onClose, onAdd }: { visible: boolean; onClose: () => void; onAdd: (name: string, phone: string, relation: string) => void }) {
  const t = nb.xTrygg.tk;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState<string>('Venn');
  const [tried, setTried] = useState(false);
  const digits = mobileDigits(phone);
  const nameOk = name.trim().length >= 2;
  const phoneOk = isMobile(digits);

  const reset = () => {
    setName('');
    setPhone('');
    setRelation('Venn');
    setTried(false);
  };
  const save = () => {
    if (!nameOk || !phoneOk) {
      setTried(true);
      haptics.warning();
      return;
    }
    onAdd(name.trim(), `+47 ${fmtPhone(digits)}`, relation);
    reset();
  };

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        reset();
        onClose();
      }}
      title={t.sheetTitle}
      scroll
      footer={<Button label={t.addBtn} onPress={save} />}
    >
      <Text style={[text.label, styles.lab]}>{t.name}</Text>
      <Input
        value={name}
        onChangeText={setName}
        placeholder={t.namePh}
        error={tried && !nameOk}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        accessibilityLabel={t.name}
      />
      <Text style={[text.label, styles.lab, styles.mt14]}>{t.phone}</Text>
      <Input
        value={phone}
        onChangeText={setPhone}
        placeholder={t.phonePh}
        keyboardType="phone-pad"
        inputMode="tel"
        textContentType="telephoneNumber"
        autoComplete="tel"
        error={tried && !phoneOk}
        accessibilityLabel={t.phone}
      />
      {tried && !phoneOk ? <ErrorText>{t.phoneErr}</ErrorText> : null}
      <Text style={[text.label, styles.lab, styles.mt16]}>{t.who}</Text>
      <View style={styles.rel}>
        {t.relations.map((r) => (
          <Chip key={r} label={r} selected={relation === r} onPress={() => setRelation(r)} />
        ))}
      </View>
      <Text style={[text.meta, styles.mt14]}>{t.smsNote}</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  mt2: { marginTop: 2 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 16, paddingBottom: 4, paddingHorizontal: screenPadding },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingRight: 8,
    paddingLeft: screenPadding,
    borderBottomWidth: 1,
    borderBottomColor: colors.line2,
  },
  actions: { gap: 8, paddingTop: 16, paddingHorizontal: screenPadding },
  private: { flexDirection: 'row', gap: 8, marginTop: 12, marginHorizontal: screenPadding },
  bottom: { height: 40 },
  sheetText: { fontSize: 15, lineHeight: 21 },
  lab: { marginBottom: 8 },
  rel: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
