import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Listing, ListingQuestion } from '@/domain/types';
import { useAnswerQuestion, useAskQuestion, useDeleteQuestion, useListingQuestions } from '@/api/queries';
import { isOpenListing } from '@/domain/editing';
import { postedAgo } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { confirm } from '@/lib/confirm';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import nb from '@/i18n/nb';
import { colors, text } from '@/theme/theme';
import { Button, Input, Sheet } from '@/components/ui';
import { DetailSection, PlainLink } from '@/components/listing/Detail27';

const MAX_QUESTION = 300;
const MAX_ANSWER = 500;
/** a question is too short to be useful under this many characters (the design's «Send» stays off) */
const MIN_QUESTION = 3;
/** «Du spurte nå» only right after asking; later the question reads like everybody else's */
const JUST_NOW_MS = 5 * 60 * 1000;
const BOTTOM = 120;
const q = nb.oppf.q;
const xq = nb.xo.offer;

/**
 * «Spørsmål fra naboer» (0088, «Tilbyr hjelp» only since 0094; design/final-2027/source/Ny-TjenesteDetaljer.html):
 * on the page the first question with its answer, «N spørsmål» and «Still et spørsmål»; the sheet lists them
 * all with a field at the bottom that publishes straight away (the keyboard's key says «Send»). The owner
 * answers from the same sheet. Youth accounts read but don't ask (rule 5): the server refuses it, so the field
 * isn't shown either.
 */
export function ListingQuestions({
  listing,
  meId,
  isOwner,
  youth,
  style,
}: {
  listing: Listing;
  meId: string;
  isOwner: boolean;
  youth: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { data } = useListingQuestions(listing.id);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(false);
  const questions = data ?? [];
  const first = listing.owner.displayName.split(' ')[0];
  const canAsk = !isOwner && !youth && isOpenListing(listing.status);
  // the page shows an answered question when there is one: an unanswered one says little
  const preview = questions.find((x) => !!x.answer) ?? questions[0];
  const openSheet = (withKeyboard: boolean) => {
    setFocus(withKeyboard);
    setOpen(true);
  };
  return (
    <DetailSection
      title={xq.qTitle}
      action={questions.length ? { label: xq.qCount(questions.length), onPress: () => openSheet(false), testID: 'questions-row' } : undefined}
      style={style}
    >
      {preview ? <QuestionView item={preview} owner={first} meId={meId} last /> : <Text style={styles.none}>{xq.qNone}</Text>}
      {canAsk ? (
        <Button label={xq.qAsk} icon="comment" variant="fill" size="sm" block={false} onPress={() => openSheet(true)} style={styles.ask} testID="ask-question" />
      ) : null}
      <QuestionsSheet
        visible={open}
        onClose={() => setOpen(false)}
        listing={listing}
        questions={questions}
        meId={meId}
        isOwner={isOwner}
        canAsk={canAsk}
        autoFocus={focus}
      />
    </DetailSection>
  );
}

/** One `.td-qa`: the question in bold, the answer beside a lime rule, and who/when under it. */
function QuestionView({ item, owner, meId, last }: { item: ListingQuestion; owner: string; meId: string; last?: boolean }) {
  const now = new Date();
  const ago = postedAgo(item.answeredAt ?? item.createdAt, now, true);
  const mine = item.authorId === meId;
  const meta = item.answer
    ? xq.qAnswer(owner, ago)
    : mine && now.getTime() - Date.parse(item.createdAt) < JUST_NOW_MS
      ? xq.qMine(owner)
      : xq.qWaiting(postedAgo(item.createdAt, now, true));
  return (
    <View style={[styles.qa, !last && styles.qaLine]}>
      <Text style={text.xdQaB}>{item.body}</Text>
      {item.answer ? <Text style={styles.ans}>{item.answer}</Text> : null}
      <Text style={styles.meta}>{meta}</Text>
    </View>
  );
}

function QuestionsSheet({
  visible,
  onClose,
  listing,
  questions,
  meId,
  isOwner,
  canAsk,
  autoFocus,
}: {
  visible: boolean;
  onClose: () => void;
  listing: Listing;
  questions: ListingQuestion[];
  meId: string;
  isOwner: boolean;
  canAsk: boolean;
  autoFocus: boolean;
}) {
  const ask = useAskQuestion(listing.id);
  const answer = useAnswerQuestion(listing.id);
  const [body, setBody] = useState('');
  const [answering, setAnswering] = useState<ListingQuestion | null>(null);
  const [reply, setReply] = useState('');
  const first = listing.owner.displayName.split(' ')[0];

  const send = () => {
    const t = body.trim();
    if (t.length < MIN_QUESTION || ask.isPending) return;
    ask.mutate(t, {
      onSuccess: () => {
        setBody('');
        toast.success(xq.qSent, { icon: 'check', bottom: BOTTOM });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: BOTTOM }),
    });
  };
  const publish = () => {
    if (!answering || !reply.trim() || answer.isPending) return;
    answer.mutate(
      { id: answering.id, answer: reply.trim() },
      {
        onSuccess: () => {
          setReply('');
          setAnswering(null);
          toast.success(q.answered, { icon: 'check', bottom: BOTTOM });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: BOTTOM }),
      },
    );
  };

  const footer = answering ? (
    <View style={styles.foot}>
      <Input
        value={reply}
        onChangeText={(v) => setReply(v.slice(0, MAX_ANSWER))}
        placeholder={q.answerPh}
        accessibilityLabel={q.answerLabel}
        returnKeyType="send"
        onSubmitEditing={publish}
        autoFocus
        containerStyle={styles.field}
        style={styles.round}
      />
      <Button label={q.publish} size="md" block={false} loading={answer.isPending} disabled={!reply.trim()} onPress={publish} />
    </View>
  ) : canAsk ? (
    <View style={styles.foot}>
      <Input
        value={body}
        onChangeText={(v) => setBody(v.slice(0, MAX_QUESTION))}
        placeholder={xq.qPh(first)}
        accessibilityLabel={xq.qA11y}
        returnKeyType="send"
        onSubmitEditing={send}
        autoFocus={autoFocus}
        containerStyle={styles.field}
        style={styles.round}
        testID="question-input"
      />
      <Button label={xq.qSend} size="md" block={false} loading={ask.isPending} disabled={body.trim().length < MIN_QUESTION} onPress={send} testID="question-send" />
    </View>
  ) : undefined;

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        setAnswering(null);
        onClose();
      }}
      title={xq.qTitle}
      scroll
      heightRatio={0.92}
      footer={footer}
      testID="questions-sheet"
    >
      <Text style={styles.note}>{xq.qNote}</Text>
      {questions.length ? (
        questions.map((item, i) => (
          <View key={item.id}>
            <QuestionView item={item} owner={first} meId={meId} last />
            <QuestionActions
              listing={listing}
              item={item}
              meId={meId}
              isOwner={isOwner}
              onAnswer={() => {
                setReply('');
                setAnswering(item);
              }}
            />
            {i < questions.length - 1 ? <View style={styles.qaLine} /> : null}
          </View>
        ))
      ) : (
        <Text style={styles.none}>{xq.qNone}</Text>
      )}
    </Sheet>
  );
}

/** The quiet actions under a question: the owner answers or deletes, the asker deletes, others report. */
function QuestionActions({ listing, item, meId, isOwner, onAnswer }: { listing: Listing; item: ListingQuestion; meId: string; isOwner: boolean; onAnswer: () => void }) {
  const remove = useDeleteQuestion(listing.id);
  const mine = item.authorId === meId;
  const askRemove = async () => {
    const ok = await confirm({ title: nb.questions.deleteTitle, confirmLabel: nb.questions.deleteConfirm, destructive: true });
    if (!ok) return;
    remove.mutate(item.id, {
      onSuccess: () => toast.info(q.deleted, { icon: 'trash', bottom: BOTTOM }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: BOTTOM }),
    });
  };
  if (!isOwner && !mine && !meId) return null;
  return (
    <View style={styles.acts}>
      {!item.answer && isOwner ? <Button label={nb.questions.answer} variant="ink" size="sm" block={false} onPress={onAnswer} /> : null}
      {isOwner || mine ? <PlainLink label={nb.questions.delete} onPress={() => void askRemove()} small color={colors.mute} /> : null}
      {!mine && !isOwner ? <PlainLink label={nb.questions.report} onPress={() => safePush(`/rapporter?listing=${listing.id}`)} small color={colors.mute} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  none: { ...text.body, color: colors.mute, paddingVertical: 8 },
  ask: { alignSelf: 'flex-start', marginTop: 10 },
  // `.td-qa`
  qa: { paddingVertical: 14 },
  qaLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  ans: { ...text.xdQaP, marginTop: 6, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: colors.odQaLine },
  meta: { ...text.xdRevSmall, marginTop: 6 },
  note: { ...text.tSmall, color: colors.mute, marginTop: 14, marginBottom: 4 },
  acts: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: -4, paddingBottom: 12 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12 },
  field: { flex: 1, minWidth: 0 },
  // `.xin` in the footer: 48 high, round ends
  round: { minHeight: 48, borderRadius: 24 },
});
