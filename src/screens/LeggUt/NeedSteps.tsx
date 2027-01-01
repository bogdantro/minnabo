/**
 * The six steps of «Trenger hjelp» in the final 2027 design (design/final-2027/source/Ny-LeggUt.html, mode 'need'):
 * Kategori, Beskriv, Når, Hvor, Pris, Se over – plus «Flere detaljer» (the category questions and helpers of the
 * older wizard, kept reachable). State, saving and publishing live in LeggUtWizard.
 */
import { forwardRef, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import nb from '@/i18n/nb';
import { categoryLabel } from '@/domain/categories';
import { colors, text, type CategoryId } from '@/theme/theme';
import { Button, Icon } from '@/components/ui';
import { MAX_HELPERS, type IntakeField } from './wizardConfig';
import { detailQuestion, moreFields, type Answer, type DayItem, type PriceMode, type WizardField, type WizardState } from './wizardModel';
import { PRAC_KEYS, areaName, dayCells, pracLabel, whenChoice, type WhenChoice } from './needText';
import {
  AmountBox,
  CatGrid,
  CatRows,
  CatSearch,
  ChipWrap,
  DayStrip,
  DrawnMap,
  InfoNote,
  MoreButton,
  PhotoRow,
  PrevCard,
  ReadyBox,
  SegBar,
  Stepper,
  SumRows,
  ToggleRow,
  WhenOption,
  WzChip,
  WzError,
  WzInput,
  WzLabel,
  WzSec,
  WzTip,
  type CatItem,
  type PriceHint,
  type SumRow,
} from './wzKit';

const t = nb.xLeggUt.wz;
/** Shown on the grid before «Alle 23 kategorier» (the design's TOP). */
export const TOP_CATS = 8;
export const TITLE_MAX = 60;
export const DESC_MAX = 500;
const MAX_HOURS = 12;

/** What every step gets from the wizard. */
export type NeedCtx = {
  s: WizardState;
  edit: (patch: Partial<WizardState>) => void;
  /** the message to show under a field, once «Neste» has been tried on its step */
  err: (f: WizardField) => string | null;
  /** remembers where a field sits, so a failed «Neste» can scroll to it */
  onY: (key: string) => (y: number) => void;
  days: DayItem[];
};

/** «Litt av hvert» is the design's name for Annet. */
export const catName = (c: CategoryId) => (c === 'annet' ? t.misc : categoryLabel(c));
const fold = (v: string) => v.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').trim();

/** Search over the category names and their title suggestions («sofa» finds Flytting og bæring). */
export function searchCats(cats: CategoryId[], q: string): CategoryId[] {
  const n = fold(q);
  if (!n) return [];
  return cats.filter((c) => fold(catName(c)).includes(n) || (nb.xLeggUt.titles[c] ?? []).some((x) => fold(x).includes(n)));
}

// ------------------------------------------------------------
// 1 · Kategori
// ------------------------------------------------------------

export function StepCat({ value, error, onY, cats, q, onQ, allOpen, onAll, onPick, sugTitle, sugSmall, sugs, sugOn, onSug, sugError }: {
  value: CategoryId | null;
  /** «Velg en kategori.» once «Neste» was tried */
  error: string | null;
  onY: (key: string) => (y: number) => void;
  cats: CategoryId[];
  q: string;
  onQ: (v: string) => void;
  allOpen: boolean;
  onAll: () => void;
  onPick: (c: CategoryId) => void;
  sugTitle: string;
  sugSmall: string;
  sugs: readonly string[];
  sugOn: (x: string) => boolean;
  onSug: (x: string) => void;
  /** «Velg minst én tjeneste du tilbyr.» (offer) */
  sugError?: string | null;
}) {
  const item = (c: CategoryId): CatItem => ({ id: c, label: catName(c) });
  const hits = searchCats(cats, q);
  return (
    <>
      <WzSec>
        <CatSearch value={q} onChange={onQ} />
      </WzSec>
      {q.trim() ? (
        hits.length ? (
          <CatRows items={hits.map(item)} value={value} onPick={onPick} />
        ) : (
          <View style={styles.empty}>
            <Text style={[text.wzTgB, styles.center]}>{t.notFound(q.trim())}</Text>
            <Text style={[text.wzSub, styles.center]}>{t.notFoundSub}</Text>
            <Button label={t.misc} variant="soft" size="sm" block={false} align="center" onPress={() => onPick('annet')} />
          </View>
        )
      ) : (
        <WzSec onY={onY('cat')}>
          <WzLabel label={t.popular} />
          <CatGrid items={cats.slice(0, TOP_CATS).map(item)} value={value} onPick={onPick} />
          {allOpen ? <CatRows items={cats.slice(TOP_CATS).map(item)} value={value} onPick={onPick} /> : null}
          {cats.length > TOP_CATS ? <MoreButton label={allOpen ? t.fewer : t.all(cats.length)} open={allOpen} onPress={onAll} /> : null}
        </WzSec>
      )}
      {value && sugs.length ? (
        <WzSec onY={onY('sug')}>
          <WzLabel label={sugTitle} small={sugSmall} />
          <ChipWrap label={sugTitle}>
            {sugs.map((x) => (
              <WzChip key={x} label={x} on={sugOn(x)} onPress={() => onSug(x)} />
            ))}
          </ChipWrap>
          {sugError ? <WzError message={sugError} /> : null}
        </WzSec>
      ) : null}
      {error ? <WzError message={error} /> : null}
    </>
  );
}

// ------------------------------------------------------------
// 2 · Beskriv
// ------------------------------------------------------------

/** Tittel and Beskrivelse with their counters and errors – the same in both wizards. */
export function TextFields({ ctx, titleRef, descRef, titlePh, descPh, title, desc, onTitle, onDesc }: {
  ctx: { err: (f: 'title' | 'desc') => string | null; onY: (key: string) => (y: number) => void };
  titleRef: RefObject<TextInput | null>;
  descRef: RefObject<TextInput | null>;
  titlePh: string;
  descPh: string;
  title: string;
  desc: string;
  onTitle: (v: string) => void;
  onDesc: (v: string) => void;
}) {
  const eT = ctx.err('title');
  const eD = ctx.err('desc');
  return (
    <>
      <WzSec onY={ctx.onY('title')}>
        <WzLabel label={t.title} small={t.count(title.length, TITLE_MAX)} />
        <WzInput ref={titleRef} value={title} onChangeText={onTitle} maxLength={TITLE_MAX} placeholder={titlePh} accessibilityLabel={t.title} bad={!!eT} returnKeyType="next" />
        {eT ? <WzError message={eT} /> : null}
      </WzSec>
      <WzSec onY={ctx.onY('desc')}>
        <WzLabel label={t.desc} small={t.count(desc.length, DESC_MAX)} />
        <WzInput ref={descRef} value={desc} onChangeText={onDesc} maxLength={DESC_MAX} placeholder={descPh} accessibilityLabel={t.desc} bad={!!eD} rows={4} />
        {eD ? <WzError message={eD} /> : null}
      </WzSec>
    </>
  );
}

/** «Bilder 2 av 6 · valgfritt», the photo row and the privacy tip. */
export function PhotoSection({ photos, uploading, onAdd, onOpen }: { photos: string[]; uploading: boolean; onAdd: () => void; onOpen: (i: number) => void }) {
  return (
    <WzSec>
      <WzLabel label={t.photos} small={t.photoCnt(photos.length)} />
      <PhotoRow photos={photos} uploading={uploading} onAdd={onAdd} onOpen={onOpen} />
      <WzTip icon="shield">{t.photoTip}</WzTip>
    </WzSec>
  );
}

export function StepDescribe({ ctx, titleRef, descRef, uploading, onAddPhoto, onOpenPhoto, aiCard }: {
  ctx: NeedCtx;
  titleRef: RefObject<TextInput | null>;
  descRef: RefObject<TextInput | null>;
  uploading: boolean;
  onAddPhoto: () => void;
  onOpenPhoto: (i: number) => void;
  aiCard: ReactNode;
}) {
  const { s, edit } = ctx;
  // «Flere detaljer» opens right here under the row, not in a sheet (TestFlight, 2027-01-01)
  const [moreOpen, setMoreOpen] = useState(false);
  const [qLabel, qOpts] = s.cat ? detailQuestion(s.cat) : [t.details, [] as readonly string[]];
  const qa = typeof s.answers.qa === 'string' ? s.answers.qa : '';
  const ex = (s.cat && nb.xLeggUt.titles[s.cat]?.[0]) || nb.xLeggUt.titles.snomaking[0];
  return (
    <>
      {aiCard}
      <TextFields
        ctx={ctx}
        titleRef={titleRef}
        descRef={descRef}
        titlePh={t.titlePh(ex)}
        descPh={t.descPhNeed}
        title={s.title}
        desc={s.desc}
        onTitle={(v) => edit({ title: v })}
        onDesc={(v) => edit({ desc: v })}
      />
      {qOpts.length ? (
        <WzSec>
          <WzLabel label={qLabel} small={t.optional} />
          <ChipWrap label={qLabel}>
            {qOpts.map((o) => (
              <WzChip key={o} label={o} on={qa === o} onPress={() => edit({ answers: { ...s.answers, qa: qa === o ? '' : o } })} />
            ))}
          </ChipWrap>
        </WzSec>
      ) : null}
      {s.cat ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: moreOpen }}
            onPress={() => setMoreOpen((v) => !v)}
            style={({ pressed }) => [styles.more, moreOpen && styles.moreOpen, pressed && styles.pressed]}
            testID="wz-more"
          >
            <View style={styles.flex}>
              <Text style={text.wzOptB}>{t.moreDetails}</Text>
              <Text style={text.wzOptS}>{t.moreDetailsSub}</Text>
            </View>
            <Icon name={moreOpen ? 'up' : 'down'} size={18} color={colors.mute} />
          </Pressable>
          {moreOpen ? <MoreDetails s={s} edit={edit} /> : null}
        </>
      ) : null}
      <PhotoSection photos={s.photos} uploading={uploading} onAdd={onAddPhoto} onOpen={onOpenPhoto} />
    </>
  );
}

/**
 * «Flere detaljer» under its row: the category's own questions – without the one the chips above ask already
 * (moreFields) – and the number of helpers.
 */
function MoreDetails({ s, edit }: { s: WizardState; edit: (p: Partial<WizardState>) => void }) {
  const fields = moreFields(s.cat);
  const setA = (key: string, v: Answer | undefined) => {
    const next = { ...s.answers };
    if (v === undefined) delete next[key];
    else next[key] = v;
    edit({ answers: next });
  };
  return (
    <View style={styles.md} testID="wz-more-fields">
      {fields.map((f) => (
        <View key={f.key} style={styles.mdField}>
          <WzLabel label={f.label} small={t.optional} />
          <DetailField f={f} a={s.answers[f.key]} onChange={(v) => setA(f.key, v)} />
        </View>
      ))}
      <View style={styles.mdField}>
        <WzLabel label={t.helpers} />
        <Stepper
          value={t.helpersTxt(s.helpers)}
          onMinus={() => edit({ helpers: Math.max(1, s.helpers - 1) })}
          onPlus={() => edit({ helpers: Math.min(MAX_HELPERS, s.helpers + 1) })}
          minDisabled={s.helpers <= 1}
          maxDisabled={s.helpers >= MAX_HELPERS}
          minusLabel={t.fewerHelpers}
          plusLabel={t.moreHelpers}
        />
      </View>
    </View>
  );
}

const DetailText = forwardRef<TextInput, { value: string; placeholder: string; max?: number; label: string; onChange: (v: string) => void }>(function DetailText(
  { value, placeholder, max, label, onChange },
  ref,
) {
  return <WzInput ref={ref} value={value} onChangeText={onChange} placeholder={placeholder} maxLength={max ?? 80} accessibilityLabel={label} />;
});

function DetailField({ f, a, onChange }: { f: IntakeField; a: Answer | undefined; onChange: (v: Answer | undefined) => void }) {
  if (f.kind === 'number') {
    const n = typeof a === 'number' ? a : f.def;
    return (
      <Stepper
        value={`${n} ${f.unit}`}
        onMinus={() => onChange(Math.max(f.min, n - f.step))}
        onPlus={() => onChange(Math.min(f.max, n + f.step))}
        minDisabled={n <= f.min}
        maxDisabled={n >= f.max}
        minusLabel={t.less(f.label)}
        plusLabel={t.plus(f.label)}
      />
    );
  }
  if (f.kind === 'text') return <DetailText value={typeof a === 'string' ? a : ''} placeholder={f.placeholder} max={f.max} label={f.label} onChange={(v) => onChange(v || undefined)} />;
  const opts = f.kind === 'yesno' ? [t.yes, t.no] : f.options;
  const multi = f.kind === 'choice' && !!f.multi;
  const chosen = Array.isArray(a) ? a : typeof a === 'string' ? [a] : [];
  return (
    <ChipWrap label={f.label}>
      {opts.map((o) => {
        const on = chosen.includes(o);
        const pick = () => {
          if (multi) {
            const next = on ? chosen.filter((x) => x !== o) : [...chosen, o];
            onChange(next.length ? next : undefined);
          } else onChange(on ? undefined : o);
        };
        return <WzChip key={o} label={o} on={on} onPress={pick} role={multi ? 'button' : 'radio'} />;
      })}
    </ChipWrap>
  );
}

// ------------------------------------------------------------
// 3 · Når
// ------------------------------------------------------------

const WHEN_ICONS = { urgent: 'zap', by: 'cal', fixed: 'clock', flex: 'repeat' } as const;

export function StepWhen({ ctx, urgentTaken, onWhen }: { ctx: NeedCtx; urgentTaken?: string; onWhen: (c: WhenChoice) => void }) {
  const { s, edit, days } = ctx;
  const c = whenChoice(s);
  const needDay = c === 'by' || c === 'fixed';
  const eWhen = ctx.err('when');
  const eDay = ctx.err('day');
  const day = s.days.length ? [...s.days].sort()[s.days.length - 1] : null;
  return (
    <>
      <WzSec onY={ctx.onY('when')}>
        <View accessibilityRole="radiogroup" accessibilityLabel={t.whenGroup} style={styles.opts}>
          {(Object.keys(t.whens) as WhenChoice[]).map((k) => {
            const locked = k === 'urgent' && !!urgentTaken && !s.urgent;
            return (
              <WhenOption
                key={k}
                icon={WHEN_ICONS[k]}
                title={t.whens[k][0]}
                sub={locked ? t.urgentTaken(urgentTaken ?? '') : t.whens[k][1]}
                on={c === k}
                disabled={locked}
                onPress={() => onWhen(k)}
              />
            );
          })}
        </View>
        {eWhen ? <WzError message={eWhen} /> : null}
      </WzSec>
      {needDay ? (
        <WzSec onY={ctx.onY('day')}>
          <WzLabel label={c === 'by' ? t.dayBy : t.dayFixed} />
          <DayStrip days={dayCells(days)} value={day} onPick={(iso) => edit({ days: [iso] })} label={c === 'by' ? t.dayBy : t.dayFixed} />
          {eDay ? <WzError message={eDay} /> : null}
        </WzSec>
      ) : null}
      <WzSec>
        <WzLabel label={t.tod} small={t.todSmall} />
        <ChipWrap label={t.tod}>
          {t.tods.map((x) => {
            const on = s.tod.includes(x);
            return <WzChip key={x} label={x} on={on} onPress={() => edit({ tod: on ? s.tod.filter((y) => y !== x) : [...s.tod, x] })} />;
          })}
        </ChipWrap>
      </WzSec>
      <WzSec>
        <WzLabel label={t.dur} />
        <Stepper
          value={t.durT(s.hours)}
          onMinus={() => edit({ hours: Math.max(1, s.hours - 1) })}
          onPlus={() => edit({ hours: Math.min(MAX_HOURS, s.hours + 1) })}
          minDisabled={s.hours <= 1}
          maxDisabled={s.hours >= MAX_HOURS}
          minusLabel={t.shorter}
          plusLabel={t.longer}
        />
      </WzSec>
      <WzSec>
        <ToggleRow title={t.repeat} sub={t.repeatSub} value={!!s.repeat} onChange={(v) => edit({ repeat: v ? 'WEEKLY' : undefined })} a11y={t.repeat} />
        {s.repeat ? (
          <ChipWrap label={t.repeat} style={styles.freqs}>
            {t.freqs.map(([k, l]) => (
              <WzChip key={k} label={l} on={s.repeat === k} onPress={() => edit({ repeat: k })} role="radio" />
            ))}
          </ChipWrap>
        ) : null}
      </WzSec>
    </>
  );
}

// ------------------------------------------------------------
// 4 · Hvor
// ------------------------------------------------------------

export function StepWhere({ ctx, onOpenArea }: { ctx: NeedCtx; onOpenArea: () => void }) {
  const { s, edit } = ctx;
  const has = !!s.area.trim();
  const name = has ? (s.area === s.kommune ? t.whole(s.kommune) : areaName(s)) : '';
  const eA = ctx.err('area');
  return (
    <>
      <WzSec onY={ctx.onY('area')}>
        <DrawnMap name={name || t.pickArea} a11y={t.mapA11y(name || t.mapNone)} />
        <View style={styles.areaRow}>
          <View style={styles.flex}>
            <Text style={text.wzTgB}>{has ? t.areaT(name) : t.noArea}</Text>
            <Text style={[text.wzSub, styles.mt2]}>{t.approx}</Text>
          </View>
          <Button label={t.change} variant="soft" size="sm" block={false} onPress={onOpenArea} accessibilityLabel={t.pickArea} />
        </View>
        {eA ? <WzError message={eA} /> : null}
      </WzSec>
      <WzSec>
        <WzLabel label={t.prac} small={t.optional} />
        <ChipWrap label={t.prac}>
          {PRAC_KEYS.map((k) => (
            <WzChip key={k} label={pracLabel(k)} on={!!s.eq[k]} check onPress={() => edit({ eq: { ...s.eq, [k]: !s.eq[k] } })} />
          ))}
        </ChipWrap>
      </WzSec>
      <WzSec>
        <WzLabel label={t.note} small={t.optional} />
        <WzInput value={s.practical} onChangeText={(v) => edit({ practical: v })} placeholder={t.notePh} accessibilityLabel={t.note} rows={2} maxLength={300} />
      </WzSec>
    </>
  );
}

// ------------------------------------------------------------
// 5 · Pris
// ------------------------------------------------------------

export function StepPrice({ ctx, amountRef, onMode, max, step, hint }: {
  ctx: NeedCtx;
  amountRef: RefObject<TextInput | null>;
  onMode: (m: PriceMode) => void;
  max: number;
  step: number;
  hint: PriceHint;
}) {
  const { s, edit } = ctx;
  const mode = s.priceUnset ? null : s.priceMode;
  const amtOn = mode === 'budget' || mode === 'hourly';
  const eP = ctx.err('ptype');
  const eA = ctx.err('amount');
  return (
    <>
      <WzSec onY={ctx.onY('ptype')}>
        <SegBar options={t.ptNeed} value={mode} onChange={onMode} label={t.priceGroup} radio />
        {eP ? <WzError message={eP} /> : null}
      </WzSec>
      {amtOn ? (
        <WzSec onY={ctx.onY('amount')}>
          <WzLabel label={mode === 'hourly' ? t.amtHourly : t.amtBudget} />
          <AmountBox
            ref={amountRef}
            label={mode === 'hourly' ? t.amtHourly : t.amtBudget}
            unit={mode === 'hourly' ? t.krH : t.kr}
            value={s.amount}
            onChange={(v) => edit({ amount: v })}
            bad={!!eA}
            max={max}
            step={step}
            hint={hint}
            error={eA ?? undefined}
          />
        </WzSec>
      ) : (
        <WzSec>
          <InfoNote>{mode === 'offer' ? t.offersNote : t.pickTypeNeed}</InfoNote>
        </WzSec>
      )}
      <WzSec>
        <ToggleRow title={t.mat} sub={t.matSub} value={!!s.eq.kjoper} onChange={(v) => edit({ eq: { ...s.eq, kjoper: v } })} a11y={t.mat} />
      </WzSec>
      <WzTip icon="info" style={styles.payTip}>
        {t.payNote}
      </WzTip>
    </>
  );
}

// ------------------------------------------------------------
// 6 · Se over
// ------------------------------------------------------------

export function StepReview({ ready, card, onPreview, rows, extras }: {
  ready: { ok: boolean; title: string; sub: string };
  card: { photo?: string; icon: CategoryId; title: string; meta: string; price: string };
  onPreview: () => void;
  rows: SumRow[];
  /** «Send til faste hjelpere først» and «Del hjelperen med naboene» where they apply */
  extras?: ReactNode;
}) {
  return (
    <>
      <WzSec>
        <ReadyBox ok={ready.ok} title={ready.title} sub={ready.sub} />
      </WzSec>
      <WzSec>
        <WzLabel label={t.seen} />
        <PrevCard photo={card.photo} icon={card.icon} title={card.title} meta={card.meta} price={card.price} />
        <Button label={t.fullPreview} variant="outline" size="sm" onPress={onPreview} style={styles.mt10} />
      </WzSec>
      <WzSec>
        <SumRows rows={rows} />
      </WzSec>
      {extras ? <WzSec>{extras}</WzSec> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  center: { textAlign: 'center' },
  mt2: { marginTop: 2 },
  mt10: { marginTop: 10 },
  // `.xempty` padding 24 10
  empty: { alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 10 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, marginTop: 20, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line2 },
  moreOpen: { borderBottomWidth: 0 },
  md: { paddingTop: 16, borderBottomWidth: 1, borderColor: colors.line2 },
  mdField: { marginBottom: 22 },
  opts: { gap: 10 },
  freqs: { marginTop: 10 },
  areaRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12 },
  payTip: { marginTop: 20 },
});
