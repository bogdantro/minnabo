/**
 * The ⋯ on a Fellesskap post (final 2027, Ny-Fellesskap «Valg for innlegget»): «Lagre innlegget» / «Fjern fra
 * lagrede», «Del», «Skjul fra feeden» and «Rapporter innlegget» on someone else's post; «Rediger», «Merk som
 * ferdig» / «Åpne igjen», «Del» and «Slett innlegget» on my own. «Rapporter innlegget» opens «Hva er galt?» here,
 * with the reasons as radios and «Takk for at du sa fra» when it is sent.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { NoticeboardPost } from '@/domain/types';
import { useSubmitReport } from '@/api/queries';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { colors, fonts } from '@/theme/theme';
import { Button, DrawnCheck, ErrorText, OptionRow, Sheet } from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.xFelles;

export function FeedPostMenu({
  post,
  mine,
  saved,
  onClose,
  onSave,
  onShare,
  onHide,
  onEdit,
  onDone,
  onRemove,
  onReported,
}: {
  post: NoticeboardPost | null;
  mine: boolean;
  saved: boolean;
  onClose: () => void;
  onSave: (p: NoticeboardPost) => void;
  onShare: (p: NoticeboardPost) => void;
  onHide: (p: NoticeboardPost) => void;
  onEdit: (p: NoticeboardPost) => void;
  onDone: (p: NoticeboardPost) => void;
  onRemove: (p: NoticeboardPost) => void;
  /** the report is sent: the post is hidden for me */
  onReported: (p: NoticeboardPost) => void;
}) {
  const [reporting, setReporting] = useState<NoticeboardPost | null>(null);
  const pick = (fn: (p: NoticeboardPost) => void) => () => {
    if (!post) return;
    const p = post;
    onClose();
    fn(p);
  };
  return (
    <>
      <Sheet visible={!!post} onClose={onClose} kind="menu" testID="feed-post-menu">
        {post ? (
          mine ? (
            <>
              <OptionRow icon="edit" title={t.edit} onPress={pick(onEdit)} testID="menu-edit" />
              <OptionRow icon={post.doneAt ? 'undo' : 'check'} title={post.doneAt ? t.reopen : t.markDone} onPress={pick(onDone)} testID="menu-done" />
              <OptionRow icon="share" title={t.share} onPress={pick(onShare)} testID="menu-share" />
              <OptionRow icon="trash" title={t.remove} danger last onPress={pick(onRemove)} testID="menu-remove" />
            </>
          ) : (
            <>
              <OptionRow icon={saved ? 'bookmarkf' : 'bookmark'} title={saved ? t.unsave : t.save} onPress={pick(onSave)} testID="menu-save" />
              <OptionRow icon="share" title={t.share} onPress={pick(onShare)} testID="menu-share" />
              <OptionRow icon="eye" title={t.hide} onPress={pick(onHide)} testID="menu-hide" />
              <OptionRow icon="flag" title={t.report} danger last onPress={pick((p) => setReporting(p))} testID="menu-report" />
            </>
          )
        ) : null}
      </Sheet>
      {reporting ? <ReportSheet post={reporting} onClose={() => setReporting(null)} onSent={() => onReported(reporting)} /> : null}
    </>
  );
}

/** «Hva er galt?» – a post can't be a report target of its own, so it goes in as its author with the post named. */
function ReportSheet({ post, onClose, onSent }: { post: NoticeboardPost; onClose: () => void; onSent: () => void }) {
  const submit = useSubmitReport();
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const send = () => {
    if (!reason) {
      setTried(true);
      haptics.warning();
      return;
    }
    submit.mutate(
      { targetType: 'USER', targetId: post.authorProfileId, reason, details: `Innlegg i Fellesskap: «${post.title}» (${post.id})` },
      {
        onSuccess: () => {
          haptics.success();
          setDone(true);
          onSent();
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };
  if (done) {
    return (
      <Sheet visible onClose={onClose} hideClose testID="report-done">
        <View style={styles.ok}>
          <DrawnCheck size={56} />
          <Text style={styles.okT} {...HEADING_2}>
            {t.reportDoneTitle}
          </Text>
          <Text style={styles.okB}>{t.reportDoneBody}</Text>
        </View>
        <Button label={t.reportDone} onPress={onClose} />
      </Sheet>
    );
  }
  return (
    <Sheet visible onClose={onClose} title={t.reportTitle} subtitle={t.reportSub} testID="report-sheet">
      <View accessibilityRole="radiogroup" accessibilityLabel={t.reportTitle}>
        {t.reportReasons.map((r, i) => (
          <OptionRow key={r} title={r} selected={reason === r} last={i === t.reportReasons.length - 1} onPress={() => setReason(r)} testID={`report-reason-${i}`} />
        ))}
      </View>
      {tried && !reason ? <ErrorText>{t.reportPick}</ErrorText> : null}
      <View style={styles.send}>
        <Button label={t.reportSend} variant="danger" onPress={send} loading={submit.isPending} testID="report-send" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  ok: { alignItems: 'center', gap: 8, paddingTop: 6, paddingBottom: 16 },
  okT: { marginTop: 6, fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink, textAlign: 'center' },
  okB: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute, textAlign: 'center' },
  send: { marginTop: 16 },
});
