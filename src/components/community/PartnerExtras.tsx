import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { Partner } from '@/domain/types';
import { useAskPartner, useFollowedPartners, usePartnerQuestions, useToggleFollowPartner } from '@/api/communityQueries';
import { useNoticeboard, usePartnerThanks, useThankPartner } from '@/api/queries';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import { SecTitle } from '@/components/listing/DetailParts';
import { Button, Field, Icon, Input, ListGroup, Sheet, StatusTag } from '@/components/ui';

const ASK_MAX = 400;
/** The server wants a real question: fewer letters than this keeps «Send spørsmålet» off. */
const ASK_MIN = 5;
const t = nb.oppf.part;

/** «Følg» on a partner page (0108): a push when they post an offer or an arrangement. */
export function FollowPartnerButton({ partner }: { partner: Partner }) {
  const followed = useFollowedPartners().data ?? [];
  const toggle = useToggleFollowPartner();
  const on = followed.includes(partner.id);
  return (
    <Button
      label={on ? nb.felles.partner.following : nb.felles.partner.follow}
      variant={on ? 'fill' : 'white'}
      icon={on ? 'check' : 'bell'}
      block={false}
      accessibilityLabel={nb.felles.partner.followA11y(partner.name)}
      loading={toggle.isPending}
      onPress={() =>
        toggle.mutate(partner.id, {
          onSuccess: () => {
            haptics.success();
            if (on) toast.info(t.unfollowed, { icon: 'x' });
            else toast.success(t.followed, { icon: 'bell' });
          },
          onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
        })
      }
    />
  );
}

/** «Arrangementer»: the partner's coming events on Oppslagstavla, soonest first, with a date badge (`.pa-date`). Nothing when none. */
export function PartnerEvents({ partner }: { partner: Partner }) {
  const [now] = useState(() => Date.now());
  const events = (useNoticeboard().data ?? [])
    .filter((p) => p.partnerId === partner.id && p.eventAt && Date.parse(p.eventAt) > now && !p.doneAt)
    .sort((a, b) => Date.parse(a.eventAt!) - Date.parse(b.eventAt!));
  if (!events.length) return null;
  return (
    <View style={styles.sec}>
      <SecTitle title={t.events} />
      <ListGroup style={styles.px}>
      {events.map((e) => {
        const at = new Date(e.eventAt!);
        const day = at.toLocaleDateString('nb-NO', { weekday: 'short' }).replace('.', '').toUpperCase();
        return (
          <Pressable
            key={e.id}
            accessibilityRole="link"
            onPress={() => safePush(`/oppslagstavle?oppslag=${e.id}`)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <View style={styles.date} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text style={styles.dateDay}>{day}</Text>
              <Text style={text.title}>{at.getDate()}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={text.rowTitle}>{e.title}</Text>
              <Text style={styles.sub}>{at.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' })}</Text>
            </View>
            <Icon name="right" size={18} color={colors.mute} />
          </Pressable>
        );
      })}
      </ListGroup>
    </View>
  );
}

/** How many questions the partner has answered – the «Spør fagfolk» row's line. */
export function useAnsweredCount(partnerId: string): number {
  return (usePartnerQuestions(partnerId).data ?? []).filter((q) => q.answer).length;
}

/** «Spør fagfolk» sheet: answered questions for everyone, mine while I wait, and a field to ask (3 a day). */
export function AskPartnerSheet({ partner, visible, onClose }: { partner: Partner; visible: boolean; onClose: () => void }) {
  const questions = usePartnerQuestions(partner.id).data ?? [];
  const ask = useAskPartner(partner.id);
  const [body, setBody] = useState('');
  const send = () =>
    ask.mutate(body.trim(), {
      onSuccess: () => {
        haptics.success();
        toast.success(t.askSent);
        setBody('');
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  return (
    <Sheet visible={visible} onClose={onClose} title={t.ask} scroll testID="ask-partner">
      <Text style={styles.sub}>{t.askPublic}</Text>
      {questions.map((q) => (
        <View key={q.id} style={styles.q}>
          <Text style={text.title}>{q.body}</Text>
          {q.answer ? (
            <View style={styles.answer}>
              <Text style={text.bodySemi}>{t.askAnswer}</Text>
              <Text style={[text.tSmall, styles.ink2]}>{q.answer}</Text>
            </View>
          ) : (
            <StatusTag label={nb.felles.partner.askWaiting} tone="warn" style={styles.tag} />
          )}
        </View>
      ))}
      <Field label={t.askLabel} hint={t.askHint} style={styles.mt8}>
        <Input
          value={body}
          onChangeText={(v) => setBody(v.slice(0, ASK_MAX))}
          maxLength={ASK_MAX}
          multiline
          placeholder={nb.felles.partner.askPh}
          accessibilityLabel={t.askLabel}
          style={styles.area}
        />
      </Field>
      <Button label={nb.felles.partner.askSend} variant="ink" disabled={body.trim().length < ASK_MIN} loading={ask.isPending} onPress={send} style={styles.mt16} />
    </Sheet>
  );
}

/** `.pa-thanks`: «Støtter nabolaget», the count, and «Takk» – once per person per partner. */
export function PartnerThanksRow({ partner }: { partner: Pick<Partner, 'id' | 'name'> }) {
  const data = usePartnerThanks().data?.[partner.id];
  const count = data?.count ?? 0;
  const mine = !!data?.mine;
  const thank = useThankPartner();
  return (
    <View style={styles.thanks}>
      <Icon name="heart" size={22} color={colors.ink} />
      <View style={styles.flex}>
        <Text style={text.rowTitle}>{t.supports}</Text>
        <Text style={styles.sub}>{count ? nb.fellesskap.thanksCount(count) : t.noThanks}</Text>
      </View>
      <Button
        label={mine ? t.thanked : t.thank}
        variant={mine ? 'fill' : 'white'}
        size="sm"
        block={false}
        loading={thank.isPending}
        onPress={() => {
          if (mine) return;
          thank.mutate(partner.id, {
            onSuccess: () => {
              haptics.success();
              toast.success(t.thankSent, { icon: 'heart' });
            },
            onError: () => toast.error(nb.fellesskap.thanksFailed),
          });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  sec: { marginTop: 32 },
  px: { marginHorizontal: screenPadding },
  ink2: { color: colors.ink2 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  pressed: { backgroundColor: colors.fill },
  sub: { ...text.tSmall, color: colors.mute, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 },
  // `.pa-date`
  date: { width: 44, height: 44, borderRadius: radius.rowIcon, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  dateDay: { ...text.cap, color: colors.mute },
  q: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line2 },
  answer: { marginTop: 10, padding: 12, borderRadius: radius.s, backgroundColor: colors.fill, gap: 2 },
  tag: { marginTop: 8, alignSelf: 'flex-start' },
  area: { minHeight: 96 },
  thanks: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
});
