import { useMemo, useState } from 'react';
import { serverMessage } from '@/lib/errors';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type { Listing, Proposal, PublicProfile } from '@/domain/types';
import nb from '@/i18n/nb';
import { budgetKr } from '@/domain/newHelper';
import { useTilbudTexts } from '@/lib/tilbudTexts';
import { apiClient } from '@/api/client';
import { chatKeys, usePriceGuidance, useProfile, useStartConversation, useTilbudPause } from '@/api/queries';
import { useSession } from '@/auth/session';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { shortDate } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { colors, radius, screenPadding, shadow, text } from '@/theme/theme';
import {
  AmountInput,
  Avatar,
  Button,
  Chip,
  ChipRow,
  DrawnCheck,
  ErrorText,
  FadeUp,
  Icon,
  IconButton,
  Input,
  Note,
  PaymentNote,
  Pill,
  ScaleIn,
  Sheet,
  SlideIn,
  TextLink,
  VerifiedBadge,
  formatAmount,
} from '@/components/ui';

const TIMES = ['kl. 10:00', 'kl. 12:00', 'kl. 14:00', 'kl. 17:00'];
const DURATIONS = ['ca. 1 t', 'ca. 2 t', 'ca. 3 t', 'ca. 5 t', 'Hel dag'];
const MSG_MAX = 500;
const CAVEAT_MAX = 300;
const kr = (n: number) => `${formatAmount(String(n))} kr`;
const g = nb.oppf.gi;

export type GiTilbudSheetProps = {
  listing: Listing;
  visible: boolean;
  onClose: () => void;
  /** Called once the offer is sent (conversation id). */
  onSent: (conversationId: string | null) => void;
  onOpenChat: (conversationId: string | null) => void;
  /** Edit an open tilbud instead of sending a new one (prefilled; «Lagre»). */
  editing?: Proposal | null;
  /**
   * «Tilbyr hjelp» (0076): the helper owns the post and sends the tilbud to the nabo who asked –
   * pass that nabo here (default: the oppdrag's owner) and the chat it happens in.
   */
  recipient?: PublicProfile;
  conversationId?: string;
};

/**
 * Gi tilbud (design/2027/screens/Oppdragsdetaljer.dc.html, the sheet): one form that sends straight away, then «sent».
 * The old «Se over» step stays one tap away («Se hvordan Kari ser det»), and so do the extras the design has no room
 * for: quick amounts, the price guide, saved texts, time and duration.
 */
export function GiTilbudSheet({ listing, visible, onClose, onSent, onOpenChat, editing, recipient, conversationId }: GiTilbudSheetProps) {
  const qc = useQueryClient();
  const me = useCurrentUser();
  const { userId } = useSession();
  const myProfile = useProfile(userId ?? '');
  const startConversation = useStartConversation();
  // two no-shows in 90 days: no new tilbud for a while (0074) – say so before the form, not after
  const pause = useTilbudPause(visible && !editing);
  const pausedUntil = !editing ? pause.data : null;

  const owner = recipient ?? listing.owner;
  const first = owner.displayName.split(' ')[0];
  const budget = budgetKr(listing);
  const mineTexts = useTilbudTexts();
  // a «Tilbyr hjelp» post: the helper answers the neighbour who asked, with the post's own price
  const onOffer = listing.type === 'SERVICE_OFFER';
  // «Som Kari ønsker»: the oppdrag's own time, offered as it is
  const wished = !onOffer ? listing.task?.scheduledText : undefined;
  // gentle only: the job can be fine, but a young helper should think about the way home
  const eveningForYouth = me.isYouth && /kveld|natt/i.test(listing.task?.scheduledText ?? '');
  const place = listing.location.place || listing.location.municipality;
  const days = useMemo(() => {
    const out: { label: string; date: Date }[] = [];
    const now = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      out.push({ label: shortDate(d.toISOString()), date: d });
    }
    return out;
  }, []);

  const [step, setStep] = useState<'form' | 'preview' | 'done'>('form');
  const [amount, setAmount] = useState(editing ? String(Math.round(editing.price.amountMinor / 100)) : budget ? String(budget) : '');
  const [msg, setMsg] = useState(editing?.message ?? '');
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [duration, setDuration] = useState<string | null>(editing?.durationText || null);
  const [durOpen, setDurOpen] = useState(!!editing?.durationText);
  const [caveats, setCaveats] = useState(editing?.caveats ?? '');
  const [resOpen, setResOpen] = useState(!!editing?.caveats);
  const [errAmt, setErrAmt] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [sending, setSending] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);

  const a = Number(amount) || 0;
  const diff = budget != null ? a - budget : null;
  // what earlier tilbud in this category landed on (nothing until there are enough of them)
  const { data: guidance } = usePriceGuidance(listing.category.slug);
  const wishedPicked = !!wished && day === wished;
  const realDay = wishedPicked ? null : day;
  // Editing keeps the time already offered unless a new day/time is picked.
  const when = wishedPicked ? wished : [realDay, realDay ? time : null].filter(Boolean).join(' · ') || (editing?.scheduledText ?? '');
  // The same choice as a timestamp: a picked day (10:00 when no time is chosen),
  // the time already offered when nothing new is picked, otherwise none.
  const scheduledAt = (): string | null => {
    if (wishedPicked) return null;
    const t = /(\d{1,2}):(\d{2})/.exec(realDay ? (time ?? '') : '');
    // no new day picked: keep the day already offered
    const d = days.find((x) => x.label === realDay)?.date ?? (editing?.scheduledAt ? new Date(editing.scheduledAt) : undefined);
    if (!d) return null;
    if (!realDay) return editing?.scheduledAt ?? null;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), t ? Number(t[1]) : 10, t ? Number(t[2]) : 0).toISOString();
  };
  const quick = budget ? [budget - 50, budget, budget + 50].filter((v) => v > 0) : [];
  const templates = onOffer ? nb.giTilbud.offerTemplates(first, realDay) : nb.giTilbud.templates(first, realDay, place);
  const sameText = onOffer ? nb.giTilbud.offerSame : nb.giTilbud.same;
  const dayChips = [...(wished ? [g.asWished(first)] : []), ...days.map((d) => d.label)];

  const close = () => {
    if (sending) return;
    onClose();
    // Reopening after a sent offer starts fresh at the form.
    if (step !== 'form') setStep('form');
  };

  const validate = () => {
    const m = msg.trim().length;
    const eA = a > 0 ? null : g.errAmount;
    const eM = m >= 10 ? null : m === 0 ? g.errMsgEmpty : g.errMsgShort;
    setErrAmt(eA);
    setErrMsg(eM);
    setTries((t) => t + 1);
    return !eA && !eM;
  };

  const send = async () => {
    if (sending) return;
    if (step === 'form' && !validate()) return;
    setSending(true);
    try {
      let id: string | null = null;
      const fields = {
        priceAmountMinor: a * 100,
        message: msg.trim(),
        scheduledText: when ? when.replace(' · ', ' ') : undefined,
        scheduledAt: scheduledAt(),
        durationText: duration ?? '',
        caveats: caveats.trim() || undefined,
      };
      if (editing) {
        await apiClient.editProposal(editing.id, fields);
        id = editing.conversationId;
        qc.invalidateQueries({ queryKey: chatKeys.messages(id) });
        qc.invalidateQueries({ queryKey: chatKeys.proposal(editing.id) });
        qc.invalidateQueries({ queryKey: ['conversations'] });
        qc.invalidateQueries({ queryKey: ['proposals'] });
      } else {
        if (!userId) throw new Error('not signed in');
        const conv = conversationId ? { id: conversationId } : await startConversation.mutateAsync(listing.id);
        await apiClient.sendProposal({ conversationId: conv.id, listingId: listing.id, ...fields });
        id = conv.id;
        qc.invalidateQueries({ queryKey: chatKeys.messages(conv.id) });
        qc.invalidateQueries({ queryKey: ['conversations'] });
        // every list of tilbud: this oppdrag's, and «Mine tilbud» (the youth app reads ['proposals', 'sent'])
        qc.invalidateQueries({ queryKey: ['proposals'] });
      }
      haptics.success();
      setConvId(id);
      setStep('done');
      onSent(id);
    } catch (e) {
      toast.error(serverMessage(e, nb.giTilbud.sendFailed));
    } finally {
      setSending(false);
    }
  };

  const addText = (t: string) => {
    const cur = msg.trim();
    setMsg(`${cur ? `${cur} ` : ''}${t}`.slice(0, MSG_MAX));
    setErrMsg(null);
  };

  const myRating = myProfile.data?.rating;
  const myJobs = myProfile.data?.completedTasks;
  const sheetTitle = editing ? g.editTitle : g.title;

  if (pausedUntil) {
    return (
      <Sheet visible={visible} onClose={close} testID="gi-tilbud">
        <PauseView until={pausedUntil} onClose={close} />
      </Sheet>
    );
  }

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={step === 'form' ? sheetTitle : undefined}
      hideClose={step === 'done'}
      scroll
      heightRatio={0.94}
      dismissible={!sending}
      testID="gi-tilbud"
    >
      {step === 'form' ? (
        <View style={styles.form}>
          {/* Pris */}
          <View style={styles.fld}>
            <View style={styles.lrow}>
              <Text style={text.label}>{g.price}</Text>
              {budget ? <Text style={styles.cap}>{onOffer ? nb.giTilbud.offerPrice(kr(budget)) : g.budget(kr(budget))}</Text> : null}
            </View>
            <AmountInput
              value={amount}
              onChangeText={(v) => {
                setAmount(v.replace(/\D/g, '').slice(0, 6));
                setErrAmt(null);
              }}
              error={!!errAmt}
              suffix="kr"
              accessibilityLabel={nb.giTilbud.amountLabel}
            />
            {/* the design's «Ca. pris / Fast pris» has no field in a tilbud yet (LEFT_OUT): quick amounts sit here */}
            {quick.length ? (
              <View style={styles.quickRow}>
                {quick.map((v) => {
                  const on = a === v;
                  return (
                    <Pressable
                      key={v}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => {
                        setAmount(String(v));
                        setErrAmt(null);
                      }}
                      style={[styles.qchip, on && styles.qchipOn]}
                    >
                      <Text style={[styles.qchipText, on && styles.qchipTextOn]}>{kr(v)}</Text>
                    </Pressable>
                  );
                })}
                {a > 0 && diff != null ? (
                  <Text style={[text.hint, styles.amtHint]}>
                    {diff === 0 ? sameText : diff < 0 ? nb.giTilbud.under(kr(-diff)) : nb.giTilbud.over(kr(diff))}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {guidance ? (
              <View style={styles.guide}>
                <Icon name="chart" size={15} color={colors.mute} />
                <Text style={[text.hint, styles.flex]}>
                  {nb.giTilbud.usualArea(formatAmount(String(guidance.low)), formatAmount(String(guidance.high)))}
                </Text>
              </View>
            ) : null}
            {errAmt ? <ErrorText shakeKey={tries}>{errAmt}</ErrorText> : null}
          </View>

          {/* Kort melding */}
          <View style={styles.fld}>
            <View style={styles.lrow}>
              <Text style={text.label}>{g.message}</Text>
              <Text style={[styles.cap, msg.length > MSG_MAX - 20 && styles.capWarn]}>{`${msg.length}/${MSG_MAX}`}</Text>
            </View>
            <Input
              value={msg}
              onChangeText={(v) => {
                setMsg(v.slice(0, MSG_MAX));
                setErrMsg(null);
              }}
              multiline
              placeholder={onOffer ? nb.giTilbud.offerMessagePh : g.messagePh}
              error={!!errMsg}
              accessibilityLabel={g.message}
              style={styles.textarea}
            />
            <View style={styles.bleed}>
              <ChipRow>
                {templates.map((t) => (
                  <Chip key={t} label={t} icon="plus" onPress={() => addText(t)} />
                ))}
                {mineTexts.texts.map((t) => (
                  <Chip
                    key={`mine-${t}`}
                    label={t.length > 32 ? `${t.slice(0, 30)} …` : t}
                    icon="file"
                    accessibilityHint={nb.giTilbud.myTextHint}
                    onPress={() => {
                      setMsg(t.slice(0, MSG_MAX));
                      setErrMsg(null);
                    }}
                    onLongPress={() => {
                      mineTexts.remove(t);
                      toast.info(nb.giTilbud.myTextRemoved, { icon: 'trash' });
                    }}
                  />
                ))}
              </ChipRow>
            </View>
            {msg.trim().length >= 10 && !mineTexts.texts.includes(msg.trim()) ? (
              <TextLink
                label={nb.giTilbud.saveText}
                icon="plus"
                onPress={() => {
                  mineTexts.add(msg);
                  toast.success(nb.giTilbud.textSaved, { icon: 'check' });
                }}
                style={styles.start}
              />
            ) : null}
            {errMsg ? <ErrorText shakeKey={tries}>{errMsg}</ErrorText> : null}
          </View>

          {/* Når kan du? */}
          <View style={styles.fld}>
            <Text style={text.label}>{g.when}</Text>
            <View style={styles.bleed}>
              <ChipRow>
                {dayChips.map((label, k) => {
                  // the «Som Kari ønsker» chip stands for the oppdrag's own time
                  const value = wished && k === 0 ? wished : label;
                  return <Chip key={label} label={label} selected={day === value} onPress={() => setDay(day === value ? null : value)} />;
                })}
              </ChipRow>
            </View>
            {realDay ? (
              <>
                <Text style={[text.hint, styles.mt4]}>{g.time}</Text>
                <View style={styles.bleed}>
                  <ChipRow>
                    {TIMES.map((t) => (
                      <Chip key={t} label={t} selected={time === t} onPress={() => setTime(time === t ? null : t)} />
                    ))}
                  </ChipRow>
                </View>
              </>
            ) : null}
            {eveningForYouth ? (
              <Note icon="moon" style={styles.mt4}>
                {nb.giTilbud.youthEvening}
              </Note>
            ) : null}
            {durOpen ? (
              <>
                <Text style={[text.hint, styles.mt4]}>{g.duration}</Text>
                <View style={styles.bleed}>
                  <ChipRow>
                    {DURATIONS.map((d) => (
                      <Chip key={d} label={d} selected={duration === d} onPress={() => setDuration(duration === d ? null : d)} />
                    ))}
                  </ChipRow>
                </View>
              </>
            ) : (
              <TextLink label={g.addDuration} icon="plus" onPress={() => setDurOpen(true)} style={styles.start} />
            )}
            {resOpen ? (
              <Input
                value={caveats}
                onChangeText={(v) => setCaveats(v.slice(0, CAVEAT_MAX))}
                multiline
                placeholder={g.caveatPh}
                accessibilityLabel={g.caveatLabel}
                style={styles.textareaSm}
              />
            ) : (
              <TextLink label={g.addCaveat} icon="plus" onPress={() => setResOpen(true)} style={styles.start} />
            )}
          </View>

          <PaymentNote />
          <View style={styles.sendCol}>
            <Button
              label={editing ? g.save : g.send}
              variant="ink"
              size="lg"
              onPress={send}
              loading={sending}
              loadingLabel={editing ? g.saving : g.sending}
              block
            />
            <TextLink
              label={g.preview(first)}
              icon="eye"
              onPress={() => {
                if (validate()) setStep('preview');
              }}
              style={styles.center}
            />
          </View>
        </View>
      ) : step === 'preview' ? (
        <SlideIn direction="forward">
          <View style={styles.head}>
            <IconButton icon="back" variant="fill" iconSize={18} accessibilityLabel={nb.giTilbud.backToForm} onPress={() => !sending && setStep('form')} />
            <Text style={[text.sheetTitle, styles.flex]} accessibilityRole="header">
              {nb.giTilbud.seenAs(first)}
            </Text>
          </View>
          <View style={[styles.pvcard, shadow.card]}>
            <View style={styles.row12}>
              <Avatar initials={me.initials} uri={me.avatarUrl} me size={48} />
              <View style={styles.flex}>
                <Text style={text.title} numberOfLines={1}>
                  {me.displayName}
                </Text>
                {myRating?.count || myJobs ? (
                  <Text style={text.tSmall}>
                    {[myRating?.count ? `★ ${myRating.average.toFixed(1).replace('.', ',')} (${myRating.count})` : null, myJobs ? nb.giTilbud.jobs(myJobs) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                ) : null}
              </View>
              <Pill label={nb.giTilbud.isNew} tone="ok" />
            </View>
            <View style={[styles.row8, styles.mt10]}>
              <VerifiedBadge label={nb.giTilbud.vipps} />
              {me.place || me.municipality ? (
                <Text style={[text.meta, styles.flex]} numberOfLines={1}>{`· ${me.place || me.municipality}`}</Text>
              ) : null}
            </View>
            <View style={styles.divider} />
            <View style={styles.priceRow}>
              <View style={styles.gap4}>
                <Text style={text.cap}>{g.price}</Text>
                <Text style={text.stat}>{kr(a)}</Text>
              </View>
              {diff != null ? (
                <Pill
                  label={
                    diff === 0
                      ? sameText
                      : diff < 0
                        ? (onOffer ? nb.giTilbud.offerUnder : nb.giTilbud.underBudget)(kr(-diff))
                        : (onOffer ? nb.giTilbud.offerOver : nb.giTilbud.overBudget)(kr(diff))
                  }
                  tone={diff > 0 ? 'warn' : 'neutral'}
                />
              ) : null}
            </View>
            {when || duration ? (
              <View style={[styles.row8, styles.mt14]}>
                <Icon name="cal" size={18} color={colors.ink} />
                <Text style={[text.bodySemi, styles.flex]}>{[when, duration].filter(Boolean).join(' · ')}</Text>
              </View>
            ) : null}
            <View style={styles.quote}>
              <Text style={text.body}>{msg.trim()}</Text>
            </View>
            {caveats.trim() ? (
              <View style={[styles.row8, styles.mt10, styles.top]}>
                <Icon name="info" size={16} color={colors.mute} />
                <Text style={[text.tSmall, styles.flex]}>{`${nb.giTilbud.caveatsShort} ${caveats.trim()}`}</Text>
              </View>
            ) : null}
          </View>
          <PaymentNote style={styles.mt14} />
          <Button
            label={editing ? g.save : g.send}
            variant="ink"
            size="lg"
            onPress={send}
            loading={sending}
            loadingLabel={editing ? g.saving : g.sending}
            block
            style={styles.mt16}
          />
        </SlideIn>
      ) : (
        <View style={styles.done}>
          <ScaleIn>
            <DrawnCheck size={72} bg={colors.lime} tickColor={colors.ink} tickSize={36} />
          </ScaleIn>
          <FadeUp delay={120}>
            <Text style={[text.h2, styles.center]} accessibilityRole="header">
              {editing ? g.doneEdited : g.doneTitle}
            </Text>
          </FadeUp>
          <FadeUp delay={180}>
            <Text style={[text.body, styles.muteCenter]}>{g.doneSub(first)}</Text>
          </FadeUp>
          <FadeUp delay={240} style={styles.doneActions}>
            <Button label={g.seeChat} variant="ink" block onPress={() => onOpenChat(convId)} />
            <Button label={g.done} variant="ghost" block onPress={close} />
          </FadeUp>
        </View>
      )}
    </Sheet>
  );
}

/** «Pause fra å gi tilbud» – two no-shows in 90 days (0074). «Hvorfor?» says why right here. */
function PauseView({ until, onClose }: { until: string; onClose: () => void }) {
  const [why, setWhy] = useState(false);
  return (
    <FadeUp>
      <View style={styles.done} testID="tilbud-pause">
        <View style={styles.ei}>
          <Icon name="pause" size={26} color={colors.ink} />
        </View>
        <Text style={[text.h2, styles.center]} accessibilityRole="header">
          {g.pauseTitle}
        </Text>
        <Text style={[text.body, styles.muteCenter]}>{g.pauseBody(new Date(until).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' }))}</Text>
        {why ? <Text style={[text.tSmall, styles.muteCenter]}>{g.whyBody}</Text> : <TextLink label={g.why} icon="info" onPress={() => setWhy(true)} />}
        <Button label={g.close} variant="fill" block onPress={onClose} style={styles.mt8} />
      </View>
    </FadeUp>
  );
}

const styles = StyleSheet.create({
  form: { gap: 24 },
  fld: { gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center', alignSelf: 'center' },
  muteCenter: { textAlign: 'center', color: colors.mute },
  start: { alignSelf: 'flex-start' },
  top: { alignItems: 'flex-start' },
  gap4: { gap: 4 },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  row8: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lrow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  cap: { ...text.cap, color: colors.mute },
  capWarn: { color: colors.danger },
  quickRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  qchip: { minHeight: 40, paddingHorizontal: 15, borderRadius: radius.pill, backgroundColor: colors.fill, justifyContent: 'center' },
  qchipOn: { backgroundColor: colors.ink },
  qchipText: { ...text.bodySemi, color: colors.ink },
  qchipTextOn: { color: colors.white },
  amtHint: { marginLeft: 'auto' },
  guide: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textarea: { minHeight: 96, textAlignVertical: 'top' },
  textareaSm: { minHeight: 72, textAlignVertical: 'top' },
  // the sheet has side padding; the chip scrollers go edge to edge (`.od-bleed`)
  bleed: { marginHorizontal: -screenPadding },
  sendCol: { gap: 4, marginTop: -8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  pvcard: { borderRadius: radius.card, backgroundColor: colors.card, padding: 18 },
  divider: { height: 1, backgroundColor: colors.line2, marginVertical: 14 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap' },
  quote: { marginTop: 12, backgroundColor: colors.fill, borderRadius: radius.m, paddingVertical: 12, paddingHorizontal: 14 },
  // `.od-done`: centred icon disc, heading, line, buttons
  done: { alignItems: 'center', gap: 10, paddingTop: 12, paddingBottom: 4 },
  ei: { width: 72, height: 72, borderRadius: radius.pill, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  doneActions: { alignSelf: 'stretch', gap: 8, marginTop: 14 },
});
