import { useMemo, useState } from 'react';
import { serverMessage } from '@/lib/errors';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type { Listing, Proposal, ProposalPriceKind, PublicProfile } from '@/domain/types';
import nb from '@/i18n/nb';
import { budgetKr } from '@/domain/newHelper';
import { useTilbudTexts } from '@/lib/tilbudTexts';
import { apiClient } from '@/api/client';
import { chatKeys, usePriceGuidance, useProfile, useStartConversation, useTilbudPause } from '@/api/queries';
import { useSession } from '@/auth/session';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { categoryArtId } from '@/domain/categories';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { midLine } from '@/lib/midLine';
import { CHIP_HIT_SLOP, colors, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { Image } from '@/components/ui/Image';
import {
  Avatar,
  Button,
  Chip,
  DrawnCheck,
  ErrorText,
  FadeUp,
  Icon,
  IconButton,
  Input,
  Note,
  PAYMENT_NOTE_SHORT,
  PaymentNote,
  Pill,
  ScaleIn,
  Sheet,
  SlideIn,
  TextLink,
  VerifiedBadge,
  formatAmount,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

// `.od-amt`: ± 50 kr, never below 50 or above 20 000
const STEP = 50;
const MIN_AMOUNT = 50;
const MAX_AMOUNT = 20000;
// the three quick amounts sit 100 kr apart round the budget (design: 500 / 600 / 700 for ca. 600 kr)
const QUICK_GAP = 100;
const MSG_MAX = 300;
const MSG_MIN = 10;
const CAVEAT_MAX = 300;
const DURATIONS = ['ca. 1 t', 'ca. 2 t', 'ca. 3 t', 'ca. 5 t', 'Hel dag'];
const DAYS = 4;
const WEEKDAY = ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'];
const kr = (n: number) => `${formatAmount(String(n))} kr`;
const g = nb.oppf.gi;
const xg = nb.xo.gi;
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export type GiTilbudSheetProps = {
  listing: Listing;
  visible: boolean;
  onClose: () => void;
  /** Called once the offer is sent (conversation id). */
  onSent: (conversationId: string | null) => void;
  onOpenChat: (conversationId: string | null) => void;
  /** Edit an open tilbud instead of sending a new one (prefilled; «Lagre endringen»). */
  editing?: Proposal | null;
  /**
   * «Tilbyr hjelp» (0076): the helper owns the post and sends the tilbud to the nabo who asked –
   * pass that nabo here (default: the oppdrag's owner) and the chat it happens in.
   */
  recipient?: PublicProfile;
  conversationId?: string;
};

/**
 * Gi tilbud (design/final-2027/source/Ny-Oppdrag.html, the offer sheet; board Ny-Oppdrag-Tilbud): the job in a warm
 * card, «Din pris» with «Omtrentlig pris / Fast pris», ± and three quick amounts, four day chips, the message with
 * ready-made lines, an optional «Forbehold», and «Send tilbud · ca. 600 kr» pinned at the bottom. Then «Tilbudet er
 * sendt». Kept from before, one tap away: the price guide line, saved texts, duration and «Se hvordan Kari ser det».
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
  const ownerShort = `${first}${owner.displayName.split(' ')[1] ? ` ${owner.displayName.split(' ')[1][0]}.` : ''}`;
  const budget = budgetKr(listing);
  const mineTexts = useTilbudTexts();
  const onOffer = listing.type === 'SERVICE_OFFER';
  const wish = !onOffer ? listing.task?.scheduledText : undefined;
  const wishTime = /(\d{1,2})[:.](\d{2})/.exec(wish ?? '');
  // gentle only: the job can be fine, but a young helper should think about the way home
  const eveningForYouth = me.isYouth && /kveld|natt/i.test(listing.task?.scheduledText ?? '');
  const cat = categoryArtId(listing.category.slug);
  const photo = listing.images[0]?.url;

  // `.od-days`: today and the next three days. A day the owner asked for shows their time under it.
  const days = useMemo(() => {
    const now = new Date();
    const wanted = new Set(listing.task?.scheduledDays ?? []);
    return Array.from({ length: DAYS }, (_, i) => {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const label = i === 0 ? xg.today : i === 1 ? xg.tomorrow : WEEKDAY[date.getDay()];
      const asked = wanted.has(isoDay(date));
      const sub = asked && wishTime ? `${wishTime[1].padStart(2, '0')}:${wishTime[2]}` : xg.allDay;
      return { key: isoDay(date), label, sub, date, asked };
    });
  }, [listing.task?.scheduledDays, wishTime]);
  const askedDay = days.find((d) => d.asked)?.key ?? null;

  const [step, setStep] = useState<'form' | 'preview' | 'done'>('form');
  const [kind, setKind] = useState<ProposalPriceKind>(editing?.priceKind ?? 'APPROX');
  const [amount, setAmount] = useState(editing ? Math.round(editing.price.amountMinor / 100) : (budget ?? 0));
  const [msg, setMsg] = useState(editing?.message ?? '');
  const [day, setDay] = useState<string | null>(editing ? null : askedDay);
  const [duration, setDuration] = useState<string | null>(editing?.durationText || null);
  const [durOpen, setDurOpen] = useState(!!editing?.durationText);
  const [caveats, setCaveats] = useState(editing?.caveats ?? '');
  const [resOpen, setResOpen] = useState(!!editing?.caveats);
  const [tried, setTried] = useState(false);
  const [tries, setTries] = useState(0);
  const [sending, setSending] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);

  const msgOk = msg.trim().length >= MSG_MIN;
  const amtOk = amount >= MIN_AMOUNT;
  const priceText = `${kind === 'APPROX' ? 'ca. ' : ''}${kr(amount)}`;
  const picked = days.find((d) => d.key === day);
  // what the owner reads: «I morgen 17:00», «Lør hele dagen»; nothing picked keeps an edited tilbud's own time
  const when = picked ? `${picked.label} ${picked.sub}` : (editing?.scheduledText ?? '');
  const scheduledAt = (): string | null => {
    if (!picked) return editing?.scheduledAt ?? null;
    const h = picked.asked && wishTime ? Number(wishTime[1]) : 10;
    const m = picked.asked && wishTime ? Number(wishTime[2]) : 0;
    return new Date(picked.date.getFullYear(), picked.date.getMonth(), picked.date.getDate(), h, m).toISOString();
  };
  const quick = budget ? [budget - QUICK_GAP, budget, budget + QUICK_GAP].filter((v) => v >= MIN_AMOUNT) : [];
  const quickLabels = [xg.under, xg.budget, xg.over];
  const templates = [...(picked ? [xg.tplDay(`${picked.label.toLowerCase()}${picked.sub !== xg.allDay ? ` kl. ${picked.sub}` : ''}`)] : []), ...xg.tpl].filter((t) => !msg.includes(t));
  const { data: guidance } = usePriceGuidance(listing.category.slug);

  const close = () => {
    if (sending) return;
    onClose();
    // Reopening after a sent offer starts fresh at the form.
    if (step !== 'form') setStep('form');
  };

  const validate = () => {
    setTried(true);
    setTries((t) => t + 1);
    return msgOk && amtOk;
  };

  const send = async () => {
    if (sending) return;
    if (step === 'form' && !validate()) {
      haptics.warning();
      return;
    }
    setSending(true);
    try {
      let id: string | null = null;
      const fields = {
        priceAmountMinor: amount * 100,
        priceKind: kind,
        message: msg.trim(),
        scheduledText: when || undefined,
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
        // every list of tilbud: this oppdrag's, «Tilbud du har sendt» and the youth app (['proposals', 'sent'])
        qc.invalidateQueries({ queryKey: ['proposals'] });
        qc.invalidateQueries({ queryKey: ['offer-count'] });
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
    setMsg(`${cur ? `${cur} ` : `${xg.hello} `}${t}`.slice(0, MSG_MAX));
  };

  if (pausedUntil) {
    return (
      <Sheet visible={visible} onClose={close} testID="gi-tilbud">
        <PauseView until={pausedUntil} onClose={close} />
      </Sheet>
    );
  }

  const ctxLine = [
    ownerShort,
    wish ? lowerFirst(wish) : xg.ctxWhenNone,
    // a «Tilbyr hjelp» post has the helper's own price, never a «budsjett»
    onOffer ? (budget ? xg.ctxListed(kr(budget)) : xg.ctxNoListed) : budget ? xg.ctxBudget(`ca. ${kr(budget)}`) : xg.ctxNoBudget,
  ].join(' · ');
  const footer =
    step === 'form' ? (
      <View>
        <Button
          label={sending ? xg.sending : editing ? xg.save : xg.send(priceText)}
          variant="ink"
          onPress={send}
          loading={sending}
          loadingLabel={xg.sending}
          block
          testID="send-offer"
        />
        <Text style={[text.note, styles.footNote]}>{PAYMENT_NOTE_SHORT}</Text>
      </View>
    ) : undefined;

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={step === 'form' ? (editing ? xg.editTitle : xg.title(first)) : undefined}
      hideClose={step === 'done'}
      scroll
      heightRatio={step === 'done' ? undefined : 0.92}
      dismissible={!sending}
      footer={footer}
      testID="gi-tilbud"
    >
      {step === 'form' ? (
        <View>
          {/* `.xctx` – what the tilbud is for */}
          <View style={styles.ctx}>
            <View style={styles.ctxPh}>
              {photo ? <Image source={{ uri: photo }} style={styles.ctxImg} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Icon name={cat} size={24} color={colors.odNoPhotoIcon} />}
            </View>
            <View style={styles.flex}>
              <Text style={text.odCtxB} numberOfLines={2}>
                {listing.title}
              </Text>
              <Text style={[text.odCtxSmall, styles.mt3]}>{ctxLine}</Text>
            </View>
          </View>

          {/* Din pris */}
          <View style={styles.sec}>
            <Text style={text.odSec2}>{xg.yourPrice}</Text>
            <Text style={[text.odSec2Help, styles.help]}>{kind === 'APPROX' ? xg.helpCa : xg.helpFast}</Text>
            <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel={xg.priceType}>
              {(['APPROX', 'FIXED'] as const).map((k) => {
                const on = kind === k;
                return (
                  <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setKind(k)} style={[styles.segBtn, on && styles.segOn]}>
                    <Text style={[text.label, on ? styles.white : styles.muteText]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                      {k === 'APPROX' ? xg.ca : xg.fast}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.amt}>
              <IconButton
                icon="minus"
                accessibilityLabel={xg.less}
                onPress={() => setAmount(Math.max(MIN_AMOUNT, amount - STEP))}
                disabled={amount <= MIN_AMOUNT}
                style={[styles.amtBtn, amount <= MIN_AMOUNT && styles.disabled]}
              />
              <View style={[styles.amtBox, tried && !amtOk && styles.amtBad]}>
                <TextInput
                  value={amount ? String(amount) : ''}
                  onChangeText={(v) => {
                    const n = parseInt(v.replace(/\D/g, ''), 10);
                    setAmount(Number.isNaN(n) ? 0 : Math.min(MAX_AMOUNT, n));
                  }}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  accessibilityLabel={xg.amountA11y}
                  style={[text.odAmt, styles.amtInput]}
                  maxLength={5}
                />
                <Text style={text.odAmtKr}>kr</Text>
              </View>
              <IconButton icon="plus" accessibilityLabel={xg.more} onPress={() => setAmount(Math.min(MAX_AMOUNT, amount + STEP))} style={styles.amtBtn} />
            </View>
            {quick.length === 3 ? (
              <View style={styles.quick}>
                {quick.map((v, i) => {
                  const on = amount === v;
                  return (
                    <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setAmount(v)} style={[styles.quickBtn, on && styles.quickOn]}>
                      <Text style={[text.odQuick, on ? styles.white : styles.inkText]} numberOfLines={1}>
                        {kr(v)}
                      </Text>
                      <Text style={[text.odQuickSub, on ? styles.white70 : styles.muteText]} numberOfLines={1}>
                        {onOffer && i === 1 ? xg.listed : quickLabels[i]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {guidance ? (
              <View style={styles.guide}>
                <Icon name="chart" size={15} color={colors.mute} />
                <Text style={[text.hint, styles.flex]}>{nb.giTilbud.usualArea(formatAmount(String(guidance.low)), formatAmount(String(guidance.high)))}</Text>
              </View>
            ) : null}
            {tried && !amtOk ? <ErrorText shakeKey={tries}>{g.errAmount}</ErrorText> : null}
          </View>

          {/* Når passer det for deg? */}
          <View style={styles.sec}>
            <Text style={text.odSec2}>{xg.when}</Text>
            <Text style={[text.odSec2Help, styles.help]}>{wish ? xg.whenHelp(first, lowerFirst(wish)) : xg.whenHelpNone(first)}</Text>
            <View style={styles.days} accessibilityRole="radiogroup" accessibilityLabel={xg.dayLabel}>
              {days.map((d) => {
                const on = day === d.key;
                return (
                  <Pressable
                    key={d.key}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    hitSlop={CHIP_HIT_SLOP}
                    onPress={() => setDay(on ? null : d.key)}
                    style={[styles.day, on && styles.dayOn]}
                  >
                    <Text style={[text.label, on ? styles.white : styles.inkText]} numberOfLines={1}>
                      {d.label}
                    </Text>
                    <Text style={[text.odDaySub, on ? styles.white70 : styles.muteText]} numberOfLines={1}>
                      {d.sub}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {eveningForYouth ? (
              <Note icon="moon" style={styles.mt8}>
                {nb.giTilbud.youthEvening}
              </Note>
            ) : null}
          </View>

          {/* Melding */}
          <View style={styles.sec}>
            <Text style={text.odSec2}>{xg.message(first)}</Text>
            <Text style={[text.odSec2Help, styles.help]}>{xg.messageHelp}</Text>
            <Input
              value={msg}
              onChangeText={(v) => setMsg(v.slice(0, MSG_MAX))}
              multiline
              maxLength={MSG_MAX}
              placeholder={onOffer ? nb.giTilbud.offerMessagePh : xg.messagePh}
              error={tried && !msgOk}
              accessibilityLabel={xg.message(first)}
              style={styles.textarea}
            />
            <View style={styles.cnt}>
              {tried && !msgOk ? (
                <View style={styles.flex}>
                  <ErrorText shakeKey={tries}>{xg.min10}</ErrorText>
                </View>
              ) : null}
              <Text style={[text.cap, styles.cntN]}>{`${msg.length}/${MSG_MAX}`}</Text>
            </View>
            <View style={styles.tpl}>
              {templates.map((t) => (
                <Chip key={t} label={t} icon="plus" size="sm" onPress={() => addText(t)} />
              ))}
              {mineTexts.texts.map((t) => (
                <Chip
                  key={`mine-${t}`}
                  label={t.length > 32 ? `${t.slice(0, 30)} …` : t}
                  icon="file"
                  size="sm"
                  accessibilityHint={nb.giTilbud.myTextHint}
                  onPress={() => setMsg(t.slice(0, MSG_MAX))}
                  onLongPress={() => {
                    mineTexts.remove(t);
                    toast.info(nb.giTilbud.myTextRemoved, { icon: 'trash' });
                  }}
                />
              ))}
            </View>
            {msgOk && !mineTexts.texts.includes(msg.trim()) ? (
              <TextLink
                label={nb.giTilbud.saveText}
                icon="plus"
                onPress={() => {
                  mineTexts.add(msg);
                  toast.success(nb.giTilbud.textSaved, { icon: 'check' });
                }}
              />
            ) : null}
          </View>

          {/* Forbehold (and the old «varighet», kept one tap away) */}
          <View style={styles.sec}>
            {resOpen ? (
              <>
                <View style={styles.resHead}>
                  <Text style={text.odSec2}>{xg.res}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setResOpen(false);
                      setCaveats('');
                    }}
                    hitSlop={12}
                  >
                    <Text style={[text.label, styles.muteText]}>{xg.remove}</Text>
                  </Pressable>
                </View>
                <Input value={caveats} onChangeText={(v) => setCaveats(v.slice(0, CAVEAT_MAX))} placeholder={xg.resPh} accessibilityLabel={xg.res} style={styles.mt8} />
              </>
            ) : (
              <AddRow label={xg.addRes} onPress={() => setResOpen(true)} />
            )}
            {durOpen ? (
              <View style={styles.mt12}>
                <Text style={text.label}>{g.duration}</Text>
                <View style={[styles.tpl, styles.mt8]}>
                  {DURATIONS.map((dd) => (
                    <Chip key={dd} label={dd} size="sm" selected={duration === dd} onPress={() => setDuration(duration === dd ? null : dd)} />
                  ))}
                </View>
              </View>
            ) : (
              <AddRow label={g.addDuration} onPress={() => setDurOpen(true)} />
            )}
            <TextLink
              label={g.preview(first)}
              icon="eye"
              onPress={() => {
                if (validate()) setStep('preview');
              }}
              style={styles.mt4}
            />
          </View>
        </View>
      ) : step === 'preview' ? (
        <SlideIn direction="forward">
          <View style={styles.head}>
            <IconButton icon="back" variant="fill" iconSize={18} accessibilityLabel={nb.giTilbud.backToForm} onPress={() => !sending && setStep('form')} />
            <Text style={[text.sheetTitle, styles.flex]}>{nb.giTilbud.seenAs(first)}</Text>
          </View>
          <View style={[styles.pvcard, shadow.card]}>
            <View style={styles.row12}>
              <Avatar initials={me.initials} uri={me.avatarUrl} me size={48} />
              <View style={styles.flex}>
                <Text style={text.title} numberOfLines={1}>
                  {me.displayName}
                </Text>
                {myProfile.data?.rating?.count ? (
                  <Text style={text.tSmall}>{`★ ${myProfile.data.rating.average.toFixed(1).replace('.', ',')} (${myProfile.data.rating.count})`}</Text>
                ) : null}
              </View>
              <Pill label={nb.giTilbud.isNew} tone="green" />
            </View>
            <View style={[styles.row12, styles.mt10]}>
              <VerifiedBadge label={nb.giTilbud.vipps} />
            </View>
            <View style={styles.divider} />
            <Text style={text.cap}>{g.price}</Text>
            <Text style={text.stat}>{priceText}</Text>
            {budget != null && amount !== budget ? (
              <Text style={[text.hint, styles.mt4]}>
                {amount < budget
                  ? (onOffer ? nb.giTilbud.offerUnder : nb.giTilbud.underBudget)(kr(budget - amount))
                  : (onOffer ? nb.giTilbud.offerOver : nb.giTilbud.overBudget)(kr(amount - budget))}
              </Text>
            ) : null}
            {when || duration ? (
              <View style={[styles.row12, styles.mt12]}>
                <Icon name="cal" size={18} color={colors.ink} />
                <Text style={[text.bodySemi, styles.flex]}>{[when, when ? midLine(duration) : duration].filter(Boolean).join(' · ')}</Text>
              </View>
            ) : null}
            <View style={styles.quote}>
              <Text style={text.body}>{msg.trim()}</Text>
            </View>
            {caveats.trim() ? <Text style={[text.tSmall, styles.mt10]}>{`${nb.giTilbud.caveatsShort} ${caveats.trim()}`}</Text> : null}
          </View>
          <PaymentNote style={styles.mt12} />
          <Button label={editing ? xg.save : xg.send(priceText)} variant="ink" onPress={send} loading={sending} loadingLabel={xg.sending} block style={styles.mt16} />
        </SlideIn>
      ) : (
        <View style={styles.done}>
          <ScaleIn>
            <DrawnCheck size={72} bg={colors.lime} tickColor={colors.ink} tickSize={34} />
          </ScaleIn>
          <FadeUp delay={120}>
            <Text style={[text.sectionTitle, styles.center]} {...HEADING_2}>{editing ? xg.doneEdited : xg.doneTitle}</Text>
          </FadeUp>
          <FadeUp delay={180}>
            <Text style={[text.meta, styles.center]}>{xg.doneBody(first)}</Text>
          </FadeUp>
          <FadeUp delay={240} style={styles.doneActions}>
            <Button label={xg.seeChat} variant="outline" onPress={() => onOpenChat(convId)} style={styles.flex} />
            <Button label={xg.done} variant="ink" onPress={close} style={styles.flex} />
          </FadeUp>
        </View>
      )}
    </Sheet>
  );
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** `.od-addres` – «+ Legg til forbehold (valgfritt)». */
function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.addRow} hitSlop={6}>
      <Icon name="plus" size={16} color={colors.ink} />
      <Text style={text.odCtxB}>
        {`${label} `}
        <Text style={styles.optional}>{xg.optional}</Text>
      </Text>
    </Pressable>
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
        <Text style={[text.sectionTitle, styles.center]} {...HEADING_2}>{g.pauseTitle}</Text>
        <Text style={[text.body, styles.muteCenter]}>{g.pauseBody(new Date(until).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' }))}</Text>
        {why ? <Text style={[text.tSmall, styles.muteCenter]}>{g.whyBody}</Text> : <TextLink label={g.why} icon="info" onPress={() => setWhy(true)} />}
        <Button label={g.close} variant="fill" block onPress={onClose} style={styles.mt8} />
      </View>
    </FadeUp>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center', alignSelf: 'center' },
  muteCenter: { textAlign: 'center', color: colors.mute },
  white: { color: colors.white },
  white70: { color: colors.onInk70 },
  inkText: { color: colors.ink },
  muteText: { color: colors.mute },
  disabled: { opacity: 0.35 },
  mt3: { marginTop: 3 },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  row12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // `.xctx`
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, padding: 12, borderRadius: radius.m, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  ctxPh: { width: 52, height: 52, borderRadius: radius.s, backgroundColor: colors.sand, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ctxImg: { width: 52, height: 52 },
  // `.xsec2`
  sec: { paddingTop: 20 },
  help: { marginTop: 4, marginBottom: 12 },
  // `.od-seg`
  seg: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.s, backgroundColor: colors.line2 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segOn: { backgroundColor: colors.ink },
  // `.od-amt`
  amt: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  amtBtn: { width: 48, height: 48, borderRadius: 24 },
  amtBox: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 4,
    minHeight: 64,
    paddingTop: 12,
    borderRadius: radius.odAmt,
    borderWidth: 1,
    borderColor: colors.ringInput,
  },
  amtBad: { borderColor: colors.danger, borderWidth: 1.5 },
  amtInput: { width: 110, textAlign: 'right', padding: 0 },
  // `.od-quick`
  quick: { flexDirection: 'row', gap: 8, marginTop: 10 },
  quickBtn: { flex: 1, minWidth: 0, alignItems: 'center', gap: 3, paddingVertical: 10, paddingHorizontal: 4, borderRadius: radius.s, borderWidth: 1, borderColor: colors.ringChip, backgroundColor: colors.white },
  quickOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  guide: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  // `.od-days`
  days: { flexDirection: 'row', gap: 8 },
  day: { flex: 1, minWidth: 0, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, borderRadius: radius.day, borderWidth: 1, borderColor: colors.ringChip, backgroundColor: colors.white },
  dayOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  textarea: { minHeight: sizes.multilineMin, textAlignVertical: 'top' },
  cnt: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  cntN: { marginLeft: 'auto' },
  tpl: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  resHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, alignSelf: 'flex-start' },
  optional: { fontFamily: text.body.fontFamily, color: colors.mute },
  footNote: { marginTop: 8, textAlign: 'center', fontSize: 12.5 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  pvcard: { borderRadius: radius.card, backgroundColor: colors.card, padding: 18 },
  divider: { height: 1, backgroundColor: colors.line2, marginVertical: 14 },
  quote: { marginTop: 12, backgroundColor: colors.fill, borderRadius: radius.m, paddingVertical: 12, paddingHorizontal: 14 },
  // `.od-ok`
  done: { alignItems: 'center', gap: 10, paddingTop: 16, paddingHorizontal: 10, paddingBottom: 6 },
  ei: { width: 72, height: 72, borderRadius: radius.pill, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  doneActions: { alignSelf: 'stretch', flexDirection: 'row', gap: 8, marginTop: 12 },
  bleed: { marginHorizontal: -screenPadding },
});
