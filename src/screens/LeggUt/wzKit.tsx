/**
 * The pieces both Legg ut wizards share in the final 2027 design (design/final-2027/source/Ny-LeggUt.html and
 * the `.wz-*` block of mnx.css): the top bar with «Steg n av 6», the six segments, labels and errors, the
 * category tiles, «Når» options, the day strip, the stepper, toggles, the segmented price type, the amount with
 * its slider and hint, Se over (ready box, card, rows), the full preview sheet, the close sheet, the photo row
 * with its sheet, and «Publiserer …». «Trenger hjelp» (LeggUtWizard) and «Tilbyr hjelp» (OfferWizard) only
 * differ in their state and copy.
 */
import { forwardRef, type ReactNode } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
// the shared Image: cached, and a video in the photo list shows its first frame
import { Image } from '@/components/ui/Image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { colors, hitSlopFor, radius, safeTopExtra, screenPadding, shadow, text, type CategoryId } from '@/theme/theme';
import { Button, Chip, Icon, IconButton, Pill, RangeSlider, Sheet, Spinner, StickyFooter, Toggle, type IconName } from '@/components/ui';

const t = nb.xLeggUt.wz;

/**
 * The top bar and footer sit outside the scroll view, where a tap doesn't close the keyboard by itself: close it
 * first, so the sheet or step the button opens isn't hidden under it (user, TestFlight 2027-01-01).
 */
const withoutKeyboard = (fn: () => void) => () => {
  Keyboard.dismiss();
  fn();
};

// ------------------------------------------------------------
// Top bar, progress and footer
// ------------------------------------------------------------

/** `.wz-hd` + `.wz-pg` – ✕ · title and «Steg n av 6 · Navn» · «Lagre», then six segments. */
export function WzHeader({ title, sub, step, onClose, onSave }: { title: string; sub: string; step: number; onClose: () => void; onSave?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.head, { paddingTop: insets.top + safeTopExtra }]}>
      <View style={styles.hd}>
        <View style={styles.hdSide}>
          <IconButton icon="x" variant="flat" accessibilityLabel={t.close} onPress={withoutKeyboard(onClose)} />
        </View>
        <View style={styles.hdC}>
          {/* the top bar title is the screen's one header; the big h1 below it is a secondary heading */}
          <Text style={text.wzHdT} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          <Text style={text.wzHdS} numberOfLines={1} accessibilityLiveRegion="polite">
            {sub}
          </Text>
        </View>
        <View style={[styles.hdSide, styles.hdRight]}>
          {onSave ? (
            <Pressable accessibilityRole="button" onPress={withoutKeyboard(onSave)} hitSlop={hitSlopFor(48, 40)} style={({ pressed }) => [styles.sv, pressed && styles.pressed]}>
              <Text style={text.wzLink}>{t.save}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={styles.pg} accessibilityRole="progressbar" accessibilityLabel={`Steg ${step} av 6`} accessibilityValue={{ min: 1, max: 6, now: step }}>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <View key={n} style={[styles.pgSeg, n <= step && styles.pgOn]} />
        ))}
      </View>
    </View>
  );
}

/** `.wz-f` – the round-cornered back button (ghost, icon only) and the main button. */
export function WzFooter({ onBack, label, onNext, busy }: { onBack?: () => void; label: string; onNext: () => void; busy?: boolean }) {
  return (
    <StickyFooter style={styles.foot}>
      <View style={styles.footRow}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t.back} onPress={withoutKeyboard(onBack)} style={({ pressed }) => [styles.bk, pressed && styles.pressed]}>
            <Icon name="left" size={18} color={colors.ink} />
          </Pressable>
        ) : null}
        <Button label={label} variant="ink" loading={busy} onPress={withoutKeyboard(onNext)} style={styles.flex} />
      </View>
    </StickyFooter>
  );
}

/** `.wz-b > h1` + `.sub`. */
export function WzTitle({ h1, sub }: { h1: string; sub: string }) {
  return (
    <View>
      <Text style={text.wzH1}>{h1}</Text>
      <Text style={[text.wzSub, styles.sub]}>{sub}</Text>
    </View>
  );
}

/** `.wz-sec` – 24 above each block. `onLayout` lets «Neste» scroll to the first one with an error. */
export function WzSec({ children, style, onY }: { children: ReactNode; style?: StyleProp<ViewStyle>; onY?: (y: number) => void }) {
  return (
    <View style={[styles.sec, style]} onLayout={onY ? (e) => onY(e.nativeEvent.layout.y) : undefined}>
      {children}
    </View>
  );
}

/** `.wz-sec > .xlab` – label left, a small mute note right («4 / 60», «Valgfritt»). */
export function WzLabel({ label, small }: { label: string; small?: string }) {
  return (
    <View style={styles.lab}>
      <Text style={[text.label, styles.flexShrink]}>{label}</Text>
      {small ? <Text style={text.wzLabSmall}>{small}</Text> : null}
    </View>
  );
}

/** `.xerr` – red line with the alert icon under a field. */
export function WzError({ message }: { message: string }) {
  return (
    <View style={styles.err} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icon name="alert" size={14} color={colors.danger} />
      <Text style={[text.wzErr, styles.flexShrink]}>{message}</Text>
    </View>
  );
}

/** `.lu-tip` – a small mute line with an icon (photo privacy, the payment note). */
export function WzTip({ icon, children, style }: { icon: IconName; children: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.tip, style]}>
      <View style={styles.tipIc}><Icon name={icon} size={15} color={colors.mute} /></View>
      <Text style={[text.wzTip, styles.flexShrink]}>{children}</Text>
    </View>
  );
}

/** `.wz-chips` – wrapping chips. */
export function ChipWrap({ children, label, style }: { children: ReactNode; label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.chips, style]} accessibilityLabel={label}>
      {children}
    </View>
  );
}

/** One `.xchip` in a wrap; `check` puts the 14 px tick before the label when chosen (Praktisk, Områder). */
export function WzChip({ label, on, onPress, check, role = 'button' }: { label: string; on: boolean; onPress: () => void; check?: boolean; role?: 'button' | 'radio' }) {
  return <Chip label={label} selected={on} onPress={onPress} icon={check && on ? 'check' : undefined} role={role} />;
}

// ------------------------------------------------------------
// 1 · Kategori
// ------------------------------------------------------------

export type CatItem = { id: CategoryId; label: string };

/**
 * 'Flytting/bæring' -> 'Flytting/\u200Bbæring'. A tile too narrow for the whole name (small phone, large text) then
 * wraps after the slash instead of breaking the word («Flytting/bæri» + «ng»). Where it fits, nothing changes.
 */
export const softBreakAfterSlash = (label: string) => label.replace(/\//g, '/\u200B');

/** `.wz-cat` – two columns of tiles: the icon at the top, the name at the bottom, a tick when chosen. */
export function CatGrid({ items, value, onPick }: { items: CatItem[]; value: CategoryId | null; onPick: (c: CategoryId) => void }) {
  return (
    <View style={styles.cat} accessibilityRole="radiogroup">
      {items.map((c) => {
        const on = value === c.id;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="radio"
            accessibilityLabel={c.label}
            accessibilityState={{ checked: on }}
            onPress={() => onPick(c.id)}
            style={({ pressed }) => [styles.catT, on && styles.catOn, pressed && styles.pressedTile]}
          >
            <Icon name={c.id} size={26} color={colors.ink} />
            <Text style={text.wzCat} numberOfLines={2} maxFontSizeMultiplier={1.3}>
              {softBreakAfterSlash(c.label)}
            </Text>
            {on ? (
              <View style={styles.ck}>
                <Icon name="check" size={12} color={colors.lime} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** `.lu-all` – the other categories (and search hits) as rows with a hairline, bold and ticked when chosen. */
export function CatRows({ items, value, onPick }: { items: CatItem[]; value: CategoryId | null; onPick: (c: CategoryId) => void }) {
  return (
    <View style={styles.all} accessibilityRole="radiogroup">
      {items.map((c) => {
        const on = value === c.id;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="radio"
            accessibilityLabel={c.label}
            accessibilityState={{ checked: on }}
            onPress={() => onPick(c.id)}
            style={({ pressed }) => [styles.allR, pressed && styles.pressed]}
          >
            <Icon name={c.id} size={22} color={colors.ink} />
            <Text style={[on ? text.wzAllOn : text.wzAll, styles.flexShrink]}>{c.label}</Text>
            {on ? <View style={styles.allCk}><Icon name="check" size={18} color={colors.ink} /></View> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** `.lu-more` – «Alle 23 kategorier ⌄» / «Vis færre ⌃». */
export function MoreButton({ label, open, onPress }: { label: string; open: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => [styles.more, pressed && styles.pressedTile]}
    >
      <Text style={text.wzMore}>{label}</Text>
      <Icon name={open ? 'up' : 'down'} size={16} color={colors.ink} />
    </Pressable>
  );
}

/** The `.xin` search field with the «Søk» key (change log: Legg ut «Søk etter kategori»). */
export function CatSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={t.search}
      placeholderTextColor={colors.placeholder}
      accessibilityLabel={t.search}
      returnKeyType="search"
      clearButtonMode="never"
      autoCorrect={false}
      autoComplete="off"
      style={[text.input, styles.srch]}
    />
  );
}

// ------------------------------------------------------------
// Fields
// ------------------------------------------------------------

/** `.xin` (and `textarea.xin`) with the 1.5 red ring when it has an error. */
export const WzInput = forwardRef<TextInput, React.ComponentProps<typeof TextInput> & { bad?: boolean; rows?: number }>(function WzInput(
  { bad, rows, style, ...rest },
  ref,
) {
  const multi = !!rows;
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={colors.placeholder}
      multiline={multi}
      textAlignVertical={multi ? 'top' : 'center'}
      style={[text.input, styles.in, multi && { minHeight: rows * 24 + 28, paddingTop: 14, paddingBottom: 14 }, bad && styles.inBad, style]}
      {...rest}
    />
  );
});

// ------------------------------------------------------------
// 3 · Når
// ------------------------------------------------------------

/** `.lu-opt` – icon tile, title + sub, radio; warm with a 2 px ink ring when chosen. */
export function WhenOption({ icon, title, sub, on, onPress, disabled }: { icon: IconName; title: string; sub: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${title}, ${sub}`}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.opt, on && styles.optOn, disabled && styles.off, pressed && styles.pressedTile]}
    >
      <View style={[styles.optIc, on && styles.optIcOn]}>
        <Icon name={icon} size={20} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={text.wzOptB}>{title}</Text>
        <Text style={[text.wzOptS, styles.mt2]}>{sub}</Text>
      </View>
      <View style={[styles.rd, on && styles.rdOn]} />
    </Pressable>
  );
}

export type DayCell = { key: string; top: string; n: string; label: string };

/** `.wz-days` – 58 × 70 day cells in a row that scrolls to the screen edges. */
export function DayStrip({ days, value, onPick, label }: { days: DayCell[]; value: string | null; onPick: (key: string) => void; label: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.days} contentContainerStyle={styles.daysIn} accessibilityLabel={label}>
      {days.map((d) => {
        const on = value === d.key;
        return (
          <Pressable
            key={d.key}
            accessibilityRole="button"
            accessibilityLabel={d.label}
            accessibilityState={{ selected: on }}
            onPress={() => onPick(d.key)}
            style={({ pressed }) => [styles.day, on && styles.dayOn, pressed && styles.pressedTile]}
          >
            <Text style={[text.wzDayW, on && styles.limeTx]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {d.top}
            </Text>
            <Text style={[text.wzDayN, on && styles.whiteTx]} maxFontSizeMultiplier={1.2}>
              {d.n}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** `.wz-step` – − value + in one 52 px ringed box; a button fades when it can't go further. */
export function Stepper({ value, onMinus, onPlus, minDisabled, maxDisabled, minusLabel, plusLabel }: {
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  minDisabled: boolean;
  maxDisabled: boolean;
  minusLabel: string;
  plusLabel: string;
}) {
  return (
    <View style={styles.stp}>
      <Pressable accessibilityRole="button" accessibilityLabel={minusLabel} accessibilityState={{ disabled: minDisabled }} disabled={minDisabled} onPress={onMinus} style={[styles.stpB, minDisabled && styles.dim]}>
        <Icon name="minus" size={18} color={colors.ink} />
      </Pressable>
      <Text style={[text.wzStepV, styles.stpV]}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={plusLabel} accessibilityState={{ disabled: maxDisabled }} disabled={maxDisabled} onPress={onPlus} style={[styles.stpB, maxDisabled && styles.dim]}>
        <Icon name="plus" size={18} color={colors.ink} />
      </Pressable>
    </View>
  );
}

/** `.lu-tg` – title + sub on the left, the switch on the right. */
export function ToggleRow({ title, sub, value, onChange, a11y }: { title: string; sub: string; value: boolean; onChange: (v: boolean) => void; a11y?: string }) {
  return (
    <View style={styles.tg}>
      <View style={styles.flex}>
        <Text style={text.wzTgB}>{title}</Text>
        <Text style={[text.wzHintS, styles.mt2]}>{sub}</Text>
      </View>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={a11y ?? title} />
    </View>
  );
}

/** `.wz-seg` – equal buttons on a grey track, the chosen one white and lifted. */
export function SegBar<T extends string>({ options, value, onChange, label, radio = false }: {
  options: readonly (readonly [T, string])[];
  value: T | null;
  onChange: (v: T) => void;
  label?: string;
  radio?: boolean;
}) {
  return (
    <View style={styles.seg} accessibilityRole={radio ? 'radiogroup' : undefined} accessibilityLabel={label}>
      {options.map(([v, l]) => {
        const on = value === v;
        return (
          <Pressable
            key={v}
            accessibilityRole={radio ? 'radio' : 'button'}
            accessibilityState={radio ? { checked: on } : { selected: on }}
            onPress={() => onChange(v)}
            style={[styles.segB, on && [styles.segOn, shadow.stepBtn]]}
          >
            <Text style={[text.wzSeg, on && styles.inkTx]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {l}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------------
// 5 · Pris
// ------------------------------------------------------------

export type PriceHint = { tone: 'none' | 'low' | 'high' | 'ok'; title: string; sub: string };

/** `.wz-amt` + `.wz-rng` + `.wz-hint` – the big amount with its unit, the slider, and how it compares. */
export const AmountBox = forwardRef<
  TextInput,
  { label: string; unit: string; value: string; onChange: (v: string) => void; bad: boolean; max: number; step: number; hint: PriceHint; error?: string }
>(function AmountBox({ label, unit, value, onChange, bad, max, step, hint, error }, ref) {
  const n = Number(value) || 0;
  const dot = { none: colors.ringInput, low: colors.warn, high: colors.blue, ok: colors.ok }[hint.tone];
  return (
    <View>
      <View>
        <TextInput
          ref={ref}
          value={value}
          onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, 5))}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="0"
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={label}
          style={[text.wzAmt, styles.in, styles.amt, bad && styles.inBad]}
        />
        <Text style={[text.wzAmtU, styles.amtU]}>
          {unit}
        </Text>
      </View>
      <View style={styles.rng}>
        <RangeSlider value={Math.min(n, max)} min={0} max={max} step={step} onChange={(v) => onChange(String(v))} accessibilityLabel={t.adjust} />
      </View>
      {error ? <WzError message={error} /> : null}
      <View style={styles.hint}>
        <View style={[styles.hintD, { backgroundColor: dot }]} />
        <View style={styles.flex}>
          <Text style={text.wzHintB}>{hint.title}</Text>
          <Text style={[text.wzHintS, styles.mt2]}>{hint.sub}</Text>
        </View>
      </View>
    </View>
  );
});

/** `.xnote` used inside a section: the info icon and a mute line (no top rule here). */
export function InfoNote({ children }: { children: string }) {
  return (
    <View style={styles.note}>
      <View style={styles.tipIc}><Icon name="info" size={16} color={colors.mute} /></View>
      <Text style={[text.payNote, styles.flexShrink]}>{children}</Text>
    </View>
  );
}

// ------------------------------------------------------------
// 6 · Se over
// ------------------------------------------------------------

/** `.wz-ready` – lime «Klar til publisering», or warm «Mangler 2 ting». */
export function ReadyBox({ ok, title, sub }: { ok: boolean; title: string; sub: string }) {
  return (
    <View style={[styles.ready, !ok && styles.readyNo]} accessibilityRole="summary">
      <View style={styles.readyIc}>
        <Icon name={ok ? 'check' : 'alert'} size={20} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={text.wzTgB}>{title}</Text>
        <Text style={[text.wzReadyS, styles.mt2]}>{sub}</Text>
      </View>
    </View>
  );
}

/** `.wz-prev` – the card as naboene see it: photo (or the category icon on warm), title, meta, price. */
export function PrevCard({ photo, icon, title, meta, price }: { photo?: string; icon: IconName; title: string; meta: string; price: string }) {
  return (
    <View style={styles.prev} accessible accessibilityLabel={`${title}, ${meta}, ${price}`}>
      <View style={styles.prevPh}>{photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} /> : <Icon name={icon} size={28} color={colors.mute} />}</View>
      <View style={styles.prevTx}>
        <Text style={text.wzPrevB} numberOfLines={2}>
          {title}
        </Text>
        <Text style={text.wzPrevS} numberOfLines={2}>
          {meta}
        </Text>
        <Text style={[text.wzPrevP, styles.prevPr]} numberOfLines={1}>
          {price}
        </Text>
      </View>
    </View>
  );
}

export type SumRow = { label: string; value: string; onPress: () => void };

/** `.wz-row` – label, value (red «Mangler – trykk for å fylle inn» when empty) and «Endre» / «Fyll inn». */
export function SumRows({ rows }: { rows: SumRow[] }) {
  return (
    <View>
      {rows.map((r) => {
        const has = !!r.value;
        return (
          <View key={r.label} style={styles.row}>
            <View style={styles.flex}>
              <Text style={text.wzRowL}>{r.label}</Text>
              <Text style={[has ? text.wzRowV : text.wzRowMiss, styles.mt3]}>{has ? r.value : t.miss}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t.rowA11y(has, r.label)} onPress={r.onPress} hitSlop={hitSlopFor(50, 36)} style={({ pressed }) => [styles.rowBtn, pressed && styles.pressed]}>
              <Text style={text.wzLink}>{has ? t.edit : t.fill}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/** `.xsheet.full` «Forhåndsvisning» – the whole post as it will read (`.lu-dp`), «Ser bra ut» to close. */
export function PreviewSheet({ visible, onClose, photo, icon, title, meta, desc, tags, priceLabel, price }: {
  visible: boolean;
  onClose: () => void;
  photo?: string;
  icon: IconName;
  title: string;
  meta: string;
  desc: string;
  tags: string[];
  priceLabel: string;
  price: string;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={t.preview} scroll heightRatio={0.88} footer={<Button label={t.looksGood} variant="ink" onPress={onClose} />}>
      <View style={styles.dpG}>{photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} /> : <Icon name={icon} size={40} color={colors.mute} />}</View>
      <Text style={[text.wzDpH, styles.dpH]}>{title}</Text>
      <Text style={text.wzDpM}>{meta}</Text>
      <Text style={[text.wzDpP, styles.dpP]}>{desc}</Text>
      {tags.length ? (
        <View style={styles.dpTags}>
          {tags.map((x) => (
            <Pill key={x} label={x} tone="sand" />
          ))}
        </View>
      ) : null}
      <View style={styles.dpPr}>
        <Text style={text.wzDpPr}>{priceLabel}</Text>
        <Text style={text.wzDpPrB}>{price}</Text>
      </View>
    </Sheet>
  );
}

/** The ✕ asks first: «Lagre utkast» (new posts), the red «Forkast», and «Fortsett» (a confirm sheet, no ✕). */
export function CloseSheet({ visible, onClose, title, body, onSave, discardLabel, onDiscard }: {
  visible: boolean;
  onClose: () => void;
  title: string;
  body: string;
  onSave?: () => void;
  discardLabel: string;
  onDiscard: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} kind="menu" title={title}>
      <Text style={[text.wzSub, styles.closeBody]}>{body}</Text>
      <View style={styles.closeBtns}>
        {onSave ? <Button label={t.saveDraft} variant="ink" onPress={onSave} /> : null}
        <Button label={discardLabel} variant="danger" onPress={onDiscard} />
        <Button label={t.keep} variant="outline" onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** `.lu-busy` – «Publiserer …» / «Lagrer …» over the whole wizard while it is sent. */
export function BusyOverlay({ label }: { label: string }) {
  return (
    <View style={styles.busy} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite">
      <Spinner size={40} />
      <Text style={text.wzBusy}>{label}</Text>
    </View>
  );
}

// ------------------------------------------------------------
// Photos
// ------------------------------------------------------------

export const MAX_PHOTOS = 6;

/** `.wz-ph` – «Legg til» on warm, then 96 px photos; the first is «Forside». */
export function PhotoRow({ photos, uploading, onAdd, onOpen }: { photos: string[]; uploading: boolean; onAdd: () => void; onOpen: (i: number) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.ph} contentContainerStyle={styles.phIn}>
      {photos.length < MAX_PHOTOS ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t.addPhotoA11y} disabled={uploading} onPress={onAdd} style={({ pressed }) => [styles.phT, styles.phAdd, pressed && styles.pressedTile]}>
          {uploading ? <Spinner size={22} /> : <Icon name="camera" size={22} color={colors.ink} />}
          <Text style={text.wzPhAdd}>{t.addPhoto}</Text>
        </Pressable>
      ) : null}
      {photos.map((uri, i) => (
        <Pressable key={uri} accessibilityRole="button" accessibilityLabel={t.photoA11y(i + 1, i === 0)} onPress={() => onOpen(i)} style={[styles.phT, styles.phIm]}>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} />
          {i === 0 ? (
            <View style={styles.cv}>
              <Text style={text.wzCov}>{t.cover}</Text>
            </View>
          ) : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}

/**
 * «Bilde 2 av 3» – the photo large, «Bruk som forside», «Skjul deler av bildet» (the blur editor where the phone
 * has one) and the red «Fjern bilde».
 */
export function PhotoSheet({ photos, index, onClose, onCover, onBlur, onRemove }: {
  photos: string[];
  index: number | null;
  onClose: () => void;
  onCover: (i: number) => void;
  /** null where blurring isn't available (web) */
  onBlur: ((i: number) => void) | null;
  onRemove: (i: number) => void;
}) {
  const open = index != null && index >= 0 && index < photos.length;
  const i = open ? index : 0;
  const cover = i === 0;
  return (
    <Sheet visible={open} onClose={onClose} kind="menu" title={open ? t.photoH(i + 1, photos.length) : ''}>
      {open ? (
        <>
          <View style={styles.pv}>
            <Image source={{ uri: photos[i] }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          </View>
          <OptRow icon="star" title={cover ? t.isCover : t.makeCover} disabled={cover} onPress={() => onCover(i)} />
          {onBlur ? <OptRow icon="eye" title={t.blur} sub={t.blurSub} onPress={() => onBlur(i)} /> : null}
          <OptRow icon="trash" title={t.removePhoto} danger last onPress={() => onRemove(i)} />
        </>
      ) : null}
    </Sheet>
  );
}

/** `.xopt` with a disabled state («Dette er forsiden»). */
function OptRow({ icon, title, sub, onPress, danger, disabled, last }: { icon: IconName; title: string; sub?: string; onPress: () => void; danger?: boolean; disabled?: boolean; last?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.xopt, !last && styles.xoptLine, disabled && styles.dim, pressed && styles.pressed]}
    >
      <View style={[styles.xoptIc, danger && styles.xoptIcDng]}>
        <Icon name={icon} size={20} color={danger ? colors.danger : colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={[text.wzOptB, danger && styles.dangerTx]}>{title}</Text>
        {sub ? <Text style={[text.meta, styles.mt2]}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

// ------------------------------------------------------------
// 4 · Hvor – the drawn approximate-area map
// ------------------------------------------------------------

/** `.wz-map` – drawn land, a lake, two roads, the approximate circle and the area's name in an ink pill. */
export function DrawnMap({ name, a11y }: { name: string; a11y: string }) {
  return (
    <View style={styles.map} accessible accessibilityRole="image" accessibilityLabel={a11y}>
      <View style={styles.lake} />
      <View style={[styles.road, styles.roadH]} />
      <View style={[styles.road, styles.roadV]} />
      <View style={styles.zone} />
      <View style={styles.nmWrap}>
        <Text style={[text.wzMapNm, styles.nm]} numberOfLines={1}>
          {name}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  flexShrink: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  pressedTile: { transform: [{ scale: 0.98 }] },
  dim: { opacity: 0.3 },
  off: { opacity: 0.5 },
  mt2: { marginTop: 2 },
  mt3: { marginTop: 3 },
  limeTx: { color: colors.lime },
  whiteTx: { color: colors.white },
  inkTx: { color: colors.ink },
  dangerTx: { color: colors.danger },
  // top bar: grid 48 · 1fr · auto, height 56, padding 0 8
  head: { backgroundColor: colors.wizardHeaderBg },
  hd: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 8, gap: 4 },
  hdSide: { width: 64, justifyContent: 'center' },
  hdRight: { alignItems: 'flex-end' },
  hdC: { flex: 1, minWidth: 0, alignItems: 'center', gap: 1 },
  sv: { minHeight: 40, paddingHorizontal: 12, justifyContent: 'center' },
  pg: { flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingBottom: 4 },
  pgSeg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  pgOn: { backgroundColor: colors.ink },
  foot: { paddingHorizontal: 16 },
  footRow: { flexDirection: 'row', gap: 8 },
  // `.wz-f .bk` – an icon-only `.xbtn.ghost`: 50 high, padding 0 18, radius 12, 1 px ink ring
  bk: { minHeight: 50, paddingHorizontal: 18, borderRadius: radius.button, borderWidth: 1, borderColor: colors.ink, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  sub: { marginTop: 6 },
  sec: { marginTop: 24 },
  lab: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  err: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 10 },
  tipIc: { marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // `.wz-cat` – 2 columns, gap 10; a tile is 96 high, padding 14, radius 20, 1 px #DCDDE3
  cat: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  catT: {
    width: '48.5%',
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 96,
    padding: 14,
    gap: 14,
    borderRadius: radius.card,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.ringIb,
    justifyContent: 'space-between',
  },
  catOn: { borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.warm, padding: 13 },
  ck: { position: 'absolute', right: 10, top: 10, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  all: { marginTop: 8 },
  allR: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 2, borderBottomWidth: 1, borderBottomColor: colors.line2, minHeight: 48 },
  allCk: { marginLeft: 'auto' },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, marginTop: 12, borderRadius: 14, backgroundColor: colors.line2 },
  srch: { minHeight: 52, borderRadius: radius.input, paddingHorizontal: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringInput },
  in: { minHeight: 52, borderRadius: radius.input, paddingHorizontal: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringInput },
  inBad: { borderWidth: 1.5, borderColor: colors.danger },
  // `.lu-opt`
  opt: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginBottom: 10, borderRadius: radius.m, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringIb },
  optOn: { borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.warm, padding: 13 },
  optIc: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  optIcOn: { backgroundColor: colors.white },
  rd: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.ringInput },
  rdOn: { borderWidth: 7, borderColor: colors.ink },
  days: { marginHorizontal: -screenPadding, flexGrow: 0 },
  daysIn: { flexDirection: 'row', gap: 8, paddingHorizontal: screenPadding, paddingVertical: 2 },
  day: { width: 58, minHeight: 70, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringIb, alignItems: 'center', justifyContent: 'center', gap: 4 },
  dayOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  stp: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 52, borderRadius: radius.input, borderWidth: 1, borderColor: colors.ringInput },
  stpB: { width: 52, height: 50, alignItems: 'center', justifyContent: 'center' },
  stpV: { minWidth: 72 },
  tg: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  seg: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: colors.line2 },
  segB: { flex: 1, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segOn: { backgroundColor: colors.white },
  amt: { minHeight: 64, paddingRight: 56 },
  amtU: { position: 'absolute', right: 18, top: 24, pointerEvents: 'none' },
  rng: { marginTop: 14 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.warm },
  hintD: { width: 10, height: 10, borderRadius: 5 },
  note: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  ready: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.m, backgroundColor: colors.limeT },
  readyNo: { backgroundColor: colors.warnT },
  readyIc: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  prev: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.ringIb },
  prevPh: { width: 88, height: 88, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  prevTx: { flex: 1, minWidth: 0, gap: 4 },
  prevPr: { marginTop: 'auto' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  rowBtn: { paddingVertical: 10, paddingLeft: 8 },
  dpG: { height: 220, borderRadius: radius.m, overflow: 'hidden', backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  dpH: { marginTop: 16, marginBottom: 4 },
  dpP: { marginTop: 14 },
  dpTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  dpPr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.m, backgroundColor: colors.warm },
  closeBody: { marginBottom: 16 },
  closeBtns: { gap: 8 },
  busy: { ...StyleSheet.absoluteFill, zIndex: 60, backgroundColor: colors.wzBusyBg, alignItems: 'center', justifyContent: 'center', gap: 14 },
  ph: { marginHorizontal: -screenPadding, flexGrow: 0 },
  phIn: { flexDirection: 'row', gap: 10, paddingHorizontal: screenPadding, paddingVertical: 2 },
  phT: { width: 96, height: 96, borderRadius: 14, overflow: 'hidden' },
  phAdd: { backgroundColor: colors.warm, borderWidth: 1.5, borderColor: colors.sand, alignItems: 'center', justifyContent: 'center', gap: 6 },
  phIm: { backgroundColor: colors.warm },
  cv: { position: 'absolute', left: 6, bottom: 6, minHeight: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: colors.ink, justifyContent: 'center' },
  pv: { height: 300, borderRadius: radius.m, overflow: 'hidden', backgroundColor: colors.warm, marginBottom: 6 },
  xopt: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 2, minHeight: 44 },
  xoptLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  xoptIc: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  xoptIcDng: { backgroundColor: colors.dangerT },
  // `.wz-map` 170 high, radius 18
  map: { height: 170, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.wzMapLand },
  lake: { position: 'absolute', left: -40, top: 70, width: 160, height: 220, borderRadius: 110, backgroundColor: colors.wzMapLake, transform: [{ rotate: '-18deg' }] },
  road: { position: 'absolute', backgroundColor: colors.white },
  roadH: { left: -20, right: -20, top: 64, height: 6, transform: [{ rotate: '-6deg' }] },
  roadV: { top: -20, bottom: -20, left: 230, width: 6, transform: [{ rotate: '10deg' }] },
  zone: { position: 'absolute', left: '50%', top: '50%', width: 120, height: 120, marginLeft: -60, marginTop: -60, borderRadius: 60, backgroundColor: colors.wzMapZone, borderWidth: 2, borderColor: colors.wzMapZoneRing },
  nmWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  nm: { minHeight: 32, lineHeight: 32, paddingHorizontal: 12, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.ink, maxWidth: '80%' },
});

