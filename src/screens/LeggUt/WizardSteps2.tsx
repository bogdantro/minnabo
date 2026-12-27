/**
 * LeggUt 2027, steps 4–6 (Hvor, Pris, Se over) and their sheets.
 * design/2027/screens/LeggUt.dc.html; the state, saving and publishing live in LeggUtWizard.
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, useReducedMotion, cancelAnimation } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { AreaMap } from '@/components/AreaMap';
import { useNabolagList } from '@/api/queries';
import { LAUNCH_KOMMUNER, WHOLE_KOMMUNE, profileAreas } from '@/data/kommuner';
import { colors, radius, shadow, text, type CategoryId } from '@/theme/theme';
import {
  Avatar,
  Button,
  Checkbox,
  Chip,
  Icon,
  IconButton,
  Input,
  KeyValueRow,
  ListGroup,
  PaymentNote,
  PhotoSlot,
  Pill,
  Radio,
  RangeSlider,
  Segmented,
  Sheet,
  Shake,
  Spinner,
  StatusTag,
  Tile,
  Toggle,
} from '@/components/ui';
import { formatAmount } from '@/components/ui/Field';
import { EQUIPMENT, FORMS } from './wizardConfig';
import { fmtKr, hoursLabel, intakeOf, placeLine, validateStep, type PriceMode } from './wizardModel';
import { pricePos, priceShow, shortDesc, whenParts, type PriceCfg } from './wizard27';
import { ErrLine, HChips, Lab, type StepCtx } from './wizardParts';

const t = nb.lu27.wiz;
const PRACTICAL_MAX = 300;

/** 'Søre Ål' and 'sore al' match: lower case and æøå folded. */
const fold = (v: string) => v.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').trim();

// ------------------------------------------------------------
// 4 · Hvor
// ------------------------------------------------------------

export function StepWhere({ ctx, locating, onLocate }: { ctx: StepCtx; locating: boolean; onLocate: () => void }) {
  const { s, edit } = ctx;
  const areas = useAreaChoices(s.kommune, s.area);
  const whole = t.s4.whole(s.kommune);
  // «Hele Lillehammer» is stored as area = kommune
  const pick = (a: string | null) => edit({ area: a ?? s.kommune });
  const chosen = !s.area ? '' : s.area === s.kommune ? '__whole' : s.area;
  const label = s.area ? (chosen === '__whole' ? whole : s.area) : t.s4.pickZone;
  const name = (a: string) => (a === '__whole' ? whole : a);

  const eqOn = EQUIPMENT.filter((e) => FORMS[s.cat ?? 'annet'].equipment.includes(e.id) && s.eq[e.id]);
  const pracMeta =
    eqOn.length || s.practical.trim()
      ? [eqOn.length ? t.s4.pracChosen(eqOn.length) : '', s.practical.trim() ? t.s4.pracNote : ''].filter(Boolean).join(' · ')
      : t.s4.pracSub;

  return (
    <View>
      <Text style={[text.h1, styles.h1]} accessibilityRole="header">
        {t.s4.title}
      </Text>
      <View style={styles.map} accessible accessibilityRole="image" accessibilityLabel={s.area ? t.s4.mapAria(placeLine(s)) : t.s4.mapNone(s.kommune)}>
        <AreaMap municipality={s.kommune} height={232} circle={false}>
          <Zone ghost={!s.area} size={!s.area ? 118 : chosen === '__whole' ? 200 : 92} label={label} />
        </AreaMap>
        <View style={styles.locate}>
          {locating ? (
            <View style={[styles.locBusy, shadow.sh1]} accessibilityLabel={t.s4.locate} accessibilityState={{ busy: true }}>
              <Spinner size={18} />
            </View>
          ) : (
            <IconButton icon="locate" variant="card" accessibilityLabel={t.s4.locate} onPress={onLocate} />
          )}
        </View>
      </View>
      <View style={styles.lock}>
        <Icon name="lock" size={14} color={colors.mute} />
        <Text style={text.luLock}>{t.s4.lock}</Text>
      </View>
      <Lab label={t.s4.areaIn(s.kommune)} action={t.s4.switchKommune} onAction={() => ctx.setSheet('area')} style={styles.mt22} />
      <View ref={ctx.target('area')} collapsable={false} />
      <Shake shakeKey={ctx.err?.field === 'area' ? ctx.errN : 0} style={styles.mt12}>
        <HChips label={t.s4.areaGroup} role="radiogroup">
          {[...areas, '__whole'].map((a) => (
            <Chip key={a} label={name(a)} role="radio" selected={chosen === a} onPress={() => pick(a === '__whole' ? null : a)} />
          ))}
        </HChips>
      </Shake>
      <ErrLine ctx={ctx} field="area" style={styles.mt10} />
      <ListGroup style={styles.mt24}>
        <RowBtn icon="home" title={t.s4.prac} sub={pracMeta} onPress={() => ctx.setSheet('prac')} />
      </ListGroup>

      <AreaFinder
        visible={ctx.sheet === 'area'}
        onClose={() => ctx.setSheet(null)}
        kommune={s.kommune}
        area={s.area}
        areas={areas}
        onKommune={(k) => edit({ kommune: k, area: k === s.kommune ? s.area : '' })}
        onArea={pick}
      />

      <Sheet visible={ctx.sheet === 'prac'} onClose={() => ctx.setSheet(null)} title={t.s4.prac} headerAction={<Text style={text.tSmall}>{t.s2.optional}</Text>} hideClose scroll>
        <ListGroup style={styles.lined}>
          {EQUIPMENT.filter((e) => FORMS[s.cat ?? 'annet'].equipment.includes(e.id)).map((e, i) => (
            <Pressable
              key={e.id}
              accessibilityRole="checkbox"
              accessibilityLabel={e.label}
              accessibilityState={{ checked: s.eq[e.id] }}
              onPress={() => edit({ eq: { ...s.eq, [e.id]: !s.eq[e.id] } })}
              style={[styles.r, i > 0 && styles.rLine]}
            >
              <Icon name={e.icon} size={21} color={colors.ink} />
              <Text style={[text.rowTitle, styles.flex1]}>{e.label}</Text>
              <Checkbox checked={s.eq[e.id]} />
            </Pressable>
          ))}
        </ListGroup>
        <Lab label={t.s4.pracLabel} small={`${s.practical.length} / ${PRACTICAL_MAX}`} style={styles.labSheet} />
        <Input
          value={s.practical}
          onChangeText={(v) => edit({ practical: v.slice(0, PRACTICAL_MAX) })}
          maxLength={PRACTICAL_MAX}
          multiline
          placeholder={t.s4.pracPh}
          accessibilityLabel={t.s4.pracLabel}
          containerStyle={styles.mt8}
          style={styles.pracInput}
        />
        <Text style={[text.hint, styles.mt8]}>{t.s4.pracHint}</Text>
        <Button label={t.done} variant="ink" onPress={() => ctx.setSheet(null)} style={styles.mt18} />
      </Sheet>
    </View>
  );
}

/** The nabolag the website has set up in the kommune, else the built-in list; a saved area stays choosable. */
export function useAreaChoices(kommune: string, area: string): string[] {
  const nabolag = useNabolagList(kommune);
  return useMemo(() => {
    const fromDb = (nabolag.data ?? []).map((n) => n.place).filter(Boolean);
    const base = fromDb.length ? fromDb : profileAreas(kommune).filter((a) => a !== WHOLE_KOMMUNE);
    const saved = area && area !== kommune ? [area] : [];
    return [...new Set([...base, ...saved])];
  }, [nabolag.data, kommune, area]);
}

/**
 * «Finn område» – kommune chips, a search over its areas and «Hele <kommune>» (stored as area = kommune).
 * Shared by both wizards; picking an area closes the sheet.
 */
export function AreaFinder({
  visible,
  onClose,
  kommune,
  area,
  areas,
  onKommune,
  onArea,
}: {
  visible: boolean;
  onClose: () => void;
  kommune: string;
  area: string;
  areas: string[];
  onKommune: (k: string) => void;
  /** null = «Hele <kommune>» */
  onArea: (a: string | null) => void;
}) {
  const [q, setQ] = useState('');
  const whole = t.s4.whole(kommune);
  const chosen = !area ? '' : area === kommune ? '__whole' : area;
  const kommuner = [...new Set([...(kommune ? [kommune] : []), ...LAUNCH_KOMMUNER])];
  const nq = fold(q);
  const all = ['__whole', ...areas];
  const name = (a: string) => (a === '__whole' ? whole : a);
  const matches = nq ? all.filter((a) => fold(name(a)).includes(nq)) : [...areas.slice(0, 4), '__whole'];
  const offered = nq && !matches.length ? ['__whole'] : matches;
  const shown = !nq && chosen && !offered.includes(chosen) ? [chosen, ...offered] : offered;
  const more = nq && !matches.length ? t.s4.notFound(q.trim(), kommune) : !nq ? t.s4.count(areas.length) : '';
  return (
    <Sheet visible={visible} onClose={onClose} title={t.s4.findArea} scroll>
      <HChips label={t.s4.kommune} role="radiogroup">
        {kommuner.map((k) => (
          <Chip
            key={k}
            label={k}
            role="radio"
            selected={kommune === k}
            onPress={() => {
              onKommune(k);
              setQ('');
            }}
          />
        ))}
      </HChips>
      <View style={styles.srch}>
        <Icon name="search" size={19} color={colors.mute} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t.s4.search}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={t.s4.search}
          autoComplete="off"
          style={[text.input, styles.flex1]}
        />
      </View>
      <ListGroup style={styles.areaList}>
        <View accessibilityRole="radiogroup" accessibilityLabel={t.s4.areaGroup}>
          {shown.map((a, i) => (
            <Pressable
              key={a}
              accessibilityRole="radio"
              accessibilityLabel={name(a)}
              accessibilityState={{ checked: chosen === a }}
              onPress={() => {
                onArea(a === '__whole' ? null : a);
                setQ('');
                onClose();
              }}
              style={[styles.r, i > 0 && styles.rLine]}
            >
              <Text style={[text.rowTitle, styles.flex1]}>{name(a)}</Text>
              <Radio selected={chosen === a} />
            </Pressable>
          ))}
        </View>
      </ListGroup>
      {more ? <Text style={[text.cap, styles.capMore]}>{more}</Text> : null}
      <Text style={[text.cap, styles.capOnly]}>{t.s4.onlyInnlandet}</Text>
    </Sheet>
  );
}

/** `.lu-zone` – the approximate area as a soft lime circle with a ring that keeps pulsing out. */
export function Zone({ ghost, size, label, tone = 'need' }: { ghost: boolean; size: number; label: string; /** 'offer' = the blue reach circle of «Tilbyr hjelp» */ tone?: 'need' | 'offer' }) {
  const reduced = useReducedMotion();
  const ring = useSharedValue(0);
  useEffect(() => {
    if (ghost || reduced) return;
    ring.set(withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.ease) }), -1, false));
    return () => cancelAnimation(ring);
  }, [ghost, reduced, ring]);
  const ringStyle = useAnimatedStyle(() => ({ opacity: 1 - ring.get(), transform: [{ scale: 1 + ring.get() * 0.35 }] }));
  return (
    <View style={styles.zoneWrap} pointerEvents="none">
      <View style={[styles.zone, tone === 'offer' && styles.zoneOffer, { width: size, height: size, borderRadius: size / 2 }, ghost && styles.zoneGhost]}>
        {!ghost ? <Animated.View style={[StyleSheet.absoluteFill, styles.zoneRing, tone === 'offer' && styles.zoneRingOffer, { borderRadius: size / 2 }, ringStyle]} /> : null}
      </View>
      <View style={styles.dot} />
      <Text style={[text.luZoneLab, styles.zlab, shadow.sh2]}>{label}</Text>
    </View>
  );
}

function RowBtn({ icon, title, sub, onPress }: { icon: 'home'; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.r}>
      <Icon name={icon} size={21} color={colors.ink} />
      <View style={styles.flex1}>
        <Text style={text.rowTitle}>{title}</Text>
        <Text style={text.rowSub}>{sub}</Text>
      </View>
      <Icon name="right" size={18} color={colors.faint} />
    </Pressable>
  );
}

// ------------------------------------------------------------
// 5 · Pris
// ------------------------------------------------------------

const PRICE_MODES: PriceMode[] = ['budget', 'offer', 'hourly'];

export function StepPrice({
  ctx,
  cfg,
  onMode,
}: {
  ctx: StepCtx;
  cfg: PriceCfg;
  /** switching keeps what was typed for each mode */
  onMode: (m: PriceMode) => void;
}) {
  const { s, edit } = ctx;
  const amt = Number(s.amount) || 0;
  const pos = s.cat ? pricePos(amt, cfg) : null;
  const [guess, setGuess] = useState(false);
  const hourly = s.priceMode === 'hourly';
  const setAmt = (n: number) => edit({ amount: String(Math.max(cfg.step, Math.min(999999, n))) });
  const pct = (x: number) => Math.max(0, Math.min(100, (x / cfg.max) * 100));
  const bad = ctx.err?.field === 'amount';
  return (
    <View>
      <Text style={[text.h1, styles.h1]} accessibilityRole="header">
        {t.s5.title}
      </Text>
      <Segmented
        options={PRICE_MODES.map((m) => ({ value: m, label: t.s5.modes[m] }))}
        value={s.priceMode}
        onChange={onMode}
        accessibilityLabel={t.s5.group}
        style={styles.mt20}
      />
      <View style={[styles.pbox, shadow.sh1]}>
        {s.priceMode !== 'offer' ? (
          <>
            <View ref={ctx.target('amount')} collapsable={false} />
            <Shake shakeKey={bad ? ctx.errN : 0} style={styles.amt}>
              <Text style={text.luAmtCa}>{t.s5.ca}</Text>
              <TextInput
                value={s.amount ? formatAmount(s.amount) : ''}
                onChangeText={(v) => edit({ amount: v.replace(/\D/g, '').replace(/^0+/, '').slice(0, 6) })}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.placeholder}
                accessibilityLabel={hourly ? t.s5.hourlyAria : t.s5.budgetAria}
                style={[text.luAmt, styles.amtIn, bad && styles.amtBad]}
              />
              <Text style={text.luAmtKr}>{hourly ? t.s5.krH : t.s5.kr}</Text>
            </Shake>
            <View style={styles.pos}>{pos ? <StatusTag label={pos.label} tone={pos.ok ? 'ok' : 'warn'} /> : null}</View>
            <View style={styles.ctl}>
              <Pressable accessibilityRole="button" accessibilityLabel={t.s5.lower} onPress={() => setAmt((amt || cfg.def) - cfg.step)} style={({ pressed }) => [styles.rb, pressed && styles.rbPressed]}>
                <Icon name="minus" size={20} color={colors.ink} />
              </Pressable>
              <View style={styles.flex1}>
                <RangeSlider
                  value={Math.max(cfg.min, Math.min(cfg.max, amt || cfg.def))}
                  min={cfg.min}
                  max={cfg.max}
                  step={cfg.step}
                  onChange={(v) => edit({ amount: String(v) })}
                  accessibilityLabel={t.s5.adjust}
                  formatValue={(v) => fmtKr(v)}
                />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={t.s5.higher} onPress={() => setAmt((amt || 0) + cfg.step)} style={({ pressed }) => [styles.rb, pressed && styles.rbPressed]}>
                <Icon name="plus" size={20} color={colors.ink} />
              </Pressable>
            </View>
            <ErrLine ctx={ctx} field="amount" style={styles.errCenter} />
            <View style={styles.usual}>
              <View style={styles.uh}>
                <Text style={text.luUsual}>{hourly ? t.s5.usualHourly : t.s5.usualIn(s.kommune)}</Text>
                <Text style={text.luUsualSub}>{`${formatAmount(String(cfg.low))}–${fmtKr(cfg.high)}${hourly ? '/t' : ''}`}</Text>
              </View>
              <View style={styles.ub} importantForAccessibility="no-hide-descendants">
                <View style={[styles.rg, { left: `${pct(cfg.low)}%`, width: `${Math.max(0, pct(cfg.high) - pct(cfg.low))}%` }]} />
                <View style={[styles.mk, { left: `${pct(amt || cfg.def)}%` }]} />
              </View>
            </View>
          </>
        ) : (
          <>
            <Tile icon="users" size={56} tone="lime" style={styles.center} />
            <Text style={[text.luCalm, styles.calm]}>{t.s5.calm}</Text>
            <Text style={[text.tSmall, styles.mt6, styles.centerTx]}>{t.s5.calmSub}</Text>
            {guess || amt > 0 ? (
              <View style={styles.guess}>
                <Lab label={t.s5.guess} small={t.s5.hidden} style={styles.labGuess} />
                <Input
                  value={s.amount ? formatAmount(s.amount) : ''}
                  onChangeText={(v) => edit({ amount: v.replace(/\D/g, '').replace(/^0+/, '').slice(0, 6) })}
                  keyboardType="number-pad"
                  placeholder="0"
                  suffix={t.s5.kr}
                  accessibilityLabel={t.s5.guess}
                  containerStyle={styles.mt8}
                />
              </View>
            ) : (
              <Button label={t.s5.addGuess} variant="text" block={false} align="center" onPress={() => setGuess(true)} style={styles.mt8} />
            )}
          </>
        )}
      </View>
      <PaymentNote style={styles.mt20} />
    </View>
  );
}

// ------------------------------------------------------------
// 6 · Se over
// ------------------------------------------------------------

export function StepReview({
  ctx,
  me,
  catName,
  photo,
  firstCount,
  sharedStreet,
  onEdit,
}: {
  ctx: StepCtx;
  me: { displayName: string; initials: string; avatarUrl?: string };
  catName: string;
  photo?: string;
  /** faste hjelpere: «Faste hjelpere først» is offered only when there are some */
  firstCount: number;
  /** «Del hjelperen med gata» applies to this category */
  sharedStreet: boolean;
  onEdit: (step: number) => void;
}) {
  const { s, edit, days, editing } = ctx;
  const W = whenParts(s, days);
  const tod = s.tod.map((x) => x.toLowerCase()).join(', ');
  const place = placeLine(s);
  const price = priceShow(s);
  const n = s.photos.length;
  const amt = Number(s.amount) || 0;
  const checks = [1, 2, 3, 4, 5].map((k) => !validateStep(k, s));
  const ok = checks.filter(Boolean).length;
  const values = [
    s.cat ? catName : '',
    shortDesc(s.desc) + (n ? t.s6.photos(n) : ''),
    W.sum,
    place,
    price + (s.priceMode === 'offer' && amt > 0 ? t.s6.guess(fmtKr(amt)) : ''),
  ];
  const showFirst = !editing && !s.urgent && firstCount > 0;
  const showShared = !editing && sharedStreet;
  const intake = [...intakeOf(s).map((r) => `${r.label.replace(/\?$/, '')}: ${r.value}`), ...EQUIPMENT.filter((e) => s.eq[e.id]).map((e) => e.label)].join(' · ');
  const durTxt = hoursLabel(s.hours) + (s.repeat ? ` · ${t.s3.repeatMeta}` : '');
  const whenShort = W.short ? W.short.charAt(0).toUpperCase() + W.short.slice(1) + (tod ? ` · ${tod}` : '') : t.s6.notChosen;
  const tag = <StatusTag label={s.urgent ? t.urgentTag : t.needTag} tone={s.urgent ? 'urgent' : 'need'} />;

  return (
    <View>
      <Text style={[text.h1, styles.h1Review]} accessibilityRole="header">
        {t.s6.title}
      </Text>
      <View style={[styles.full, shadow.sh2]} accessibilityLabel={t.s6.cardAria}>
        <View style={styles.ftop}>
          <PhotoSlot uri={photo} icon={(s.cat ?? 'annet') as CategoryId} width={56} height={56} rounded={radius.tile56} />
          <View style={styles.ftopMid}>
            {tag}
            <Text style={text.tSmall}>{catName}</Text>
          </View>
          <Pill label={t.s6.fresh} tone="accent" />
        </View>
        <Text style={[text.h2, styles.mt16]}>{s.title.trim() || t.s1.untitled}</Text>
        <View style={styles.fmeta}>
          <Meta icon="cal" label={(W.full || t.s6.notChosen) + (tod ? ` · ${tod}` : '')} />
          <Meta icon="pin" label={place} />
          <Meta icon="clock" label={durTxt} />
        </View>
        <View style={styles.fprice}>
          <Text style={text.luFprice}>{price}</Text>
          <Text style={text.tSmall}>{t.s6.priceSub[s.priceMode]}</Text>
        </View>
        <View style={styles.fwho}>
          <Avatar initials={me.initials} uri={me.avatarUrl} size={32} me verified />
          <Text style={[text.luFwho, styles.flex1]}>
            {me.displayName}
            <Text style={styles.muteTx}>{` · ${t.s6.vipps}`}</Text>
          </Text>
        </View>
      </View>
      <View style={styles.seeRow}>
        <Pressable accessibilityRole="button" onPress={() => ctx.setSheet('preview')} hitSlop={6} style={styles.see}>
          <Text style={text.luLabAction}>{t.s6.seeDetail}</Text>
          <Icon name="right" size={16} color={colors.ink} />
        </Pressable>
      </View>

      <ListGroup style={styles.mt6}>
        <View style={styles.ckh}>
          <Text style={text.luCkh} accessibilityRole="header">
            {ok === 5 ? t.s6.ready : t.s6.almost}
          </Text>
          <Text style={text.tSmall}>{t.s6.readyCount(ok)}</Text>
        </View>
        {t.s6.rows.map((k, i) => {
          const good = checks[i];
          return (
            <Pressable key={k} accessibilityRole="button" accessibilityLabel={t.s6.edit(k)} onPress={() => onEdit(i + 1)} style={[styles.r, styles.rLine]}>
              <View style={[styles.tick, !good && styles.tickNo]}>
                <Icon name={good ? 'check' : 'alert'} size={14} color={good ? colors.ink : colors.warnDark} />
              </View>
              <View style={styles.flex1}>
                <Text style={text.luCkK}>{k}</Text>
                <Text style={text.luCkV}>{good ? values[i] : t.s6.missing}</Text>
              </View>
              <Icon name="edit" size={18} color={colors.faint} />
            </Pressable>
          );
        })}
      </ListGroup>

      {showFirst || showShared ? (
        <ListGroup style={styles.mt12}>
          {showFirst ? (
            <SwitchRow title={t.s6.first} sub={t.s6.firstSub} value={!!s.firstToFollowed} onChange={() => edit({ firstToFollowed: !s.firstToFollowed })} />
          ) : null}
          {showShared ? (
            <SwitchRow title={t.s6.shared} sub={t.s6.sharedSub} value={!!s.sharedStreet} onChange={() => edit({ sharedStreet: !s.sharedStreet })} line={showFirst} />
          ) : null}
        </ListGroup>
      ) : null}
      <PaymentNote style={styles.mt18} />

      <Sheet visible={ctx.sheet === 'preview'} onClose={() => ctx.setSheet(null)} headerAction={tag} scroll>
        <Text style={text.h2}>{s.title.trim() || t.s1.untitled}</Text>
        <Text style={[text.tSmall, styles.mt6]}>{catName}</Text>
        <View style={styles.mt14}>
          <KeyValueRow label={t.s6.kvArea} value={place} />
          <KeyValueRow label={t.s6.kvWhen} value={whenShort} />
          <KeyValueRow label={t.s6.kvDuration} value={durTxt} />
          <KeyValueRow label={t.s6.kvPrice} value={price} last />
        </View>
        <Text style={[text.body, styles.mt14]}>{s.desc.trim() || t.s6.noDesc}</Text>
        {intake ? <Text style={[text.tSmall, styles.mt8]}>{intake}</Text> : null}
        <View style={styles.owner}>
          <Avatar initials={me.initials} uri={me.avatarUrl} size={44} me verified />
          <View>
            <Text style={text.title}>{me.displayName}</Text>
            <Text style={text.tSmall}>{t.s6.vipps}</Text>
          </View>
        </View>
      </Sheet>
    </View>
  );
}

function Meta({ icon, label }: { icon: 'cal' | 'pin' | 'clock'; label: string }) {
  return (
    <View style={styles.metaRow}>
      <Icon name={icon} size={17} color={colors.mute} />
      <Text style={[text.luFmeta, styles.flex1]}>{label}</Text>
    </View>
  );
}

/** `button.r[role=switch]` – the whole row is the switch; the toggle is only its look. */
function SwitchRow({ title, sub, value, onChange, line }: { title: string; sub: string; value: boolean; onChange: () => void; line?: boolean }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityHint={sub} accessibilityState={{ checked: value }} onPress={onChange} style={[styles.r, line && styles.rLine]}>
      <View style={styles.flex1}>
        <Text style={text.rowTitle}>{title}</Text>
        <Text style={text.rowSub}>{sub}</Text>
      </View>
      <Toggle value={value} decorative onValueChange={onChange} accessibilityLabel={title} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  h1: { marginTop: 12 },
  h1Review: { marginTop: 16 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt20: { marginTop: 20 },
  mt22: { marginTop: 22 },
  mt24: { marginTop: 24 },
  flex1: { flex: 1, minWidth: 0 },
  muteTx: { color: colors.mute, fontFamily: text.tSmall.fontFamily },
  // 4
  map: { marginTop: 20 },
  locate: { position: 'absolute', top: 12, right: 12 },
  zoneWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  zone: { position: 'absolute', backgroundColor: colors.zoneFill, borderWidth: 1.5, borderColor: colors.zoneLine },
  zoneGhost: { backgroundColor: colors.zoneGhost, borderStyle: 'dashed', borderColor: colors.zoneGhostLine },
  zoneRing: { borderWidth: 2, borderColor: colors.zoneLine },
  zoneOffer: { backgroundColor: colors.zoneOfferFill, borderColor: colors.zoneOfferLine },
  zoneRingOffer: { borderColor: colors.zoneOfferLine },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.ink, borderWidth: 3, borderColor: colors.white },
  zlab: { position: 'absolute', top: '50%', marginTop: 14, backgroundColor: colors.white, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10, overflow: 'hidden' },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, marginHorizontal: 2 },
  srch: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 52, paddingHorizontal: 16, borderRadius: radius.m, backgroundColor: colors.fill, marginTop: 14 },
  areaList: { marginTop: 10, borderWidth: 1, borderColor: colors.line2 },
  lined: { borderWidth: 1, borderColor: colors.line2 },
  r: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 },
  rLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  capMore: { marginTop: 10, marginHorizontal: 2 },
  capOnly: { marginTop: 6, marginHorizontal: 2 },
  labSheet: { marginTop: 18, marginHorizontal: 0 },
  pracInput: { minHeight: 88 },
  // 5
  pbox: { marginTop: 18, paddingTop: 26, paddingHorizontal: 18, paddingBottom: 20, borderRadius: radius.luBox, backgroundColor: colors.white, alignItems: 'stretch' },
  amt: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6, minHeight: 62 },
  amtIn: { minWidth: 40, textAlign: 'center', padding: 0 },
  amtBad: { color: colors.danger },
  pos: { flexDirection: 'row', justifyContent: 'center', marginTop: 10, minHeight: 16 },
  ctl: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20 },
  rb: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  rbPressed: { transform: [{ scale: 0.9 }] },
  errCenter: { marginTop: 10, alignItems: 'center' },
  usual: { marginTop: 20, paddingTop: 18, borderTopWidth: 1, borderTopColor: colors.line2 },
  uh: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  ub: { height: 8, borderRadius: 4, backgroundColor: colors.fill2, marginTop: 12 },
  rg: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4, backgroundColor: colors.lime },
  mk: { position: 'absolute', top: -5, width: 18, height: 18, marginLeft: -9, borderRadius: 9, backgroundColor: colors.ink, borderWidth: 3, borderColor: colors.white },
  center: { alignSelf: 'center' },
  centerTx: { textAlign: 'center' },
  calm: { marginTop: 14, textAlign: 'center' },
  guess: { marginTop: 18 },
  labGuess: { marginTop: 0, marginHorizontal: 2 },
  // 6
  full: { marginTop: 20, padding: 20, borderRadius: radius.luBox, backgroundColor: colors.white },
  ftop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ftopMid: { flex: 1, gap: 4, alignItems: 'flex-start' },
  fmeta: { gap: 8, marginTop: 12 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fprice: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line2 },
  fwho: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  seeRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 2 },
  see: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  ckh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 16, paddingHorizontal: 18, paddingBottom: 6 },
  tick: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  tickNo: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.warn },
  owner: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line2 },
  locBusy: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
});
