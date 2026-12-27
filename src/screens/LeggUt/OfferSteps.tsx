/**
 * «Tilbyr hjelp» 2027, steps 2–5 (Om hjelpen, Pris, Når og hvor, Se over) and their sheets.
 * design/2027/screens/LeggUtTilbyr.dc.html; step 1 is the shared StepCategory, the state lives in OfferWizard.
 */
import type { View as ViewType } from 'react-native';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import nb from '@/i18n/nb';
import { AreaMap } from '@/components/AreaMap';
import { WEEKDAYS } from '@/domain/offer';
import { colors, radius, shadow, text, type CategoryId } from '@/theme/theme';
import { Avatar, Button, Chip, Icon, Input, ListGroup, ListRow, PaymentNote, Pill, RangeSlider, Shake, Sheet, StatusTag, Tile } from '@/components/ui';
import { formatAmount } from '@/components/ui/Field';
import { categoryLabel } from '@/domain/categories';
import { PhotoStrip, PhotosSheet, usePhotoSheet } from './PhotoParts';
import { AreaFinder, Zone, useAreaChoices } from './WizardSteps2';
import { ErrLine, HChips, Lab, QRow, StepperCtl } from './wizardParts';
import {
  ALL_DAYS,
  MAX_KM,
  MAX_YEARS,
  OFFER_STEPS,
  WEEKEND,
  WORKDAYS,
  dayGroup,
  daysLabel,
  expText,
  offerError,
  offerPlaceLine,
  offerPriceCfg,
  offerPriceShow,
  scheduleLine,
  shortAbout,
  type Err,
  type Form,
  type Price,
} from './offerModel';

const t = nb.lu27.tilbyr;
const w = nb.lu27.wiz;
const TITLE_MAX = 60;
const ABOUT_MAX = 600;
const EQUIPMENT_MAX = 120;
const WHEN_MAX = 60;
/** The reach circle on the map grows with «Reiser inntil» (`dia` in the design). */
const ZONE_BASE = 44;
const ZONE_PER_KM = 7;

/** What every offer step gets from OfferWizard. */
export type OfferCtx = {
  f: Form;
  set: (patch: Partial<Form>) => void;
  err: Err;
  errN: number;
  sheet: string | null;
  setSheet: (name: string | null) => void;
  target: (key: string) => (el: ViewType | null) => void;
};

const toggleSentence = (about: string, sentence: string) =>
  about.includes(sentence)
    ? about.replace(sentence, '').replace(/\s{2,}/g, ' ').trim()
    : `${about.trim() ? `${about.trim()} ` : ''}${sentence}`.slice(0, ABOUT_MAX);

// ------------------------------------------------------------
// 2 · Om hjelpen
// ------------------------------------------------------------

export function OfferAbout({
  ctx,
  uploading,
  onTakePhoto,
  onChoosePhotos,
}: {
  ctx: OfferCtx;
  uploading: number;
  onTakePhoto: () => void;
  onChoosePhotos: () => void;
}) {
  const { f, set } = ctx;
  const photo = usePhotoSheet(ctx.setSheet);
  const cat = f.cat ?? 'annet';
  const sugs = t.sugs[cat] ?? [categoryLabel(cat)];
  const exp = expText(f.years, f.months);
  const expMeta = [exp, f.equipment.trim() ? t.s2.expHasEq : ''].filter(Boolean).join(' · ') || w.s2.optional;
  const errTitle = ctx.err?.field === 'title';
  const n = f.photos.length;
  return (
    <View>
      <Text style={[text.h1, styles.h1]} accessibilityRole="header">
        {t.s2.title}
      </Text>
      <Lab label={w.s2.titleLabel} small={`${f.title.length} / ${TITLE_MAX}`} style={styles.mt22} />
      <View ref={ctx.target('title')} collapsable={false} />
      <Shake shakeKey={errTitle ? ctx.errN : 0}>
        <TextInput
          value={f.title}
          onChangeText={(v) => set({ title: v.slice(0, TITLE_MAX) })}
          maxLength={TITLE_MAX}
          placeholder={w.s2.titlePh(sugs[0])}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={w.s2.titleLabel}
          autoComplete="off"
          style={[text.luBig, styles.big, errTitle && styles.bigBad]}
        />
      </Shake>
      <ErrLine ctx={ctx} field="title" />
      <HChips label={w.s2.sugs} style={styles.mt14}>
        {sugs.map((ti) => (
          <Chip key={ti} label={ti} selected={f.title === ti} onPress={() => set({ title: ti })} />
        ))}
      </HChips>

      <Lab label={t.s2.aboutLabel} small={`${f.about.length} / ${ABOUT_MAX}`} />
      <View ref={ctx.target('about')} collapsable={false} />
      <Shake shakeKey={ctx.err?.field === 'about' ? ctx.errN : 0} style={styles.mt10}>
        <Input
          value={f.about}
          onChangeText={(v) => set({ about: v.slice(0, ABOUT_MAX) })}
          maxLength={ABOUT_MAX}
          multiline
          placeholder={t.s2.aboutPh}
          accessibilityLabel={t.s2.aboutLabel}
          error={ctx.err?.field === 'about'}
          style={styles.about}
        />
      </Shake>
      <ErrLine ctx={ctx} field="about" />
      <View style={[styles.wrap, styles.mt10]} accessibilityLabel={w.s2.adds}>
        {t.s2.adds.map(([label, sentence]) => {
          const on = f.about.includes(sentence);
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => set({ about: toggleSentence(f.about, sentence) })}
              style={({ pressed }) => [styles.add, on && styles.addOn, pressed && styles.pressedTile]}
            >
              <Icon name={on ? 'check' : 'plus'} size={15} color={on ? colors.blueD : colors.ink} />
              <Text style={[text.luAdd, on && styles.addOnTx]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Lab label={w.s2.photos} small={n ? w.s2.photoMeta(n) : w.s2.optional} />
      <PhotoStrip photos={f.photos} uploading={uploading} onOpen={photo.open} />

      <ListGroup style={styles.mt24}>
        <ListRow icon="award" title={t.s2.exp} subtitle={expMeta} onPress={() => ctx.setSheet('exp')} />
      </ListGroup>

      <PhotosSheet
        visible={ctx.sheet === 'photos'}
        onClose={() => {
          ctx.setSheet(null);
          photo.setSel(null);
        }}
        photos={f.photos}
        onChange={(photos) => set({ photos })}
        selected={photo.sel}
        onSelect={photo.setSel}
        uploading={uploading}
        onTake={onTakePhoto}
        onChoose={onChoosePhotos}
        coverLabel={t.s2.makeCover}
        hint={t.s2.photoHint}
        hintIcon="image"
      />

      <Sheet visible={ctx.sheet === 'exp'} onClose={() => ctx.setSheet(null)} title={t.s2.exp} headerAction={<Text style={text.tSmall}>{w.s2.optional}</Text>} hideClose scroll>
        <QRow first>
          <View style={styles.qr}>
            <Text style={[text.luQ, styles.flex1]}>{t.s2.years}</Text>
            <StepperCtl
              value={t.s2.yearsVal(f.years)}
              minusLabel={t.s2.fewerYears}
              plusLabel={t.s2.moreYears}
              onMinus={() => set({ years: Math.max(0, f.years - 1) })}
              onPlus={() => set({ years: Math.min(MAX_YEARS, f.years + 1) })}
            />
          </View>
        </QRow>
        <QRow>
          <View style={styles.qr}>
            <Text style={[text.luQ, styles.flex1]}>{t.s2.months}</Text>
            <StepperCtl
              value={t.s2.monthsVal(f.months)}
              minusLabel={t.s2.fewerMonths}
              plusLabel={t.s2.moreMonths}
              onMinus={() => set(f.months > 0 ? { months: f.months - 1 } : f.years > 0 ? { years: f.years - 1, months: 11 } : {})}
              onPlus={() => set(f.months < 11 ? { months: f.months + 1 } : f.years < MAX_YEARS ? { years: f.years + 1, months: 0 } : {})}
            />
          </View>
        </QRow>
        <QRow>
          <Text style={text.luQ}>{t.s2.equipment}</Text>
          <Input
            value={f.equipment}
            onChangeText={(v) => set({ equipment: v.slice(0, EQUIPMENT_MAX) })}
            maxLength={EQUIPMENT_MAX}
            placeholder={t.s2.equipmentPh}
            accessibilityLabel={t.s2.equipment}
          />
        </QRow>
        <Button label={w.done} variant="ink" onPress={() => ctx.setSheet(null)} style={styles.mt12} />
      </Sheet>
    </View>
  );
}

// ------------------------------------------------------------
// 3 · Pris
// ------------------------------------------------------------

const PRICES: Price[] = ['FROM', 'FIXED', 'HOURLY', 'BY_AGREEMENT'];

export function OfferPrice({ ctx, onPrice }: { ctx: OfferCtx; /** switching keeps what was typed for each type */ onPrice: (p: Price) => void }) {
  const { f, set } = ctx;
  const cfg = offerPriceCfg(f.price);
  const amt = Number(f.amount) || 0;
  const bad = ctx.err?.field === 'amount';
  const setAmt = (n: number) => set({ amount: String(Math.max(cfg.step, Math.min(999999, n))) });
  return (
    <View>
      <Text style={[text.h1, styles.h1]} accessibilityRole="header">
        {t.s3.title}
      </Text>
      <View style={styles.opts} accessibilityRole="radiogroup" accessibilityLabel={t.s3.group}>
        {PRICES.map((p) => {
          const on = f.price === p;
          const [title, sub] = t.s3.options[p];
          return (
            <Pressable
              key={p}
              accessibilityRole="radio"
              accessibilityLabel={`${title}. ${sub}`}
              accessibilityState={{ checked: on }}
              onPress={() => onPrice(p)}
              style={({ pressed }) => [styles.opt, shadow.sh1, on && styles.optOn, pressed && styles.pressedTile]}
            >
              <Text style={[text.luOptT, on && styles.onInk]}>{title}</Text>
              <Text style={[text.luOptS, on && styles.onInkSoft]}>{sub}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.pbox, shadow.sh1]}>
        {f.price !== 'BY_AGREEMENT' ? (
          <>
            <View ref={ctx.target('amount')} collapsable={false} />
            <Shake shakeKey={bad ? ctx.errN : 0} style={styles.amt}>
              {f.price === 'FROM' ? <Text style={text.luAmtCa}>{t.s3.fra}</Text> : null}
              <TextInput
                value={f.amount ? formatAmount(f.amount) : ''}
                onChangeText={(v) => set({ amount: v.replace(/\D/g, '').replace(/^0+/, '').slice(0, 6) })}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.placeholder}
                accessibilityLabel={t.s3.aria[f.price]}
                style={[text.luAmt, styles.amtIn, bad && styles.amtBad]}
              />
              <Text style={text.luAmtKr}>{f.price === 'HOURLY' ? t.s3.krH : t.s3.kr}</Text>
            </Shake>
            <View style={styles.ctl}>
              <Pressable accessibilityRole="button" accessibilityLabel={t.s3.lower} onPress={() => setAmt((amt || cfg.def) - cfg.step)} style={({ pressed }) => [styles.rb, pressed && styles.rbPressed]}>
                <Icon name="minus" size={20} color={colors.ink} />
              </Pressable>
              <View style={styles.flex1}>
                <RangeSlider
                  value={Math.max(cfg.min, Math.min(cfg.max, amt || cfg.def))}
                  min={cfg.min}
                  max={cfg.max}
                  step={cfg.step}
                  onChange={(v) => set({ amount: String(v) })}
                  accessibilityLabel={t.s3.adjust}
                  formatValue={(v) => `${formatAmount(String(v))} kr`}
                />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={t.s3.higher} onPress={() => setAmt((amt || 0) + cfg.step)} style={({ pressed }) => [styles.rb, pressed && styles.rbPressed]}>
                <Icon name="plus" size={20} color={colors.ink} />
              </Pressable>
            </View>
            <ErrLine ctx={ctx} field="amount" style={styles.errCenter} />
          </>
        ) : (
          <>
            <Tile icon="msg" size={56} tone="offer" style={styles.center} />
            <Text style={[text.luCalm, styles.calm]}>{t.s3.calm}</Text>
            <Text style={[text.tSmall, styles.mt6, styles.centerTx]}>{t.s3.calmSub}</Text>
          </>
        )}
      </View>
      <PaymentNote style={styles.mt20} />
    </View>
  );
}

// ------------------------------------------------------------
// 4 · Når og hvor
// ------------------------------------------------------------

export function OfferWhenWhere({ ctx }: { ctx: OfferCtx }) {
  const { f, set } = ctx;
  const areas = useAreaChoices(f.kommune, f.area);
  const dl = daysLabel(f.days);
  const g = dayGroup(f.days);
  const chosen = !f.area ? '' : f.area === f.kommune ? '__whole' : f.area;
  const whole = t.whole(f.kommune);
  const name = (a: string) => (a === '__whole' ? whole : a);
  const dia = ZONE_BASE + f.km * ZONE_PER_KM;
  const zoneLabel = (f.area ? `${name(chosen)} · ` : '') + t.km(f.km);
  const badDays = ctx.err?.field === 'days';
  const quick: [string, boolean, number[]][] = [
    [t.workdays, g.wd, WORKDAYS],
    [t.weekend, g.we, WEEKEND],
    [t.allDays, g.all, ALL_DAYS],
  ];
  return (
    <View>
      <Text style={[text.h1, styles.h1]} accessibilityRole="header">
        {t.s4.title}
      </Text>
      <Lab label={t.s4.days} small={dl || t.s4.daysHint} style={styles.mt22} />
      <View ref={ctx.target('days')} collapsable={false} />
      <Shake shakeKey={badDays ? ctx.errN : 0}>
        <View style={styles.wds} accessibilityLabel={t.s4.days}>
          {WEEKDAYS.map((d) => {
            const on = f.days.includes(d.i);
            return (
              <Pressable
                key={d.i}
                accessibilityRole="checkbox"
                accessibilityLabel={d.long}
                accessibilityState={{ checked: on }}
                onPress={() => set({ days: on ? f.days.filter((x) => x !== d.i) : [...f.days, d.i] })}
                style={({ pressed }) => [styles.wd, shadow.sh1, on && styles.wdOn, badDays && styles.wdBad, pressed && styles.pressedTile]}
              >
                <Text style={[text.luWd, on && styles.onInk]} maxFontSizeMultiplier={1.2}>
                  {d.short}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Shake>
      <View style={styles.quick}>
        {quick.map(([label, on, days]) => (
          <Chip key={label} label={label} selected={on} onPress={() => set({ days: on ? [] : days })} style={styles.quickChip} />
        ))}
      </View>
      <ErrLine ctx={ctx} field="days" style={styles.mt12} />

      <View
        style={styles.map}
        accessible
        accessibilityRole="image"
        accessibilityLabel={f.area ? t.s4.mapArea(offerPlaceLine(f), f.km) : t.s4.mapNone(f.kommune, f.km)}
      >
        <AreaMap municipality={f.kommune} height={232} circle={false}>
          <Zone ghost={!f.area} size={dia} label={zoneLabel} tone="offer" />
        </AreaMap>
      </View>
      <View style={styles.lock}>
        <Icon name="lock" size={14} color={colors.mute} />
        <Text style={text.luLock}>{w.s4.lock}</Text>
      </View>
      <ListGroup style={styles.mt14}>
        <View style={styles.r}>
          <Icon name="route" size={21} color={colors.ink} />
          <Text style={[text.rowTitle, styles.flex1]}>{t.s4.travel}</Text>
          <StepperCtl
            value={t.km(f.km)}
            minusLabel={t.s4.shorter}
            plusLabel={t.s4.longer}
            onMinus={() => set({ km: Math.max(1, f.km - 1) })}
            onPlus={() => set({ km: Math.min(MAX_KM, f.km + 1) })}
          />
        </View>
      </ListGroup>

      <Lab label={w.s4.areaIn(f.kommune)} action={w.s4.switchKommune} onAction={() => ctx.setSheet('area')} />
      <View ref={ctx.target('area')} collapsable={false} />
      <Shake shakeKey={ctx.err?.field === 'area' ? ctx.errN : 0} style={styles.mt12}>
        <HChips label={w.s4.areaGroup} role="radiogroup">
          {[...areas, '__whole'].map((a) => (
            <Chip key={a} label={name(a)} role="radio" selected={chosen === a} onPress={() => set({ area: a === '__whole' ? f.kommune : a })} />
          ))}
        </HChips>
      </Shake>
      <ErrLine ctx={ctx} field="area" style={styles.mt10} />
      <ListGroup style={styles.mt24}>
        <ListRow icon="clock" title={t.s4.time} subtitle={f.when.trim() || w.s2.optional} onPress={() => ctx.setSheet('time')} />
      </ListGroup>

      <AreaFinder
        visible={ctx.sheet === 'area'}
        onClose={() => ctx.setSheet(null)}
        kommune={f.kommune}
        area={f.area}
        areas={areas}
        onKommune={(k) => set({ kommune: k, area: k === f.kommune ? f.area : '' })}
        onArea={(a) => set({ area: a ?? f.kommune })}
      />

      <Sheet visible={ctx.sheet === 'time'} onClose={() => ctx.setSheet(null)} title={t.s4.time} headerAction={<Text style={text.tSmall}>{w.s2.optional}</Text>} hideClose scroll>
        <View style={styles.wrap}>
          {t.s4.whens.map((x) => (
            <Chip key={x} label={x} selected={f.when === x} onPress={() => set({ when: f.when === x ? '' : x })} />
          ))}
        </View>
        <Input
          value={f.when}
          onChangeText={(v) => set({ when: v.slice(0, WHEN_MAX) })}
          maxLength={WHEN_MAX}
          placeholder={t.s4.timePh}
          accessibilityLabel={t.s4.time}
          containerStyle={styles.mt14}
        />
        <Button label={w.done} variant="ink" onPress={() => ctx.setSheet(null)} style={styles.mt18} />
      </Sheet>
    </View>
  );
}

// ------------------------------------------------------------
// 5 · Se over
// ------------------------------------------------------------

export function OfferReview({
  ctx,
  me,
  onEdit,
}: {
  ctx: OfferCtx;
  me: { displayName: string; initials: string; avatarUrl?: string };
  onEdit: (step: number) => void;
}) {
  const { f } = ctx;
  const cat: CategoryId = f.cat ?? 'annet';
  const price = offerPriceShow(f);
  const n = f.photos.length;
  const exp = expText(f.years, f.months);
  const hasEq = !!f.equipment.trim();
  const expShow = exp ? t.s5.exp(exp) + (hasEq ? t.s5.ownEq : '') : hasEq ? t.s5.hasEq : '';
  const whereShort = (f.area === f.kommune ? t.whole(f.kommune) : f.area.trim() || f.kommune) + t.upTo(f.km);
  // Når and Hvor are both on step 4, so they are checked one by one
  const okSteps = [1, 2, 3].map((k) => !offerError(k, f));
  const ok = [...okSteps, !!f.days.length, !!f.area.trim()];
  const nOk = ok.filter(Boolean).length;
  const values = [
    f.cat ? categoryLabel(f.cat) : '',
    shortAbout(f.about) + (n ? w.s6.photos(n) : ''),
    price,
    scheduleLine(f),
    whereShort,
  ];
  const stepOf = [1, 2, 3, 4, 4];
  return (
    <View>
      <Text style={[text.h1, styles.h1Review]} accessibilityRole="header">
        {t.s5.title}
      </Text>
      <View style={[styles.full, shadow.sh2]} accessibilityLabel={t.s5.cardAria}>
        <View style={styles.ftop}>
          <Avatar initials={me.initials} uri={me.avatarUrl} size={56} me verified />
          <View style={styles.ftopMid}>
            <StatusTag label={t.offerTag} tone="offer" />
            <Text style={text.tSmall}>{categoryLabel(cat)}</Text>
          </View>
          <Pill label={t.s5.fresh} tone="offer" />
        </View>
        <Text style={[text.h2, styles.mt16]}>{f.title.trim() || t.s5.untitled}</Text>
        <View style={styles.fmeta}>
          <Meta icon="cal" label={scheduleLine(f)} />
          <Meta icon="pin" label={offerPlaceLine(f) + t.upTo(f.km)} />
          {expShow ? <Meta icon="award" label={expShow} /> : null}
        </View>
        <View style={styles.fprice}>
          <Text style={text.luFprice}>{price}</Text>
          <Text style={text.tSmall}>{t.priceSub[f.price]}</Text>
        </View>
        <Text style={[text.luFwho, styles.fwho]}>
          {me.displayName}
          <Text style={styles.muteTx}>{` · ${w.s6.vipps}`}</Text>
        </Text>
      </View>

      <ListGroup style={styles.mt16}>
        <View style={styles.ckh}>
          <Text style={text.luCkh} accessibilityRole="header">
            {nOk === OFFER_STEPS ? w.s6.ready : w.s6.almost}
          </Text>
          <Text style={text.tSmall}>{w.s6.readyCount(nOk)}</Text>
        </View>
        {t.s5.rows.map((k, i) => (
          <Pressable key={k} accessibilityRole="button" accessibilityLabel={w.s6.edit(k)} onPress={() => onEdit(stepOf[i])} style={[styles.r, styles.rLine]}>
            <View style={[styles.tick, !ok[i] && styles.tickNo]}>
              <Icon name={ok[i] ? 'check' : 'alert'} size={14} color={ok[i] ? colors.ink : colors.warnDark} />
            </View>
            <View style={styles.flex1}>
              <Text style={text.luCkK}>{k}</Text>
              <Text style={text.luCkV}>{ok[i] ? values[i] : w.s6.missing}</Text>
            </View>
            <Icon name="edit" size={18} color={colors.faint} />
          </Pressable>
        ))}
      </ListGroup>
      <PaymentNote style={styles.mt18} />
    </View>
  );
}

function Meta({ icon, label }: { icon: 'cal' | 'pin' | 'award'; label: string }) {
  return (
    <View style={styles.metaRow}>
      <Icon name={icon} size={17} color={colors.mute} />
      <Text style={[text.luFmeta, styles.flex1]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { marginTop: 12 },
  h1Review: { marginTop: 16 },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt20: { marginTop: 20 },
  mt22: { marginTop: 22 },
  mt24: { marginTop: 24 },
  flex1: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  onInk: { color: colors.white },
  onInkSoft: { color: colors.onInk82 },
  muteTx: { color: colors.mute, fontFamily: text.tSmall.fontFamily },
  pressedTile: { transform: [{ scale: 0.96 }] },
  center: { alignSelf: 'center' },
  centerTx: { textAlign: 'center' },
  // 2
  big: { borderBottomWidth: 1.5, borderBottomColor: colors.dashed, paddingTop: 8, paddingBottom: 12, minWidth: 0 },
  bigBad: { borderBottomColor: colors.danger },
  about: { minHeight: 120 },
  add: { height: 40, paddingLeft: 11, paddingRight: 14, borderRadius: 20, backgroundColor: colors.fill, flexDirection: 'row', alignItems: 'center', gap: 6 },
  addOn: { backgroundColor: colors.blueT },
  addOnTx: { color: colors.blueD },
  qr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  // 3
  opts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20 },
  opt: { width: '46%', flexGrow: 1, minHeight: 68, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.luOpt, backgroundColor: colors.white, gap: 4 },
  optOn: { backgroundColor: colors.blueD },
  pbox: { marginTop: 18, paddingTop: 26, paddingHorizontal: 18, paddingBottom: 20, borderRadius: radius.luBox, backgroundColor: colors.white },
  amt: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6, minHeight: 62 },
  amtIn: { minWidth: 40, textAlign: 'center', padding: 0 },
  amtBad: { color: colors.danger },
  ctl: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20 },
  rb: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  rbPressed: { transform: [{ scale: 0.9 }] },
  errCenter: { marginTop: 10, alignItems: 'center' },
  calm: { marginTop: 14, textAlign: 'center' },
  // 4
  wds: { flexDirection: 'row', gap: 6, marginTop: 12 },
  wd: { flex: 1, minWidth: 0, height: 52, borderRadius: radius.m, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  wdOn: { backgroundColor: colors.blueD },
  wdBad: { borderWidth: 1.5, borderColor: colors.dateErrBorder },
  quick: { flexDirection: 'row', gap: 8, marginTop: 10 },
  quickChip: { flex: 1, minWidth: 0, justifyContent: 'center', paddingHorizontal: 6 },
  map: { marginTop: 24 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, marginHorizontal: 2 },
  r: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 },
  rLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  // 5
  full: { marginTop: 20, padding: 20, borderRadius: radius.luBox, backgroundColor: colors.white },
  ftop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ftopMid: { flex: 1, gap: 4, alignItems: 'flex-start' },
  fmeta: { gap: 8, marginTop: 12 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fprice: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line2 },
  fwho: { marginTop: 14 },
  ckh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 16, paddingHorizontal: 18, paddingBottom: 6 },
  tick: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  tickNo: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.warn },
});
