/**
 * «Selges» (0191): the fields a seller fills in, and the block that shows a sale on an oppslag – the price (or
 * «Gis bort»), condition, pickup, what kind of thing, «Solgt», the payment note, and «Send melding» / «Merk som
 * solgt». Used by both writing sheets (Fellesskap and Oppslagstavla), the cards and the oppslag page.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import nb from '@/i18n/nb';
import type { NoticeboardPost, SaleCategory, SaleCondition, SaleDelivery, SaleDetails } from '@/domain/types';
import { colors, fonts, radius, MIN_TOUCH } from '@/theme/theme';
import { Button, ErrorText, Icon, OptionRow, Pill, PaymentNote, Sheet, Toggle } from '@/components/ui';
import { useSetNoticeSold, useStartNoticeChat } from '@/api/queries';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';

const t = nb.xFelles.sale;

/** More than neighbours sell things for; the database stops at 10 million (0191). */
export const SALE_PRICE_MAX = 10_000_000;
const CONDITIONS: SaleCondition[] = ['NEW', 'LIKE_NEW', 'GOOD', 'USED', 'NEEDS_FIX'];
const CATEGORIES: SaleCategory[] = ['FURNITURE', 'CLOTHES', 'ELECTRONICS', 'SPORT', 'KIDS', 'HOME', 'GARDEN', 'TOOLS', 'VEHICLE', 'OTHER'];
const DELIVERIES: SaleDelivery[] = ['PICKUP', 'DELIVERY', 'BOTH'];

/** What the form holds while typing: the price stays text until it is published. */
export type SaleDraft = {
  price: string;
  free: boolean;
  negotiable: boolean;
  condition?: SaleCondition;
  category?: SaleCategory;
  delivery?: SaleDelivery;
};

export const emptySaleDraft = (): SaleDraft => ({ price: '', free: false, negotiable: false, delivery: 'PICKUP' });

export const draftFromSale = (s: SaleDetails): SaleDraft => ({
  price: s.price != null ? String(s.price) : '',
  free: s.free,
  negotiable: s.negotiable,
  condition: s.condition,
  category: s.category,
  delivery: s.delivery,
});

/** The draft as saved, or null while it has neither a price nor «Gis bort». '2 500' -> 2500. */
export function saleFromDraft(d: SaleDraft): SaleDetails | null {
  const price = Number(d.price.replace(/\D/g, ''));
  if (!d.free && (!d.price.trim() || !Number.isFinite(price) || price > SALE_PRICE_MAX)) return null;
  return {
    price: d.free ? undefined : price,
    free: d.free,
    negotiable: !d.free && d.negotiable,
    condition: d.condition,
    category: d.category,
    delivery: d.delivery,
  };
}

/** 2500 -> '2 500 kr'; a free thing -> 'Gis bort'. */
export function salePriceText(s: SaleDetails): string {
  if (s.free || s.price == null) return t.freeText;
  return t.priceText(s.price.toLocaleString('nb-NO'));
}

/** «Pent brukt · Hentes · Møbler» – the short facts under the price. */
export function saleFacts(s: SaleDetails): string {
  return [s.condition ? t.conditions[s.condition] : null, s.delivery ? t.deliveries[s.delivery] : null, s.category ? t.categories[s.category] : null]
    .filter(Boolean)
    .join(' · ');
}

// ------------------------------------------------------------
// The fields in the writing sheets
// ------------------------------------------------------------

export function SaleFields({ value, onChange, showError, shakeKey }: { value: SaleDraft; onChange: (d: SaleDraft) => void; showError: boolean; shakeKey?: number }) {
  const set = (patch: Partial<SaleDraft>) => onChange({ ...value, ...patch });
  const priceBad = showError && !saleFromDraft(value);
  return (
    <View style={styles.fields} testID="sale-fields">
      <Text style={styles.label}>{t.price}</Text>
      <View style={[styles.priceRow, value.free && styles.off, priceBad && styles.bad]}>
        <TextInput
          value={value.free ? '' : value.price}
          // digits only, grouped as you type: '2500' -> '2 500'
          onChangeText={(v) => {
            const digits = v.replace(/\D/g, '').slice(0, 8);
            set({ price: digits ? Number(digits).toLocaleString('nb-NO') : '' });
          }}
          editable={!value.free}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder={value.free ? t.freeText : t.pricePh}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={t.price}
          style={styles.priceInput}
          testID="sale-price"
        />
        <Text style={styles.kr}>{t.kr}</Text>
      </View>
      {priceBad ? <ErrorText shakeKey={shakeKey}>{t.priceErr}</ErrorText> : null}
      <ToggleLine label={t.free} value={value.free} onChange={(v) => set({ free: v, negotiable: v ? false : value.negotiable })} testID="sale-free" />
      {value.free ? null : <ToggleLine label={t.negotiable} value={value.negotiable} onChange={(v) => set({ negotiable: v })} testID="sale-negotiable" />}

      <ChoiceGroup label={t.condition} small={t.optional} options={CONDITIONS} names={t.conditions} value={value.condition} onPick={(c) => set({ condition: c })} id="sale-condition" />
      <ChoiceGroup label={t.delivery} options={DELIVERIES} names={t.deliveries} value={value.delivery} onPick={(d) => set({ delivery: d })} id="sale-delivery" />
      <ChoiceGroup label={t.category} small={t.optional} options={CATEGORIES} names={t.categories} value={value.category} onPick={(c) => set({ category: c })} id="sale-category" />
    </View>
  );
}

function ToggleLine({ label, value, onChange, testID }: { label: string; value: boolean; onChange: (v: boolean) => void; testID: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label} onPress={() => onChange(!value)} style={styles.toggle} testID={testID}>
      <Text style={styles.toggleText}>{label}</Text>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={label} decorative />
    </Pressable>
  );
}

/**
 * A select field, shaped like the price field: the choice (or «Velg …») with ⌄; a tap opens the choices in a
 * sheet, with «Ikke valgt» first when the field is optional (TestFlight, 2027-01-01: chips took half the form).
 */
function ChoiceGroup<K extends string>({ label, small, options, names, value, onPick, id }: {
  label: string;
  small?: string;
  options: K[];
  names: Record<K, string>;
  value?: K;
  onPick: (k: K | undefined) => void;
  id: string;
}) {
  const [open, setOpen] = useState(false);
  const pick = (k: K | undefined) => {
    onPick(k);
    setOpen(false);
  };
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <Text style={styles.label}>{label}</Text>
        {small ? <Text style={styles.small}>{small}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? names[value] : t.choose}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.select, pressed && styles.selectPressed]}
        testID={id}
      >
        <Text style={[styles.selectText, !value && styles.selectPh]} numberOfLines={1}>
          {value ? names[value] : t.choose}
        </Text>
        <Icon name="down" size={18} color={colors.mute} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} kind="menu" title={label} scroll testID={`${id}-sheet`}>
        {small ? <OptionRow title={t.notChosen} selected={!value} onPress={() => pick(undefined)} testID={`${id}-none`} /> : null}
        {options.map((k, i) => (
          <OptionRow key={k} title={names[k]} selected={value === k} onPress={() => pick(k)} last={i === options.length - 1} testID={`${id}-${k}`} />
        ))}
      </Sheet>
    </View>
  );
}

// ------------------------------------------------------------
// The block on an oppslag
// ------------------------------------------------------------

export function SaleBlock({ post, mine, busy, onMessage, onToggleSold, style }: {
  post: NoticeboardPost;
  mine: boolean;
  busy?: boolean;
  /** «Send melding» – someone else's sale that is not sold */
  onMessage?: () => void;
  /** «Merk som solgt» / «Ikke solgt likevel» – my own sale */
  onToggleSold?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const sale = post.sale;
  if (!sale) return null;
  const sold = !!post.soldAt;
  const facts = saleFacts(sale);
  return (
    <View style={[styles.block, style]} testID={`sale-${post.id}`}>
      <View style={styles.priceLine}>
        <Text style={[styles.priceBig, sold && styles.priceSold]} accessibilityLabel={sold ? `${salePriceText(sale)}, ${t.sold}` : undefined}>
          {salePriceText(sale)}
        </Text>
        {sold ? <Pill label={t.sold} tone="ink" testID={`sale-sold-${post.id}`} /> : sale.negotiable ? <Text style={styles.neg}>{t.negotiableText}</Text> : null}
      </View>
      {facts ? <Text style={styles.facts}>{facts}</Text> : null}
      {/* product rule 4: the whole note next to every price */}
      {sale.free ? null : <PaymentNote style={styles.pay} />}
      {mine ? (
        onToggleSold ? (
          <Button label={sold ? t.unmarkSold : t.markSold} variant="fill" size="sm" block={false} loading={busy} onPress={onToggleSold} style={styles.act} testID={`sale-toggle-${post.id}`} />
        ) : null
      ) : sold ? (
        <Text style={styles.soldNote}>{t.soldNote}</Text>
      ) : onMessage ? (
        <Button label={t.message} icon="msg" variant="ink" size="sm" block={false} loading={busy} onPress={onMessage} style={styles.act} testID={`sale-message-${post.id}`} />
      ) : null}
    </View>
  );
}

/** The sale block with its actions wired: «Send melding» opens the chat with the seller, the seller marks it sold. */
export function PostSale({ post, meId, style }: { post: NoticeboardPost; meId: string; style?: StyleProp<ViewStyle> }) {
  const chat = useStartNoticeChat();
  const sold = useSetNoticeSold();
  if (!post.sale) return null;
  const mine = post.authorProfileId === meId;
  return (
    <SaleBlock
      post={post}
      mine={mine}
      busy={chat.isPending || sold.isPending}
      style={style}
      onMessage={() =>
        chat.mutate(post.id, {
          onSuccess: (id) => safePush(`/chat/${id}`),
          onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
        })
      }
      onToggleSold={() =>
        sold.mutate(
          { id: post.id, sold: !post.soldAt },
          {
            onSuccess: (p) => {
              haptics.success();
              toast.success(p.soldAt ? t.soldToast : t.unsoldToast, { icon: 'check' });
            },
            onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
          },
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  fields: { marginTop: 18, gap: 10 },
  label: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 12.5, color: colors.mute },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: MIN_TOUCH + 4, paddingHorizontal: 14, borderRadius: radius.input, borderWidth: 1, borderColor: colors.ringIb, backgroundColor: colors.white },
  off: { backgroundColor: colors.line2 },
  bad: { borderColor: colors.danger },
  priceInput: { flex: 1, minWidth: 0, paddingVertical: 10, fontFamily: fonts.bodySemi, fontSize: 18, color: colors.ink },
  kr: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.mute },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: MIN_TOUCH },
  toggleText: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  group: { marginTop: 6, gap: 8 },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: MIN_TOUCH + 4, paddingHorizontal: 14, borderRadius: radius.input, borderWidth: 1, borderColor: colors.ringIb, backgroundColor: colors.white },
  selectPressed: { backgroundColor: colors.line2 },
  selectText: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.ink },
  selectPh: { color: colors.placeholder },
  block: { marginTop: 12, padding: 14, gap: 6, borderRadius: radius.m, backgroundColor: colors.warm },
  priceLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  priceBig: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.ink },
  priceSold: { color: colors.mute, textDecorationLine: 'line-through' },
  neg: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  facts: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.ink2 },
  pay: { marginTop: 4 },
  soldNote: { marginTop: 4, fontFamily: fonts.body, fontSize: 13.5, color: colors.mute },
  act: { marginTop: 8, alignSelf: 'flex-start' },
});
