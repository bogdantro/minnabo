import { useState } from 'react';
import { serverMessage } from '@/lib/errors';
import { StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { useGuardianActions, useGuardianLinks } from '@/api/queries';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, text } from '@/theme/theme';
import { Avatar, Button, ConfirmSheet, Field, Input, Note, Sheet, Spinner } from '@/components/ui';

const errorText = (e: unknown) => serverMessage(e, nb.toast.genericError);
const firstName = (name: string) => name.split(' ')[0] || name;
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

/**
 * Foresatt ↔ ungdomskonto. A youth account makes a code and gives it to a
 * parent; the parent types it in here. The parent is then told when the youth
 * gets an avtale (who with and when) – nothing else is shared. The backend
 * decides who is a youth account (0038) and sends the messages (0053).
 * «Fjern kobling» always asks first (change log › destructive actions).
 */
export function GuardianSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { data, isLoading } = useGuardianLinks(visible);
  const { createCode, link, unlink } = useGuardianActions();
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState<{ id: string; name: string } | null>(null);
  const t = nb.guardian;
  const g = nb.xTrygg.gd;
  const youth = !!data?.youth;

  const remove = () => {
    if (!confirm) return;
    unlink.mutate(confirm.id, {
      onSuccess: () => {
        setConfirm(null);
        toast.success(t.removed, { icon: 'check' });
      },
      onError: (e) => {
        setConfirm(null);
        toast.error(errorText(e));
      },
    });
  };

  const connect = () => {
    const c = code.replace(/\s/g, '').toUpperCase();
    if (c.length < 6 || link.isPending) return;
    link.mutate(c, {
      onSuccess: (name) => {
        setCode('');
        toast.success(t.linked(name.split(' ')[0] || t.theYouth), { icon: 'check' });
      },
      onError: (e) => toast.error(errorText(e)),
    });
  };

  return (
    <>
      <Sheet visible={visible && !confirm} onClose={onClose} title={t.title} scroll>
        {isLoading || !data ? (
          <View style={styles.loading}>
            <Spinner size={22} color={colors.ink} />
          </View>
        ) : youth ? (
          <View style={styles.gap14}>
            <Text style={text.meta}>{t.subYouth}</Text>
            {data.guardians.map((p) => (
              <View key={p.id} style={styles.gap8}>
                <Person name={p.name} sub={t.guardianSub} />
                <Button
                  label={g.unlink}
                  variant="outline"
                  accessibilityLabel={g.unlinkA11y(p.name)}
                  onPress={() => setConfirm(p)}
                />
              </View>
            ))}
            {data.code ? (
              <View style={styles.codeBox} accessible accessibilityLabel={t.codeA11y(data.code.code.split('').join(' '))}>
                <Text style={text.meta}>{t.codeLabel}</Text>
                <Text style={styles.code}>{`${data.code.code.slice(0, 3)} ${data.code.code.slice(3)}`}</Text>
                <Text style={[text.meta, styles.center]}>{t.codeHelp}</Text>
              </View>
            ) : null}
            <Button
              label={data.code ? t.newCode : t.makeCode}
              icon="key"
              variant={data.code ? 'outline' : 'ink'}
              loading={createCode.isPending}
              onPress={() => createCode.mutate(undefined, { onError: (e) => toast.error(errorText(e)) })}
            />
            <Note icon="shield">{t.noteYouth}</Note>
          </View>
        ) : (
          <View style={styles.gap14}>
            {data.youths.length ? (
              data.youths.map((y) => (
                <View key={y.id}>
                  <Person name={y.name} sub={y.age ? t.youthSub(y.age) : t.youthSubNoAge} />
                  <Text style={[text.meta, styles.note]}>{g.youthNote(firstName(y.name))}</Text>
                  <View style={styles.btns}>
                    <Button
                      label={g.seeOverview}
                      variant="fill"
                      onPress={() => {
                        onClose();
                        safePush('/foresatt');
                      }}
                      style={styles.flex}
                    />
                    <Button
                      label={g.unlink}
                      variant="outline"
                      accessibilityLabel={g.unlinkA11y(y.name)}
                      onPress={() => setConfirm(y)}
                      style={styles.flex}
                    />
                  </View>
                </View>
              ))
            ) : (
              <Text style={text.meta}>{g.notLinked}</Text>
            )}
            <Field label={t.enterCode} help={t.enterCodeHelp}>
              <Input
                value={code}
                onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 7))}
                placeholder="ABC 234"
                autoCapitalize="characters"
                autoCorrect={false}
                spellCheck={false}
                autoComplete="off"
                accessibilityLabel={t.enterCode}
                style={styles.codeInput}
              />
            </Field>
            <Button label={t.connect} variant="ink" disabled={code.replace(/\s/g, '').length < 6} loading={link.isPending} onPress={connect} />
            <Note icon="shield">{t.noteAdult}</Note>
          </View>
        )}
      </Sheet>
      <ConfirmSheet
        visible={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm ? (youth ? g.removeTitleYouth : g.removeTitle(firstName(confirm.name))) : ''}
        body={confirm ? (youth ? g.removeBodyYouth(confirm.name) : g.removeBody(firstName(confirm.name))) : ''}
        confirmLabel={g.remove}
        loading={unlink.isPending}
        onConfirm={remove}
      />
    </>
  );
}

/** `.xopt` person row: round initials, name, sub. */
function Person({ name, sub }: { name: string; sub: string }) {
  return (
    <View style={styles.person}>
      <Avatar initials={initialsOf(name)} size={40} seed={name} />
      <View style={styles.flex}>
        <Text style={text.optTitle}>{name}</Text>
        <Text style={[text.optSub, styles.mt2]}>{sub}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  gap8: { gap: 8 },
  gap14: { gap: 14 },
  center: { textAlign: 'center' },
  loading: { minHeight: 120, alignItems: 'center', justifyContent: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  note: { marginTop: 8, marginBottom: 14 },
  btns: { flexDirection: 'row', gap: 8 },
  codeBox: { alignItems: 'center', gap: 6, padding: 18, borderRadius: radius.card, backgroundColor: colors.warm },
  code: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: 4, color: colors.ink },
  codeInput: { fontFamily: fonts.display, fontSize: 20, letterSpacing: 2 },
});
