/**
 * Steps 2–5 of «Tilbyr hjelp» in the final 2027 design (design/final-2027/source/Ny-LeggUt.html, mode 'offer'):
 * Om hjelpen, Når, Område, Pris. Kategori and Se over are shared with «Trenger hjelp» (NeedSteps). State and
 * publishing live in OfferWizard.
 */
import type { RefObject } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import nb from '@/i18n/nb';
import { WEEKDAYS } from '@/domain/offer';
import { PhotoSection, TextFields } from './NeedSteps';
import { DAY_GROUPS, areaLabel, type Form, type OfferField, type Price } from './offerModel';
import { AmountBox, ChipWrap, InfoNote, SegBar, ToggleRow, WzChip, WzError, WzLabel, WzSec, WzTip, type PriceHint } from './wzKit';

const t = nb.xLeggUt.wz;

export type OfferCtx = {
  f: Form;
  set: (patch: Partial<Form>) => void;
  err: (field: OfferField) => string | null;
  onY: (key: string) => (y: number) => void;
};

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const same = (a: number[], b: number[]) => a.length === b.length && b.every((d) => a.includes(d));

export function OfferAbout({ ctx, titleRef, descRef, uploading, onAddPhoto, onOpenPhoto }: {
  ctx: OfferCtx;
  titleRef: RefObject<TextInput | null>;
  descRef: RefObject<TextInput | null>;
  uploading: boolean;
  onAddPhoto: () => void;
  onOpenPhoto: (i: number) => void;
}) {
  const { f, set } = ctx;
  const ex = (f.cat && nb.xLeggUt.services[f.cat]?.[0]) || 'Snømåking med snøfres';
  return (
    <>
      <TextFields
        ctx={ctx}
        titleRef={titleRef}
        descRef={descRef}
        titlePh={t.titlePh(ex)}
        descPh={t.descPhOffer}
        title={f.title}
        desc={f.about}
        onTitle={(v) => set({ title: v })}
        onDesc={(v) => set({ about: v })}
      />
      <WzSec>
        <WzLabel label={t.exp} small={t.optional} />
        <ChipWrap label={t.exp}>
          {t.expOpts.map((x) => (
            <WzChip key={x} label={x} on={f.exp.includes(x)} onPress={() => set({ exp: toggle(f.exp, x) })} />
          ))}
        </ChipWrap>
      </WzSec>
      <PhotoSection photos={f.photos} uploading={uploading} onAdd={onAddPhoto} onOpen={onOpenPhoto} />
    </>
  );
}

export function OfferWhen({ ctx }: { ctx: OfferCtx }) {
  const { f, set } = ctx;
  const group = DAY_GROUPS.find(([, d]) => same(f.days, d))?.[0] ?? null;
  const eWd = ctx.err('days');
  return (
    <>
      <WzSec onY={ctx.onY('days')}>
        <WzLabel label={t.days} />
        <SegBar
          options={DAY_GROUPS.map(([l]) => [l, l] as const)}
          value={group}
          onChange={(l) => set({ days: [...(DAY_GROUPS.find(([x]) => x === l)?.[1] ?? [])] })}
          label={t.days}
        />
        <ChipWrap label={t.days} style={styles.wd}>
          {WEEKDAYS.map((w) => (
            <WzChip key={w.i} label={w.short} on={f.days.includes(w.i)} onPress={() => set({ days: toggle(f.days, w.i) })} />
          ))}
        </ChipWrap>
        {eWd ? <WzError message={eWd} /> : null}
      </WzSec>
      <WzSec>
        <WzLabel label={t.otime} small={t.optional} />
        <ChipWrap label={t.otime}>
          {t.otimes.map((x) => (
            <WzChip key={x} label={x} on={f.ot.includes(x)} onPress={() => set({ ot: toggle(f.ot, x) })} />
          ))}
        </ChipWrap>
      </WzSec>
      <WzSec>
        <ToggleRow title={t.kv} sub={t.kvSub} value={f.kv} onChange={(v) => set({ kv: v })} a11y={t.kvA11y} />
      </WzSec>
    </>
  );
}

export function OfferWhere({ ctx, areas }: { ctx: OfferCtx; areas: string[] }) {
  const { f, set } = ctx;
  const eOa = ctx.err('areas');
  // «Hele <kommune>» last; picking it alone covers every area
  const all = [...areas, ...(f.kommune ? [f.kommune] : [])];
  return (
    <>
      <WzSec onY={ctx.onY('areas')}>
        <WzLabel label={t.areas} small={t.areasSmall(f.areas.length)} />
        <ChipWrap label={t.areas}>
          {all.map((a) => (
            <WzChip key={a} label={areaLabel(a, f.kommune)} on={f.areas.includes(a)} check onPress={() => set({ areas: toggle(f.areas, a) })} />
          ))}
        </ChipWrap>
        {eOa ? <WzError message={eOa} /> : null}
      </WzSec>
      <WzSec>
        <WzLabel label={t.travel} />
        <SegBar options={t.radii.map((n) => [String(n), t.km(n)] as const)} value={String(f.km)} onChange={(v) => set({ km: Number(v) })} label={t.travel} radio />
      </WzSec>
    </>
  );
}

export function OfferPrice({ ctx, amountRef, onPrice, max, step, hint }: {
  ctx: OfferCtx;
  amountRef: RefObject<TextInput | null>;
  onPrice: (p: Price) => void;
  max: number;
  step: number;
  hint: PriceHint;
}) {
  const { f, set } = ctx;
  const amtOn = !!f.price && f.price !== 'BY_AGREEMENT';
  const label = f.price === 'HOURLY' ? t.amtOfferHourly : f.price === 'FROM' ? t.amtFrom : t.amtFixed;
  const eP = ctx.err('ptype');
  const eA = ctx.err('amount');
  return (
    <>
      <WzSec onY={ctx.onY('ptype')}>
        <SegBar options={t.ptOffer} value={f.price} onChange={onPrice} label={t.priceGroup} radio />
        {eP ? <WzError message={eP} /> : null}
      </WzSec>
      {amtOn ? (
        <WzSec onY={ctx.onY('amount')}>
          <WzLabel label={label} />
          <AmountBox
            ref={amountRef}
            label={label}
            unit={f.price === 'HOURLY' ? t.krH : t.kr}
            value={f.amount}
            onChange={(v) => set({ amount: v })}
            bad={!!eA}
            max={max}
            step={step}
            hint={hint}
            error={eA ?? undefined}
          />
        </WzSec>
      ) : (
        <WzSec>
          <InfoNote>{f.price ? t.agreeNote : t.pickTypeOffer}</InfoNote>
        </WzSec>
      )}
      <View style={styles.payTip}>
        <WzTip icon="info">{t.payNote}</WzTip>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  wd: { marginTop: 10 },
  payTip: { marginTop: 20 },
});
