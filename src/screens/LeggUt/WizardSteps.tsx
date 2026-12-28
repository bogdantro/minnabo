/**
 * LeggUt 2027, steps 1–3 (Kategori, Beskriv, Når) and the sheets they open.
 * design/2027/screens/LeggUt.dc.html; the state and the saving live in LeggUtWizard.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import nb from '@/i18n/nb';
import { categoryLabel } from '@/domain/categories';
import { URGENCIES, type Urgency } from '@/domain/urgent';
import { colors, radius, shadow, sizes, text, type CategoryId } from '@/theme/theme';
import { Button, Chip, FadeUp, Icon, Input, Shake, Sheet, Toggle } from '@/components/ui';
import { FORMS, MAX_HELPERS, TIMES_OF_DAY } from './wizardConfig';
import { applyUrgency, hoursLabel, type SavedDraft, type WhenMode, type WizardState } from './wizardModel';
import { descAdds, detailCount, dayLabel, quickDays, toggleSentence, whenParts } from './wizard27';
import { PhotoStrip, PhotosSheet } from './PhotoParts';
import { ErrLine, GroupRow, HChips, Lab, QRow, StepperCtl, YesNo, type StepCtx } from './wizardParts';

const t = nb.lu27.wiz;
/** Tiles under the hero on step 1, then «Alle N kategorier». */
const POPULAR = 7;
const TITLE_MAX = 60;
const DESC_MAX = 600;

// ------------------------------------------------------------
// 1 · Kategori
// ------------------------------------------------------------

export function StepCategory({
  ctx,
  cats,
  onPick,
  drafts = [],
  onDraft,
  tone = 'need',
  title = t.s1.title,
  group = t.s1.catGroup,
}: {
  /** the oppdrag wizard's ctx, or the same few parts from «Tilbyr hjelp» */
  ctx: Pick<StepCtx, 'errN' | 'sheet' | 'setSheet' | 'target'> & { s: { cat: CategoryId | null }; err: { field: string; message: string } | null };
  /** active categories, the most asked-for first (it becomes the hero) */
  cats: CategoryId[];
  onPick: (c: CategoryId) => void;
  drafts?: SavedDraft[];
  onDraft?: (id: string) => void;
  /** 'offer' = «Tilbyr hjelp»: a chosen tile is blue with a white tick instead of ink with lime */
  tone?: 'need' | 'offer';
  title?: string;
  group?: string;
}) {
  const { s } = ctx;
  const [hero, ...rest] = cats;
  let popular = rest.slice(0, POPULAR);
  // a category picked in «Alle kategorier» takes the last tile, so the choice is visible
  if (s.cat && s.cat !== hero && !popular.includes(s.cat)) popular = [...popular.slice(0, POPULAR - 1), s.cat];
  return (
    <View>
      <Text style={[text.h1, styles.h1]} accessibilityRole="header">
        {title}
      </Text>
      {!s.cat && drafts.length && onDraft ? (
        <View style={styles.drafts}>
          {drafts.slice(0, 2).map((d) => (
            <DraftPill key={d.id} title={d.state.title.trim() || (d.state.cat ? categoryLabel(d.state.cat) : t.s1.untitled)} onPress={() => onDraft(d.id)} />
          ))}
        </View>
      ) : null}
      <View ref={ctx.target('cat')} collapsable={false} />
      <Shake shakeKey={ctx.err?.field === 'cat' ? ctx.errN : 0} style={styles.gridWrap}>
        <View accessibilityRole="radiogroup" accessibilityLabel={group} style={styles.grid}>
          {hero ? (
            <FadeUp style={styles.full}>
              <CatTile cat={hero} on={s.cat === hero} hero offer={tone === 'offer'} onPress={() => onPick(hero)} />
            </FadeUp>
          ) : null}
          {popular.map((c, i) => (
            <FadeUp key={c} delay={50 + i * 40} style={styles.half}>
              <CatTile cat={c} on={s.cat === c} offer={tone === 'offer'} onPress={() => onPick(c)} />
            </FadeUp>
          ))}
          <FadeUp delay={50 + popular.length * 40} style={styles.half}>
            <Pressable
              accessibilityRole="button"
              onPress={() => ctx.setSheet('cats')}
              style={({ pressed }) => [styles.tile, styles.allTile, pressed && styles.pressedTile]}
            >
              <View style={[styles.th, styles.thAll]}>
                <Icon name="grid" size={22} color={colors.ink} />
              </View>
              <Text style={text.luTile}>{t.s1.all(cats.length)}</Text>
            </Pressable>
          </FadeUp>
        </View>
      </Shake>
      <ErrLine ctx={ctx} field="cat" style={styles.mt12} />

      <Sheet visible={ctx.sheet === 'cats'} onClose={() => ctx.setSheet(null)} title={t.s1.allTitle} scroll>
        <View style={styles.cgrid} accessibilityRole="radiogroup" accessibilityLabel={t.s1.allTitle}>
          {cats.map((c) => {
            const on = s.cat === c;
            return (
              <Pressable
                key={c}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => onPick(c)}
                style={({ pressed }) => [styles.ct, on && (tone === 'offer' ? styles.ctOffer : styles.ctOn), pressed && styles.pressedTile]}
              >
                <Icon name={c} size={20} color={on ? (tone === 'offer' ? colors.white : colors.lime) : colors.ink} />
                <Text style={[text.luCt, on && styles.onInk]} maxFontSizeMultiplier={1.2}>
                  {categoryLabel(c)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}

/** `.lu-tile` / `.lu-hero` – one category, ink when chosen with a lime tick. */
function CatTile({ cat, on, hero, offer, onPress }: { cat: CategoryId; on: boolean; hero?: boolean; offer?: boolean; onPress: () => void }) {
  const label = categoryLabel(cat);
  // «Tilbyr hjelp» (.lt-*): blue when chosen, a blue-tint hero icon and a white tick
  const iconColor = hero ? (offer ? colors.blueD : colors.ink) : on ? (offer ? colors.white : colors.lime) : colors.ink;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        shadow.sh1,
        hero && styles.hero,
        on && !hero && (offer ? styles.tileOffer : styles.tileOn),
        hero && on && (offer ? styles.heroOnOffer : styles.heroOn),
        pressed && styles.pressedTile,
      ]}
    >
      <View style={[styles.th, hero ? (offer ? styles.thHeroOffer : styles.thHero) : on ? (offer ? styles.thOnOffer : styles.thOn) : styles.thOff]}>
        <Icon name={cat} size={hero ? 26 : 22} color={iconColor} />
      </View>
      {hero ? (
        <View style={styles.heroBody}>
          <Text style={text.luHeroTitle}>{label}</Text>
          <Text style={text.luHeroSub}>{t.s1.hot}</Text>
        </View>
      ) : (
        // grows only a little with large text, so long names are not split mid-word (2026-11-18)
        <Text style={[text.luTile, on && styles.onInk]} maxFontSizeMultiplier={1}>
          {label}
        </Text>
      )}
      {on ? (
        <View style={[styles.ck, offer && styles.ckOffer]}>
          <Icon name="check" size={14} color={offer ? colors.blueD : colors.ink} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** `.lu-draft` – «Utkast: Male stua», straight back into a half-written oppdrag. */
function DraftPill({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.s1.draft} ${title}`} onPress={onPress} style={({ pressed }) => [styles.draft, shadow.sh1, pressed && styles.pressedTile]}>
      <View style={styles.draftC}>
        <Icon name="edit" size={16} color={colors.ink} />
      </View>
      <Text style={[text.luDraft, styles.flexShrink]} numberOfLines={1}>
        <Text style={styles.muteTx}>{t.s1.draft} </Text>
        <Text style={text.luDraftB}>{title}</Text>
      </Text>
      <Icon name="right" size={16} color={colors.ink} />
    </Pressable>
  );
}

// ------------------------------------------------------------
// 2 · Beskriv
// ------------------------------------------------------------

export function StepDescribe({
  ctx,
  touched,
  onTouch,
  uploading,
  onTakePhoto,
  onChoosePhotos,
  onBlur,
  aiCard,
}: {
  ctx: StepCtx;
  /** «Detaljer» numbers and yes/no answers that have been changed (only those count as answers) */
  touched: Record<string, boolean>;
  onTouch: (key: string) => void;
  uploading: number;
  onTakePhoto: () => void;
  onChoosePhotos: () => void;
  /** «Skjul deler» – null where blurring isn't available (web) */
  onBlur: ((uri: string) => void) | null;
  /** «Skriv oppdraget fra bildet», when it applies */
  aiCard?: ReactNode;
}) {
  const { s, edit } = ctx;
  const form = FORMS[s.cat ?? 'annet'];
  const [sel, setSel] = useState<number | null>(null);
  const n = s.photos.length;
  const details = detailCount(s, touched);
  const errTitle = ctx.err?.field === 'title';
  const openPhotos = (i: number | null) => {
    setSel(i);
    ctx.setSheet('photos');
  };
  return (
    <View>
      <Text style={[text.h1, styles.h1]} accessibilityRole="header">
        {t.s2.title}
      </Text>
      <Lab label={t.s2.titleLabel} small={`${s.title.length} / ${TITLE_MAX}`} style={styles.mt22} />
      <View ref={ctx.target('title')} collapsable={false} />
      <Shake shakeKey={errTitle ? ctx.errN : 0}>
        <TextInput
          value={s.title}
          onChangeText={(v) => edit({ title: v.slice(0, TITLE_MAX) })}
          maxLength={TITLE_MAX}
          placeholder={t.s2.titlePh(form.titles[0])}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={t.s2.titleLabel}
          autoComplete="off"
          style={[text.luBig, styles.big, errTitle && styles.bigBad]}
        />
      </Shake>
      <ErrLine ctx={ctx} field="title" />
      <HChips label={t.s2.sugs} style={styles.mt14}>
        {form.titles.map((ti) => (
          <Chip key={ti} label={ti} selected={s.title === ti} onPress={() => edit({ title: ti })} />
        ))}
      </HChips>

      <Lab label={t.s2.descLabel} small={`${s.desc.length} / ${DESC_MAX}`} />
      <View ref={ctx.target('desc')} collapsable={false} />
      <Shake shakeKey={ctx.err?.field === 'desc' ? ctx.errN : 0} style={styles.mt10}>
        <Input
          value={s.desc}
          onChangeText={(v) => edit({ desc: v.slice(0, DESC_MAX) })}
          maxLength={DESC_MAX}
          multiline
          placeholder={form.descPh}
          accessibilityLabel={t.s2.descLabel}
          error={ctx.err?.field === 'desc'}
        />
      </Shake>
      <ErrLine ctx={ctx} field="desc" />
      <View style={[styles.wrap, styles.mt10]} accessibilityLabel={t.s2.adds}>
        {descAdds(s).map(([label, sentence]) => {
          const on = s.desc.includes(sentence);
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => edit({ desc: toggleSentence(s.desc, sentence) })}
              style={({ pressed }) => [styles.add, on && styles.addOn, pressed && styles.pressedTile]}
            >
              <Icon name={on ? 'check' : 'plus'} size={15} color={on ? colors.limeD : colors.ink} />
              <Text style={[text.luAdd, on && styles.addOnTx]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Lab label={t.s2.photos} small={n ? t.s2.photoMeta(n) : t.s2.optional} />
      <PhotoStrip photos={s.photos} uploading={uploading} onOpen={openPhotos} />
      {aiCard}

      <GroupRow
        icon="list"
        title={t.s2.details}
        sub={details ? t.s2.detailsMeta(details) : t.s2.detailsSub}
        onPress={() => ctx.setSheet('details')}
        style={styles.mt24}
      />

      <PhotosSheet
        visible={ctx.sheet === 'photos'}
        onClose={() => ctx.setSheet(null)}
        photos={s.photos}
        onChange={(photos) => edit({ photos })}
        selected={sel}
        onSelect={setSel}
        uploading={uploading}
        onTake={onTakePhoto}
        onChoose={onChoosePhotos}
        onBlur={onBlur}
        coverLabel={t.s2.cover}
        hint={sel !== null ? t.s2.photoHintSel : t.s2.photoHint}
      />

      <Sheet visible={ctx.sheet === 'details'} onClose={() => ctx.setSheet(null)} title={t.s2.detailsTitle} headerAction={<Text style={text.tSmall}>{t.s2.optional}</Text>} hideClose scroll>
        {form.fields.map((f, i) => {
          const val = s.answers[f.key];
          const set = (a: string | string[] | number) => {
            onTouch(f.key);
            edit({ answers: { ...s.answers, [f.key]: a } });
          };
          if (f.kind === 'choice') {
            const picked = Array.isArray(val) ? val : typeof val === 'string' && val ? [val] : [];
            return (
              <QRow key={f.key} first={i === 0}>
                <Text style={text.luQ}>{f.label}</Text>
                <View style={styles.wrap} accessibilityLabel={f.label}>
                  {f.options.map((o) => {
                    const on = picked.includes(o);
                    return (
                      <Chip
                        key={o}
                        label={o}
                        selected={on}
                        onPress={() => set(f.multi ? (on ? picked.filter((x) => x !== o) : [...picked, o]) : on ? '' : o)}
                      />
                    );
                  })}
                </View>
              </QRow>
            );
          }
          if (f.kind === 'number') {
            const v = typeof val === 'number' ? val : f.def;
            return (
              <QRow key={f.key} first={i === 0}>
                <View style={styles.qr}>
                  <Text style={[text.luQ, styles.flex1]}>{f.label}</Text>
                  <StepperCtl
                    value={`${f.step > 1 ? 'ca. ' : ''}${v} ${f.unit}`}
                    onMinus={() => set(Math.max(f.min, v - f.step))}
                    onPlus={() => set(Math.min(f.max, v + f.step))}
                    minusLabel={t.s2.less(f.label)}
                    plusLabel={t.s2.plus(f.label)}
                  />
                </View>
              </QRow>
            );
          }
          if (f.kind === 'yesno') {
            return (
              <QRow key={f.key} first={i === 0}>
                <View style={styles.qr}>
                  <Text style={[text.luQ, styles.flex1]}>{f.label}</Text>
                  <YesNo label={f.label} value={val !== 'Nei'} onChange={(v) => set(v ? 'Ja' : 'Nei')} yes={t.s2.yes} no={t.s2.no} />
                </View>
              </QRow>
            );
          }
          return (
            <QRow key={f.key} first={i === 0}>
              <Text style={text.luQ}>{f.label}</Text>
              <Input value={typeof val === 'string' ? val : ''} onChangeText={(v) => set(v.slice(0, f.max ?? 80))} placeholder={f.placeholder} accessibilityLabel={f.label} />
            </QRow>
          );
        })}
        <QRow first={!form.fields.length}>
          <View style={styles.qr}>
            <Text style={[text.luQ, styles.flex1]}>{t.s2.helpers}</Text>
            <StepperCtl
              value={t.s2.helpersTxt(s.helpers)}
              onMinus={() => edit({ helpers: Math.max(1, s.helpers - 1) })}
              onPlus={() => edit({ helpers: Math.min(MAX_HELPERS, s.helpers + 1) })}
              minusLabel={t.s2.fewer}
              plusLabel={t.s2.more}
            />
          </View>
        </QRow>
        <Button label={t.done} variant="ink" onPress={() => ctx.setSheet(null)} style={styles.mt12} />
      </Sheet>
    </View>
  );
}

// ------------------------------------------------------------
// 3 · Når
// ------------------------------------------------------------

const REPEATS: (WizardState['repeat'] | undefined)[] = [undefined, 'WEEKLY', 'BIWEEKLY', 'MONTHLY'];
const MODES: WhenMode[] = ['flex', 'fast', 'innen'];

export function StepWhen({ ctx, urgentTaken }: { ctx: StepCtx; /** «Det haster» is one oppdrag at a time (0071) */ urgentTaken?: string }) {
  const { s, edit, days } = ctx;
  const W = whenParts(s, days);
  const quick = quickDays(days);
  const sorted = [...s.days].sort();
  const locked = !!urgentTaken && !s.urgent;
  const toggleUrgent = () => {
    if (locked) return;
    edit(s.urgent ? { urgent: false, urgency: undefined, whenMode: 'flex', days: [] } : applyUrgency('tomorrow', days));
  };
  const pickDay = (iso: string) => {
    const on = s.days.includes(iso);
    edit({ keepWhen: undefined, days: s.whenMode === 'flex' ? (on ? s.days.filter((x) => x !== iso) : [...s.days, iso]) : [iso] });
  };
  return (
    <View>
      <Text style={[text.h1, styles.h1]} accessibilityRole="header">
        {t.s3.title}
      </Text>
      {!s.urgent ? (
        <>
          <View style={styles.quick} accessibilityLabel={t.s3.quick}>
            {t.s3.quicks.map((label, i) => {
              const ds = quick[i];
              const on = s.whenMode === 'flex' && ds.length > 0 && sorted.length === ds.length && ds.every((x) => sorted.includes(x));
              return (
                <Chip
                  key={label}
                  label={label}
                  selected={on}
                  onPress={() => edit({ whenMode: 'flex', keepWhen: undefined, days: on ? [] : [...ds] })}
                  style={styles.quickChip}
                />
              );
            })}
          </View>
          <View ref={ctx.target('days')} collapsable={false} />
          <Shake shakeKey={ctx.err?.field === 'days' ? ctx.errN : 0}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.days} contentContainerStyle={styles.daysIn} accessibilityLabel={t.s3.pickDays}>
              {days.map((d, i) => {
                const on = s.days.includes(d.iso);
                return (
                  <Pressable
                    key={d.iso}
                    accessibilityRole="button"
                    accessibilityLabel={dayLabel(d.iso)}
                    accessibilityState={{ selected: on }}
                    onPress={() => pickDay(d.iso)}
                    style={({ pressed }) => [styles.day, shadow.sh1, on && styles.dayOn, ctx.err?.field === 'days' && styles.dayBad, pressed && styles.pressedTile]}
                  >
                    <Text style={[text.luDayWd, on && styles.onInkSoft]}>{i === 0 ? t.s3.today : d.wd.toLowerCase()}</Text>
                    <Text style={[text.luDayDn, on && styles.limeTx]}>{d.d}</Text>
                    <Text style={[text.luDayMo, on && styles.onInkSoft]}>{d.mo}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Shake>
          {W.sum ? <Text style={[text.luSum, styles.sum]}>{W.sum}</Text> : null}
        </>
      ) : null}
      <ErrLine ctx={ctx} field="days" style={styles.mt12} />

      <Lab label={t.s3.tod} small={t.s2.optional} />
      <View style={styles.tods} accessibilityLabel={t.s3.tod}>
        {TIMES_OF_DAY.map((o) => {
          const on = s.tod.includes(o.label);
          return (
            <Pressable
              key={o.label}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => edit({ tod: on ? s.tod.filter((x) => x !== o.label) : [...s.tod, o.label] })}
              style={({ pressed }) => [styles.tod, shadow.sh1, on && styles.dayOn, pressed && styles.pressedTile]}
            >
              <Icon name={o.icon} size={22} color={on ? colors.lime : colors.ink} />
              {/* shrinks to fit its tile instead of running past it with large text (2026-11-18) */}
              <Text style={[text.luTod, on && styles.onInk]} numberOfLines={1} adjustsFontSizeToFit>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.urg, shadow.sh1, s.urgent && styles.urgOn]}>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={t.s3.urgent}
          accessibilityHint={urgentTaken ? nb.wizard.s5.urgentTaken(urgentTaken) : t.s3.urgentSub}
          accessibilityState={{ checked: s.urgent, disabled: locked }}
          disabled={locked}
          onPress={toggleUrgent}
          style={styles.urgH}
        >
          <View style={[styles.zi, s.urgent && styles.ziOn]}>
            <Icon name="zap" size={21} color={s.urgent ? colors.white : colors.ink} />
          </View>
          <View style={styles.flex1}>
            <Text style={text.luUrgTitle}>{t.s3.urgent}</Text>
            <Text style={[text.luUrgSub, s.urgent && styles.urgSubOn]}>{locked && urgentTaken ? nb.wizard.s5.urgentTaken(urgentTaken) : t.s3.urgentSub}</Text>
          </View>
          <Toggle value={s.urgent} decorative disabled={locked} onValueChange={toggleUrgent} accessibilityLabel={t.s3.urgent} />
        </Pressable>
        {s.urgent ? (
          <View style={styles.urgO} accessibilityRole="radiogroup" accessibilityLabel={t.s3.howSoon}>
            {URGENCIES.map((u: Urgency) => (
              <Chip key={u} label={t.s3.urgencies[u]} role="radio" selected={s.urgency === u} onPress={() => edit(applyUrgency(u, days))} />
            ))}
          </View>
        ) : null}
      </View>

      <GroupRow
        icon="clock"
        title={t.s3.time}
        sub={[hoursLabel(s.hours), s.urgent ? '' : t.s3.modeMeta[s.whenMode], s.repeat ? t.s3.repeatMeta : ''].filter(Boolean).join(' · ')}
        onPress={() => ctx.setSheet('time')}
        style={styles.mt12}
      />

      <Sheet visible={ctx.sheet === 'time'} onClose={() => ctx.setSheet(null)} title={t.s3.time} headerAction={<Text style={text.tSmall}>{t.s2.optional}</Text>} hideClose scroll>
        <QRow first>
          <View style={styles.qr}>
            <Text style={[text.luQ, styles.flex1]}>{t.s3.duration}</Text>
            <StepperCtl
              value={hoursLabel(s.hours)}
              onMinus={() => edit({ hours: Math.max(1, s.hours - 1) })}
              onPlus={() => edit({ hours: Math.min(12, s.hours + 1) })}
              minusLabel={t.s3.shorter}
              plusLabel={t.s3.longer}
            />
          </View>
        </QRow>
        {!s.urgent ? (
          <QRow>
            <Text style={text.luQ}>{t.s3.dateHow}</Text>
            <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={t.s3.dateHow}>
              {MODES.map((m) => (
                <Chip
                  key={m}
                  label={t.s3.modes[m]}
                  role="radio"
                  selected={s.whenMode === m}
                  onPress={() => {
                    if (m === s.whenMode) return;
                    const keep = sorted.length ? (m === 'innen' ? [sorted[sorted.length - 1]] : [sorted[0]]) : [];
                    edit({ whenMode: m, days: m === 'flex' ? s.days : keep });
                  }}
                />
              ))}
            </View>
          </QRow>
        ) : null}
        <QRow>
          {/* the heading wraps instead of pushing anything off screen with large text (2026-11-18) */}
          <View style={styles.wrapRow}>
            <Text style={text.luQ}>{t.s3.repeat}</Text>
          </View>
          <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={t.s3.repeat}>
            {REPEATS.map((r, i) => (
              <Chip key={t.s3.repeats[i]} label={t.s3.repeats[i]} role="radio" selected={s.repeat === r} onPress={() => edit({ repeat: r })} />
            ))}
          </View>
          {s.repeat ? <Text style={text.hint}>{t.s3.repeatHint}</Text> : null}
        </QRow>
        <Button label={t.done} variant="ink" onPress={() => ctx.setSheet(null)} style={styles.mt12} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { marginTop: 12 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt22: { marginTop: 22 },
  mt24: { marginTop: 24 },
  flex1: { flex: 1, minWidth: 0 },
  flexShrink: { flexShrink: 1 },
  row8: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap' },
  onInk: { color: colors.white },
  onInkSoft: { color: colors.onInk75 },
  limeTx: { color: colors.lime },
  muteTx: { color: colors.mute },
  pressedTile: { transform: [{ scale: 0.96 }] },
  // 1
  drafts: { gap: 8, marginTop: 16, alignItems: 'flex-start' },
  draft: { flexDirection: 'row', alignItems: 'center', gap: 10, height: sizes.minTouch, paddingLeft: 6, paddingRight: 14, borderRadius: 22, backgroundColor: colors.white, maxWidth: '100%' },
  draftC: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  gridWrap: { marginTop: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  full: { width: '100%' },
  half: { width: '46%', flexGrow: 1 },
  tile: { minHeight: 108, padding: 14, borderRadius: radius.luTile, backgroundColor: colors.white, justifyContent: 'space-between', alignItems: 'flex-start', gap: 14 },
  tileOn: { backgroundColor: colors.ink },
  hero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 16, minHeight: 100, padding: 18, backgroundColor: colors.ink },
  heroOn: { borderWidth: 2, borderColor: colors.lime, padding: 16 },
  heroOnOffer: { borderWidth: 2, borderColor: colors.blueRing, padding: 16 },
  tileOffer: { backgroundColor: colors.blueD },
  thHeroOffer: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.blueT },
  thOnOffer: { backgroundColor: colors.onInk16b },
  ckOffer: { backgroundColor: colors.white },
  ctOffer: { backgroundColor: colors.blueD },
  heroBody: { flex: 1, gap: 5 },
  allTile: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.dashed },
  th: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  thOff: { backgroundColor: colors.fill },
  thOn: { backgroundColor: colors.onInk10 },
  thHero: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.lime },
  thAll: { backgroundColor: colors.white },
  ck: { position: 'absolute', top: 12, right: 12, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  cgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ct: { width: '46%', flexGrow: 1, minHeight: 84, padding: 12, borderRadius: radius.m, backgroundColor: colors.fill, justifyContent: 'space-between', gap: 10 },
  ctOn: { backgroundColor: colors.ink },
  // 2
  big: { borderBottomWidth: 1.5, borderBottomColor: colors.dashed, paddingTop: 8, paddingBottom: 12, minWidth: 0 },
  bigBad: { borderBottomColor: colors.danger },
  add: { height: 40, paddingLeft: 11, paddingRight: 14, borderRadius: 20, backgroundColor: colors.fill, flexDirection: 'row', alignItems: 'center', gap: 6 },
  addOn: { backgroundColor: colors.limeT },
  addOnTx: { color: colors.limeD },
  phr: { marginHorizontal: -20, marginTop: 12, flexGrow: 0 },
  phrIn: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 2, paddingBottom: 4 },
  slot: { width: 78, height: 78, borderRadius: radius.luSlot, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill2 },
  slotAdd: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.dashed },
  slotGhost: { backgroundColor: colors.fill },
  cov: { position: 'absolute', left: 6, bottom: 6, backgroundColor: colors.white, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 7, overflow: 'hidden' },
  ph: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  pc: { width: '31.5%', height: 104 },
  pt: { flex: 1, borderRadius: radius.luPhoto, overflow: 'hidden' },
  ptSel: { borderWidth: 2, borderColor: colors.ink },
  cov2: { position: 'absolute', left: 8, bottom: 8, backgroundColor: colors.white, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, overflow: 'hidden' },
  px: { position: 'absolute', right: 2, top: 2, width: sizes.minTouch, height: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
  pxIn: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.photoClose, alignItems: 'center', justifyContent: 'center' },
  photoHint: { marginTop: 16, marginBottom: 18 },
  qr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  // 3
  quick: { flexDirection: 'row', gap: 8, marginTop: 20 },
  quickChip: { flex: 1, minWidth: 0, justifyContent: 'center', paddingHorizontal: 6 },
  days: { marginHorizontal: -20, marginTop: 12, flexGrow: 0 },
  daysIn: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 6 },
  day: { width: 64, height: 86, borderRadius: 18, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', gap: 5 },
  dayOn: { backgroundColor: colors.ink },
  dayBad: { borderWidth: 1.5, borderColor: colors.dateErrBorder },
  sum: { marginTop: 12, marginHorizontal: 2 },
  tods: { flexDirection: 'row', gap: 8, marginTop: 12 },
  tod: { flex: 1, minWidth: 0, height: 78, borderRadius: 18, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 2 },
  urg: { marginTop: 24, borderRadius: radius.luUrg, backgroundColor: colors.white },
  urgOn: { backgroundColor: colors.urgentT },
  urgH: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  zi: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  ziOn: { backgroundColor: colors.red },
  urgSubOn: { color: colors.urgentSub },
  urgO: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 16 },
});
