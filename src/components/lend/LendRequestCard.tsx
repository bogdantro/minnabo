import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LendItem, LendRequest } from '@/domain/types';
import nb from '@/i18n/nb';
import { useProfile, useRespondLend } from '@/api/queries';
import { dateOf } from '@/domain/lend';
import { shortDate } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding } from '@/theme/theme';
import { Avatar, Button, Field, Icon, Input, Pill, Sheet, type PillTone } from '@/components/ui';

const REPLY_MAX = 300;
const day = (d: string) => shortDate(dateOf(d).toISOString());
const TONE: Record<LendRequest['status'], PillTone> = { PENDING: 'sand', ACCEPTED: 'green', DECLINED: 'sand', CANCELLED: 'sand' };

/**
 * One request on «Forespørsler» (final 2027 `.ul-rq`): the other person's face, «Sander Berg vil låne kjøkkenmaskin»
 * and the days (or, for my own request, the thing and «Arne Bakken · lør 9. jan»), the status pill, the message and
 * the owner's reply, then «Si nei» / «Godta» or «Trekk forespørselen».
 */
export function LendRequestCard({ r, meId }: { r: LendRequest; meId: string; item?: LendItem }) {
  const t = nb.lend;
  const x = nb.xFelles2.lend;
  const iOwn = r.ownerId === meId;
  const other = useProfile(iOwn ? r.borrowerId : r.ownerId).data;
  const ownerFirst = iOwn ? '' : (other?.displayName ?? '').split(' ')[0];
  const otherFirst = (other?.displayName ?? '').split(' ')[0];
  const respond = useRespondLend();
  const [answer, setAnswer] = useState<'ACCEPTED' | 'DECLINED' | null>(null);
  const open = r.status === 'PENDING' || r.status === 'ACCEPTED';
  const period = t.period(day(r.fromDate), day(r.toDate));

  const cancel = () =>
    respond.mutate(
      { id: r.id, status: 'CANCELLED' },
      {
        onSuccess: () => {
          haptics.warning();
          toast.info(t.cancelledToast, { icon: 'x' });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );

  return (
    <View style={styles.row} testID={`lend-req-${r.id}`}>
      <View style={styles.tp}>
        <Avatar initials={other?.initials ?? '·'} uri={other?.avatarUrl} seed={other?.id ?? r.id} size={40} ring={false} />
        <View style={styles.tx}>
          <Text style={styles.b} numberOfLines={2}>
            {iOwn ? x.wantsTo(other?.displayName ?? '', r.itemTitle.toLocaleLowerCase('nb-NO')) : r.itemTitle}
          </Text>
          <Text style={styles.small} numberOfLines={1}>
            {iOwn ? period : [other?.displayName, day(r.fromDate).toLocaleLowerCase('nb-NO')].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Pill label={t.status[r.status]} tone={TONE[r.status]} />
      </View>
      {r.note ? <Text style={styles.msg}>{r.note}</Text> : null}
      {r.reply ? (
        <Text style={styles.msg}>
          <Text style={styles.replyLabel}>{`${iOwn ? t.yourReply : t.ownerReply(ownerFirst)}: `}</Text>
          {r.reply}
        </Text>
      ) : null}

      {r.status === 'PENDING' && iOwn ? (
        <View style={styles.ac}>
          <Button label={x.decline} variant="outline" size="sm" block={false} onPress={() => setAnswer('DECLINED')} style={styles.grow} testID={`lend-req-no-${r.id}`} />
          <Button label={t.accept} size="sm" block={false} onPress={() => setAnswer('ACCEPTED')} style={styles.grow} testID={`lend-req-yes-${r.id}`} />
        </View>
      ) : open && !iOwn ? (
        <View style={styles.ac}>
          <Button label={r.status === 'ACCEPTED' ? t.cancelLoan : x.cancel} variant="outline" size="sm" block={false} loading={respond.isPending} onPress={cancel} style={styles.grow} />
        </View>
      ) : null}

      {answer ? <AnswerSheet r={r} status={answer} otherFirst={otherFirst} onClose={() => setAnswer(null)} /> : null}
    </View>
  );
}

/** «Godta» / «Avslå» with a short reply – the only place pickup is agreed (there is no chat for utlån). */
function AnswerSheet({ r, status, otherFirst, onClose }: { r: LendRequest; status: 'ACCEPTED' | 'DECLINED'; otherFirst: string; onClose: () => void }) {
  const t = nb.lend;
  const respond = useRespondLend();
  const [reply, setReply] = useState('');
  const yes = status === 'ACCEPTED';
  const send = () =>
    respond.mutate(
      { id: r.id, status, reply },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(yes ? t.acceptedToast : t.declinedToast, { icon: yes ? 'check' : 'x' });
          onClose();
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  return (
    <Sheet
      visible
      onClose={() => !respond.isPending && onClose()}
      title={yes ? t.answerAccept(otherFirst) : t.answerDecline(otherFirst)}
      titleSize="h2"
      subtitle={yes ? t.answerSub : t.answerSubDecline}
    >
      <View style={styles.answer}>
        <View style={styles.period}>
          <Icon name="cal" size={15} color={colors.limeDeep} />
          <Text style={styles.periodText}>{`${r.itemTitle} · ${t.period(day(r.fromDate), day(r.toDate)).toLocaleLowerCase('nb-NO')}`}</Text>
        </View>
        <Field label={yes ? t.replyLabel : nb.xFelles2.lend.reason} hint={`${reply.length}/${REPLY_MAX}`}>
          <Input
            value={reply}
            onChangeText={setReply}
            placeholder={yes ? t.replyPhAccept : t.replyPhDecline}
            maxLength={REPLY_MAX}
            multiline={yes}
            accessibilityLabel={yes ? t.replyLabel : nb.xFelles2.lend.reason}
          />
        </Field>
        {yes ? (
          <Button label={t.confirmAccept} icon="check" size="lg" loading={respond.isPending} onPress={send} />
        ) : (
          // «Avbryt» + «Si nei» side by side (`.xsheet` «Si nei til Sander?»)
          <View style={styles.ac}>
            <Button label={nb.xFelles2.lend.cancelSheet} variant="outline" block={false} onPress={onClose} style={styles.grow} />
            <Button label={nb.xFelles2.lend.decline} block={false} loading={respond.isPending} onPress={send} style={styles.grow} testID="lend-decline-send" />
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // `.ul-rq`
  row: { paddingVertical: 14, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  tp: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tx: { flex: 1, minWidth: 0 },
  b: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  small: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  msg: { marginTop: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.s, backgroundColor: colors.line2, fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.ink2 },
  replyLabel: { fontFamily: fonts.bodySemi, color: colors.ink },
  ac: { flexDirection: 'row', gap: 8, marginTop: 10 },
  grow: { flexGrow: 1, flexBasis: 0 },
  period: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.limeTint },
  periodText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 13.5, color: colors.ink },
  answer: { gap: 14 },
});
