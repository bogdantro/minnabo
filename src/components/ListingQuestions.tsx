import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Listing, ListingQuestion } from '@/domain/types';
import { useAnswerQuestion, useAskQuestion, useDeleteQuestion, useListingQuestions, useProfile } from '@/api/queries';
import { isOpenListing } from '@/domain/editing';
import { postedAgo } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { confirm } from '@/lib/confirm';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import nb from '@/i18n/nb';
import { colors, radius, text } from '@/theme/theme';
import { Avatar, Button, ErrorText, Icon, Input, ListRow, Sheet, TextLink, Tile } from '@/components/ui';
import { ConfirmCheckbox } from '@/components/ui/ConfirmCheckbox';

const MAX_QUESTION = 300;
const MAX_ANSWER = 500;
const BOTTOM = 120;
const q = nb.oppf.q;

type Step = 'list' | 'gate' | 'write' | 'answer';

/**
 * «Spørsmål fra naboer» (0088, «Tilbyr hjelp» only since 0094; design/2027/screens/TjenesteDetaljer.dc.html):
 * a row on the page that opens one sheet – the list, then «Snakke med Jonas?» (a private chat or a public
 * question), the question with a tick that says it is public, and the owner's answer.
 * People kept using it as a message to the helper, hence the two steps before writing.
 * Youth accounts read but don't ask (rule 5): the server refuses it, so the button isn't shown either.
 */
export function ListingQuestions({
  listing,
  meId,
  isOwner,
  youth,
  onContact,
}: {
  listing: Listing;
  meId: string;
  isOwner: boolean;
  youth: boolean;
  /** opens the private chat with the helper */
  onContact: () => void;
}) {
  const { data } = useListingQuestions(listing.id);
  const [step, setStep] = useState<Step | null>(null);
  const questions = data ?? [];
  const n = questions.length;
  return (
    <>
      <ListRow icon="comment" title={nb.oppf.offer.questions} subtitle={nb.oppf.offer.qSub(n)} onPress={() => setStep('list')} testID="questions-row" />
      <QuestionsSheet
        listing={listing}
        questions={questions}
        meId={meId}
        isOwner={isOwner}
        youth={youth}
        onContact={onContact}
        step={step}
        setStep={setStep}
      />
    </>
  );
}

function QuestionsSheet({
  listing,
  questions,
  meId,
  isOwner,
  youth,
  onContact,
  step,
  setStep,
}: {
  listing: Listing;
  questions: ListingQuestion[];
  meId: string;
  isOwner: boolean;
  youth: boolean;
  onContact: () => void;
  step: Step | null;
  setStep: (s: Step | null) => void;
}) {
  const ask = useAskQuestion(listing.id);
  const answer = useAnswerQuestion(listing.id);
  const [body, setBody] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [tried, setTried] = useState(false);
  const [answering, setAnswering] = useState<ListingQuestion | null>(null);
  const [reply, setReply] = useState('');
  const canAsk = !isOwner && !youth && isOpenListing(listing.status);
  const first = listing.owner.displayName.split(' ')[0];
  const close = () => {
    setStep(null);
    setAnswering(null);
  };

  const send = () => {
    if (!understood) {
      setTried(true);
      return;
    }
    ask.mutate(body.trim(), {
      onSuccess: () => {
        setBody('');
        setStep('list');
        toast.success(q.sent, { icon: 'check', bottom: BOTTOM });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: BOTTOM }),
    });
  };
  const publish = () => {
    if (!answering || !reply.trim()) return;
    answer.mutate(
      { id: answering.id, answer: reply.trim() },
      {
        onSuccess: () => {
          setReply('');
          setAnswering(null);
          setStep('list');
          toast.success(q.answered, { icon: 'check', bottom: BOTTOM });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: BOTTOM }),
      },
    );
  };

  const title = step === 'gate' ? q.gateTitle(first) : step === 'write' ? q.ask : step === 'answer' ? q.answerTitle : q.title;
  return (
    <Sheet visible={!!step} onClose={close} title={title} scroll testID="questions-sheet">
      {step === 'list' ? (
        <View>
          {questions.length ? (
            questions.map((item, i) => (
              <QuestionRow
                key={item.id}
                listing={listing}
                item={item}
                first={i === 0}
                meId={meId}
                isOwner={isOwner}
                onAnswer={() => {
                  setAnswering(item);
                  setReply('');
                  setStep('answer');
                }}
              />
            ))
          ) : (
            <Text style={[text.body, styles.none]}>{q.none}</Text>
          )}
          {canAsk ? (
            <Button
              label={q.ask}
              variant="fill"
              onPress={() => {
                setUnderstood(false);
                setTried(false);
                setStep('gate');
              }}
              style={styles.mt12}
            />
          ) : null}
        </View>
      ) : step === 'gate' ? (
        <View style={styles.gap8}>
          <Text style={[text.body, styles.mute, styles.mb10]}>{q.gateBody}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              close();
              onContact();
            }}
            style={({ pressed }) => [styles.opt, styles.optOn, pressed && styles.dim]}
          >
            <Tile icon="msg" size={40} />
            <View style={styles.flex}>
              <Text style={text.title}>{q.contact(first)}</Text>
              <Text style={styles.sub}>{q.contactSub}</Text>
            </View>
            <Icon name="right" size={20} color={colors.ink} />
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setStep('write')} style={({ pressed }) => [styles.opt, pressed && styles.dim]}>
            <Tile icon="globe" size={40} />
            <View style={styles.flex}>
              <Text style={text.title}>{q.public}</Text>
              <Text style={styles.sub}>{q.publicSub}</Text>
            </View>
            <Icon name="right" size={20} color={colors.ink} />
          </Pressable>
        </View>
      ) : step === 'write' ? (
        <View>
          <Text style={[text.label, styles.mb8]}>{q.label}</Text>
          <Input
            value={body}
            onChangeText={(v) => setBody(v.slice(0, MAX_QUESTION))}
            multiline
            placeholder={q.ph}
            accessibilityLabel={q.label}
            style={styles.box}
          />
          <View style={styles.hintRow}>
            <Text style={[text.hint, styles.flex]}>{q.hint}</Text>
            <Text style={text.cap}>{`${body.length}/${MAX_QUESTION}`}</Text>
          </View>
          <View style={styles.mt16}>
            <ConfirmCheckbox
              value={understood}
              onChange={(v) => {
                setUnderstood(v);
                setTried(false);
              }}
            >
              {q.understand}
            </ConfirmCheckbox>
          </View>
          {tried && !understood ? <ErrorText>{q.understandMissing}</ErrorText> : null}
          <Button label={q.send} variant="ink" loading={ask.isPending} disabled={body.trim().length < 3} onPress={send} style={styles.mt18} />
        </View>
      ) : step === 'answer' ? (
        <View>
          <View style={styles.qbox}>
            <Text style={text.body}>{answering?.body}</Text>
          </View>
          <Text style={[text.label, styles.mt16, styles.mb8]}>{q.answerLabel}</Text>
          <Input
            value={reply}
            onChangeText={(v) => setReply(v.slice(0, MAX_ANSWER))}
            multiline
            placeholder={q.answerPh}
            accessibilityLabel={q.answerLabel}
            style={styles.box}
          />
          <Text style={[text.hint, styles.mt6]}>{q.answerHint}</Text>
          <Button label={q.publish} variant="ink" loading={answer.isPending} disabled={!reply.trim()} onPress={publish} style={styles.mt18} />
        </View>
      ) : null}
    </Sheet>
  );
}

function QuestionRow({
  listing,
  item,
  first,
  meId,
  isOwner,
  onAnswer,
}: {
  listing: Listing;
  item: ListingQuestion;
  first: boolean;
  meId: string;
  isOwner: boolean;
  onAnswer: () => void;
}) {
  const author = useProfile(item.authorId).data;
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
  const who = mine ? q.you : (author?.displayName.split(' ')[0] ?? nb.questions.neighbour);
  return (
    <View style={[styles.q, !first && styles.qLine]}>
      <View style={styles.qRow}>
        <Avatar initials={author?.initials ?? 'N'} uri={author?.avatarUrl} seed={item.authorId} size={32} />
        <View style={styles.flex}>
          <Text style={text.cap}>{`${who} · ${postedAgo(item.createdAt, new Date(), true)}`}</Text>
          <Text style={text.body}>{item.body}</Text>
        </View>
      </View>
      {item.answer ? (
        <View style={styles.ans}>
          <Text style={styles.ansBy}>{nb.questions.answerBy(listing.owner.displayName.split(' ')[0])}</Text>
          <Text style={styles.ansText}>{item.answer}</Text>
        </View>
      ) : null}
      <View style={styles.acts}>
        {!item.answer && !isOwner ? <Text style={text.cap}>{nb.questions.waiting}</Text> : null}
        {!item.answer && isOwner ? <Button label={nb.questions.answer} variant="ink" size="sm" block={false} onPress={onAnswer} /> : null}
        {isOwner || mine ? <TextLink label={nb.questions.delete} icon={null} onPress={() => void askRemove()} /> : null}
        {!mine && !isOwner ? <TextLink label={nb.questions.report} icon={null} onPress={() => safePush(`/rapporter?listing=${listing.id}`)} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mute: { color: colors.mute },
  gap8: { gap: 8 },
  mb8: { marginBottom: 8 },
  mb10: { marginBottom: 10 },
  mt6: { marginTop: 6 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  none: { color: colors.mute, paddingTop: 8, paddingBottom: 16 },
  sub: { ...text.tSmall, color: colors.mute },
  dim: { opacity: 0.8 },
  // `.opt` / `.opt.on`: a bordered row card; the private chat is the suggested one
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, padding: 14, borderRadius: radius.option, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.card },
  optOn: { borderColor: colors.ink },
  box: { minHeight: 100, textAlignVertical: 'top' },
  hintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  qbox: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.m, backgroundColor: colors.fill },
  q: { paddingVertical: 14 },
  qLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  qRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  // `.td-ans`: indented under the avatar (32 + 12)
  ans: { marginTop: 10, marginLeft: 44, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.tile, backgroundColor: colors.fill, gap: 2 },
  ansBy: { ...text.cap, fontFamily: text.bodySemi.fontFamily, color: colors.ink },
  ansText: { ...text.tSmall, color: colors.ink2 },
  acts: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 6, marginLeft: 44 },
});
