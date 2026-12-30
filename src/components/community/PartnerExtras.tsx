/**
 * Parts of a hovedpartner's page (final 2027, design/final-2027/source/Ny-Partner.html): «Følg», the
 * «Arrangementer» rows (`.pt-ev`), «Spør fagfolk» (the preview on the page and the sheet), and the
 * «Støtter nabolaget» card with «Takk» (`.pt-thx`).
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { Partner } from '@/domain/types';
import type { PartnerQuestion } from '@/domain/community';
import { useAskPartner, useFollowedPartners, usePartnerQuestions, useToggleFollowPartner } from '@/api/communityQueries';
import { useNoticeboard, usePartnerThanks, useThankPartner } from '@/api/queries';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { colors, fonts } from '@/theme/theme';
import { Button, Icon, Input, Sheet, StatusTag } from '@/components/ui';

const ASK_MAX = 400;
/** The server wants a real question: fewer letters than this keeps «Send spørsmål» off. */
const ASK_MIN = 5;
const t = nb.xProfil.part;

/** «Følg» on a partner page (0108): a push when they post an offer or an arrangement. Følg = primary, Følger = soft grey. */
export function FollowPartnerButton({ partner, style }: { partner: Partner; style?: object }) {
  const followed = useFollowedPartners().data ?? [];
  const toggle = useToggleFollowPartner();
  const on = followed.includes(partner.id);
  return (
    <Button
      label={on ? t.following : t.follow}
      variant={on ? 'fill' : 'ink'}
      icon={on ? 'check' : 'bell'}
      accessibilityLabel={t.followA11y(partner.name)}
      loading={toggle.isPending}
      style={style}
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

/** The partner's coming arrangements on Oppslagstavla, soonest first. */
export function usePartnerEvents(partnerId: string) {
  const [now] = useState(() => Date.now());
  return (useNoticeboard().data ?? [])
    .filter((p) => p.partnerId === partnerId && p.eventAt && Date.parse(p.eventAt) > now && !p.doneAt)
    .sort((a, b) => Date.parse(a.eventAt!) - Date.parse(b.eventAt!));
}

/** `.pt-ev` rows: a date tile («LØR 13»), the title and «13. februar · i butikken». */
export function PartnerEventRows({ events }: { events: ReturnType<typeof usePartnerEvents> }) {
  return (
    <View>
      {events.map((e, i) => {
        const at = new Date(e.eventAt!);
        const day = at.toLocaleDateString('nb-NO', { weekday: 'short' }).replace('.', '').toUpperCase();
        const date = at.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' });
        return (
          <Pressable
            key={e.id}
            accessibilityRole="link"
            accessibilityLabel={`${e.title}, ${t.eventSub(date, e.place)}`}
            onPress={() => safePush(`/oppslagstavle?oppslag=${e.id}`)}
            style={({ pressed }) => [styles.ev, i < events.length - 1 && styles.evLine, pressed && styles.dim]}
          >
            <View style={styles.dt}>
              <Text style={styles.dtDay} maxFontSizeMultiplier={1.2}>
                {day}
              </Text>
              <Text style={styles.dtNum} maxFontSizeMultiplier={1.2}>
                {at.getDate()}
              </Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.evB}>{e.title}</Text>
              <Text style={styles.evSmall}>{t.eventSub(date, e.place)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Answered questions, newest first – the count next to «Spør fagfolk» and the one shown on the page. */
export function useAnswered(partnerId: string): PartnerQuestion[] {
  return (usePartnerQuestions(partnerId).data ?? [])
    .filter((q) => q.answer)
    .sort((a, b) => (b.answeredAt ?? b.createdAt).localeCompare(a.answeredAt ?? a.createdAt));
}

/** `.td-qa` – a question and the partner's answer under a lime line. */
export function PartnerQa({ q }: { q: PartnerQuestion }) {
  return (
    <View style={styles.qa}>
      <Text style={styles.qaB}>{q.body}</Text>
      {q.answer ? (
        <Text style={styles.qaA}>{q.answer}</Text>
      ) : (
        <StatusTag label={t.askWaiting} tone="warn" style={styles.tag} />
      )}
    </View>
  );
}

/** «Spør fagfolk» sheet: the field first (3 a day on the server), then the questions already asked. */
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
        onClose();
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  return (
    <Sheet visible={visible} onClose={onClose} title={t.ask} scroll testID="ask-partner">
      <Text style={styles.sub}>{t.askSub}</Text>
      <Input
        value={body}
        onChangeText={(v) => setBody(v.slice(0, ASK_MAX))}
        maxLength={ASK_MAX}
        multiline
        placeholder={t.askPh}
        accessibilityLabel={t.askLabel}
      />
      <Button label={t.askSend} variant="ink" disabled={body.trim().length < ASK_MIN} loading={ask.isPending} onPress={send} style={styles.mt14} />
      {questions.length ? (
        <>
          <Text style={styles.earlier}>{t.askEarlier}</Text>
          {questions.map((q) => (
            <PartnerQa key={q.id} q={q} />
          ))}
        </>
      ) : null}
    </Sheet>
  );
}

/** `.pt-thx`: «Støtter nabolaget», «47 naboer har takket» and «Takk» – once per person per partner. */
export function PartnerThanksCard({ partner }: { partner: Pick<Partner, 'id' | 'name'> }) {
  const data = usePartnerThanks().data?.[partner.id];
  const count = data?.count ?? 0;
  const mine = !!data?.mine;
  const thank = useThankPartner();
  const press = () => {
    // thanks are counted once per person, so a second press does nothing
    if (mine || thank.isPending) return;
    thank.mutate(partner.id, {
      onSuccess: () => {
        haptics.success();
        toast.success(t.thankSent, { icon: 'heart' });
      },
      onError: () => toast.error(nb.fellesskap.thanksFailed),
    });
  };
  return (
    <View style={styles.thx}>
      <View style={styles.flex}>
        <Text style={styles.thxB}>{t.supports}</Text>
        <Text style={styles.thxSmall}>{t.thanksN(count)}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: mine }}
        onPress={press}
        hitSlop={5}
        style={({ pressed }) => [styles.thxBtn, mine && styles.thxOn, pressed && styles.dim]}
        testID="partner-thank"
      >
        <Icon name={mine ? 'heartf' : 'heart'} size={15} color={mine ? colors.danger : colors.ink} />
        <Text style={[styles.thxBtnText, mine && styles.thxOnText]} numberOfLines={1}>
          {mine ? t.thanked : t.thank}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.75 },
  mt14: { marginTop: 14 },
  // `.pt-ev`
  ev: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  evLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  dt: { width: 54, height: 58, borderRadius: 14, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  dtDay: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 11, letterSpacing: 0.66, color: colors.danger },
  dtNum: { marginTop: 4, fontFamily: fonts.display, fontSize: 22, lineHeight: 22, color: colors.ink },
  evB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  evSmall: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  // `.td-qa`
  qa: { paddingBottom: 12 },
  qaB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20.25, color: colors.ink },
  qaA: { marginTop: 6, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: colors.lime, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21.75, color: colors.ink2 },
  tag: { marginTop: 8, alignSelf: 'flex-start' },
  sub: { marginBottom: 10, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute },
  earlier: { marginTop: 24, marginBottom: 10, fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 17, color: colors.mute },
  // `.pt-thx`
  thx: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  thxB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  thxSmall: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.ink2 },
  thxBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.sand2 },
  thxOn: { backgroundColor: colors.feHeroBg, borderColor: colors.feHeroBg },
  thxBtnText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  thxOnText: { color: colors.feHeroInk },
});
