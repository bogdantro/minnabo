/**
 * The sheets of Hjem (design/final-2027/source/Ny-Hjem.html): Filtre (område, når, pris, sorter),
 * the ⋯ menu on a card, «Hva er galt?» (report) and «Inviter en nabo».
 */
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import nb from '@/i18n/nb';
import type { Listing } from '@/domain/types';
import { matchesWhen, type WhenFilter } from '@/domain/listingFilters';
import { expandKommuner, INNLANDET_KOMMUNER, kommuneGroupNames } from '@/data/kommuner';
import { useSubmitReport } from '@/api/queries';
import { inviteUrl, shareInvite } from '@/lib/share';
import { colors, fonts, hitSlopFor, radius } from '@/theme/theme';
import { Button, Chip, ErrorText, Icon, OptionRow, Sheet } from '@/components/ui';
import { QrCode } from '@/components/ShareCards';
import type { Reach } from '@/lib/locationScope';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.main.hjem;

// ------------------------------------------------------------------
// The filter values and how they match a listing
// ------------------------------------------------------------------

export type HomeWhen = 'any' | 'tod' | 'tom' | 'week' | 'wkd';
export type HomePrice = 'all' | 'set' | 'open';
export type HomeSort = 'new' | 'soon' | 'few';
export type HomeFilters = { reach: Reach; when: HomeWhen; price: HomePrice; sort: HomeSort };
export const HOME_WHENS: HomeWhen[] = ['any', 'tod', 'tom', 'week', 'wkd'];
export const HOME_PRICES: HomePrice[] = ['all', 'set', 'open'];
export const HOME_SORTS: HomeSort[] = ['new', 'soon', 'few'];

const WHEN_MAP: Record<Exclude<HomeWhen, 'any'>, WhenFilter> = { tod: 'TODAY', tom: 'TOMORROW', week: 'THIS_WEEK', wkd: 'WEEKEND' };

/** Does the listing fit «Når» and «Pris»? (Område is already in the query, Sorter only orders.) */
export function fitsHomeFilters(l: Listing, f: Pick<HomeFilters, 'when' | 'price'>, now: Date): boolean {
  if (f.when !== 'any' && !matchesWhen(l, WHEN_MAP[f.when], now)) return false;
  const priced = !!l.price && l.priceMode !== 'BY_AGREEMENT';
  if (f.price === 'set' && !priced) return false;
  if (f.price === 'open' && priced) return false;
  return true;
}

/** The first day the listing can be done (yyyy-mm-dd), for «Snarest»; undated last. */
const firstDay = (l: Listing) => (l.task?.scheduledDays ?? []).slice().sort()[0] ?? '9999';

/** «Nyeste» keeps the feed's own order; «Snarest» puts the soonest days first; «Færrest tilbud» the quietest. */
export function sortHome(list: Listing[], sort: HomeSort, offers: Record<string, number>): Listing[] {
  if (sort === 'soon') return [...list].sort((a, b) => firstDay(a).localeCompare(firstDay(b)));
  if (sort === 'few') return [...list].sort((a, b) => (offers[a.id] ?? 0) - (offers[b.id] ?? 0));
  return list;
}

/** How many of the filters are away from their default (the badge on the filter button). */
export const activeFilterCount = (f: HomeFilters) => (f.reach !== 0 ? 1 : 0) + (f.when !== 'any' ? 1 : 0) + (f.price !== 'all' ? 1 : 0) + (f.sort !== 'new' ? 1 : 0);
export const DEFAULT_FILTERS: HomeFilters = { reach: 0, when: 'any', price: 'all', sort: 'new' };
const isDefault = (f: HomeFilters) => activeFilterCount(f) === 0;

// ------------------------------------------------------------------
// Filtre
// ------------------------------------------------------------------

export function HomeFilterSheet({
  visible,
  onClose,
  kommune,
  initial,
  offerMode,
  countFor,
  onApply,
  onPickKommune,
}: {
  visible: boolean;
  onClose: () => void;
  kommune?: string;
  initial: HomeFilters;
  offerMode: boolean;
  /** how many cards these filters would show – «Vis N oppdrag» */
  countFor: (f: HomeFilters) => number;
  onApply: (f: HomeFilters) => void;
  onPickKommune: () => void;
}) {
  // the choices are a draft until «Vis N oppdrag»; opening the sheet again starts from what is in use
  const [draft, setDraft] = useState(initial);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(initial);
  }
  const set = (patch: Partial<HomeFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const n = countFor(draft);
  const atDefault = isDefault(draft);
  const k = kommune ?? t.pickKommune;
  const near = kommune ? expandKommuner(kommune, 1) : [];
  const reachDesc = [
    kommune ? kommuneGroupNames(kommune) : '',
    near.length > 1 ? `${near.slice(0, -1).join(', ')} og ${near[near.length - 1]}` : k,
    t.reachAll(INNLANDET_KOMMUNER.length),
  ];
  const reachIcons = ['home', 'map', 'globe'] as const;

  const footer = (
    <View style={styles.foot}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: atDefault }}
        disabled={atDefault}
        onPress={() => setDraft(DEFAULT_FILTERS)}
        hitSlop={hitSlopFor(80, 27)}
        testID="filter-reset"
      >
        <Text style={[styles.reset, atDefault && styles.resetOff]} numberOfLines={1}>
          {t.reset}
        </Text>
      </Pressable>
      <Button
        label={offerMode ? t.applyOffer(n) : t.apply(n)}
        block={false}
        inactive={!n}
        onPress={() => {
          if (!n) return;
          onApply(draft);
        }}
        testID="filter-apply"
      />
    </View>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={t.filters} scroll footer={footer} testID="filter-sheet">
      <Text style={styles.lab}>{t.area}</Text>
      <OptionRow
        icon="mappin"
        title={k}
        sub={t.yourKommune}
        onPress={onPickKommune}
        right={<Icon name="right" size={18} color={colors.mute} />}
        testID="filter-kommune"
      />
      <View accessibilityRole="radiogroup" accessibilityLabel={t.area}>
        {([0, 1, 2] as Reach[]).map((r) => (
          <OptionRow
            key={r}
            icon={reachIcons[r]}
            title={t.reach[r]}
            sub={reachDesc[r]}
            selected={draft.reach === r}
            onPress={() => set({ reach: r })}
            last={r === 2}
            testID={`filter-reach-${r}`}
          />
        ))}
      </View>
      <View style={styles.privacy}>
        <Icon name="lock" size={15} color={colors.mute} />
        <Text style={styles.privacyText}>{t.privacy}</Text>
      </View>
      <ChipGroup label={t.when} values={HOME_WHENS} labels={t.whens} value={draft.when} onPick={(when) => set({ when })} />
      <ChipGroup label={t.price} values={HOME_PRICES} labels={t.prices} value={draft.price} onPick={(price) => set({ price })} />
      <ChipGroup label={t.sort} values={HOME_SORTS} labels={t.sorts} value={draft.sort} onPick={(sort) => set({ sort })} />
    </Sheet>
  );
}

function ChipGroup<T extends string>({ label, values, labels, value, onPick }: { label: string; values: T[]; labels: Record<T, string>; value: T; onPick: (v: T) => void }) {
  return (
    <View style={styles.fl}>
      <Text style={[styles.lab, styles.labGap]}>{label}</Text>
      <View style={styles.cs} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {values.map((v) => (
          <Chip key={v} label={labels[v]} role="radio" selected={value === v} onPress={() => onPick(v)} testID={`chip-${v}`} />
        ))}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// The ⋯ menu on a card
// ------------------------------------------------------------------

export function HomeMenuSheet({
  listing,
  saved,
  catName,
  onClose,
  onSave,
  onShare,
  onHide,
  onHideCat,
  onReport,
}: {
  listing: Listing | null;
  saved: boolean;
  catName: string;
  onClose: () => void;
  onSave: () => void;
  onShare: () => void;
  onHide: () => void;
  onHideCat: () => void;
  onReport: () => void;
}) {
  return (
    <Sheet visible={!!listing} onClose={onClose} title={listing?.title} kind="menu" testID="card-menu">
      <OptionRow icon="heart" title={saved ? t.menuUnsave : t.menuSave} sub={t.menuSaveSub} onPress={onSave} testID="menu-save" />
      {/* kept from the old card menu: sending an oppdrag to a neighbour */}
      <OptionRow icon="share" title={t.menuShare} sub={t.menuShareSub} onPress={onShare} testID="menu-share" />
      <OptionRow icon="eye" title={t.menuHide} sub={t.menuHideSub} onPress={onHide} testID="menu-hide" />
      <OptionRow icon="filter" title={t.menuHideCat(catName)} sub={t.menuHideCatSub(catName)} onPress={onHideCat} testID="menu-hide-cat" />
      <OptionRow icon="flag" title={t.menuReport} sub={t.menuReportSub} danger last onPress={onReport} testID="menu-report" />
    </Sheet>
  );
}

// ------------------------------------------------------------------
// «Hva er galt?» – report an oppdrag
// ------------------------------------------------------------------

export function HomeReportSheet({ listing, onClose, onReported }: { listing: Listing | null; onClose: () => void; onReported: (id: string) => void }) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [forId, setForId] = useState<string | null>(null);
  const submit = useSubmitReport();
  // a new oppdrag starts the form from the top
  const id = listing?.id ?? null;
  if (id !== forId) {
    setForId(id);
    setReason('');
    setTried(false);
    setDone(false);
    setFailed(false);
  }
  const send = () => {
    if (!listing) return;
    if (!reason) {
      setTried(true);
      return;
    }
    setFailed(false);
    submit.mutate(
      { targetType: 'LISTING', targetId: listing.id, reason },
      {
        onSuccess: () => {
          setDone(true);
          onReported(listing.id);
        },
        onError: () => setFailed(true),
      },
    );
  };
  return (
    <Sheet visible={!!listing} onClose={onClose} title={done ? undefined : t.reportTitle} testID="report-sheet">
      {done ? (
        <View style={styles.ok}>
          <View style={styles.okC}>
            <Icon name="check" size={30} color={colors.ok} />
          </View>
          <Text style={styles.okTitle} {...HEADING_2}>{t.reportDoneTitle}</Text>
          <Text style={styles.small}>{t.reportDoneBody}</Text>
          <Button label={t.reportDone} onPress={onClose} style={styles.okBtn} />
        </View>
      ) : (
        <>
          <Text style={[styles.small, styles.intro]}>{t.reportIntro(listing?.title ?? '')}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={t.reportReasonLabel}>
            {t.reportReasons.map((r, i) => (
              <OptionRow key={r} title={r} selected={reason === r} onPress={() => setReason(r)} last={i === t.reportReasons.length - 1} />
            ))}
          </View>
          {tried && !reason ? <ErrorText>{t.reportPick}</ErrorText> : null}
          {failed ? <ErrorText>{t.reportFailed}</ErrorText> : null}
          <Button label={t.reportSend} variant="danger" loading={submit.isPending} onPress={send} style={styles.send} testID="report-send" />
        </>
      )}
    </Sheet>
  );
}

// ------------------------------------------------------------------
// «Inviter en nabo»
// ------------------------------------------------------------------

export function InviteSheet({ visible, onClose, userId, kommune }: { visible: boolean; onClose: () => void; userId: string; kommune: string }) {
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setCopied(false);
      setQr(false);
    }
  }
  // only made while the sheet is open: building it needs the app's link scheme
  const url = visible ? inviteUrl(userId) : '';
  const message = t.inviteMessage(url);
  const share = [
    { key: 'sms', icon: 'msg', label: t.shareSms, onPress: () => void Linking.openURL(`sms:?&body=${encodeURIComponent(message)}`).catch(() => undefined) },
    { key: 'mail', icon: 'mail', label: t.shareMail, onPress: () => void Linking.openURL(`mailto:?subject=${encodeURIComponent(t.inviteSubject)}&body=${encodeURIComponent(message)}`).catch(() => undefined) },
    { key: 'more', icon: 'share', label: t.shareMore, onPress: () => void shareInvite(userId) },
  ] as const;
  return (
    <Sheet visible={visible} onClose={onClose} title={t.inviteCta} testID="invite-sheet">
      <Text style={[styles.small, styles.inviteIntro]}>{t.inviteSheetIntro(kommune)}</Text>
      <View style={styles.link}>
        <Icon name="copy" size={18} color={colors.mute} />
        <Text style={styles.linkText} numberOfLines={1}>
          {url.replace(/^https?:\/\//, '')}
        </Text>
        <Button
          label={copied ? t.copied : t.copy}
          size="sm"
          variant="fill"
          block={false}
          onPress={() => {
            void Clipboard.setStringAsync(url);
            setCopied(true);
          }}
          testID="invite-copy"
        />
      </View>
      <View style={styles.shareRow}>
        {share.map((s) => (
          <Pressable key={s.key} accessibilityRole="button" onPress={s.onPress} style={styles.shareBtn}>
            <View style={styles.shareC}>
              <Icon name={s.icon} size={22} color={colors.ink} />
            </View>
            <Text style={styles.shareLabel} numberOfLines={1}>
              {s.label}
            </Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityState={{ selected: qr }} onPress={() => setQr((v) => !v)} style={styles.shareBtn} testID="invite-qr">
          <View style={styles.shareC}>
            <Icon name="grid" size={22} color={colors.ink} />
          </View>
          <Text style={styles.shareLabel} numberOfLines={1}>
            {t.shareQr}
          </Text>
        </Pressable>
      </View>
      {qr ? (
        <View accessibilityRole="image" accessibilityLabel={t.qrA11y}>
          <View style={styles.qr}>
            <QrCode value={url} size={160} />
          </View>
          <Text style={[styles.small, styles.center]}>{t.qrHint}</Text>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lab: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17, color: colors.ink, marginBottom: 8 },
  labGap: { marginBottom: 10 },
  fl: { marginTop: 18 },
  cs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  privacyText: { flex: 1, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.mute },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  reset: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, textDecorationLine: 'underline', paddingVertical: 6 },
  resetOff: { opacity: 0.35 },
  small: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.mute },
  intro: { marginBottom: 6 },
  send: { marginTop: 16 },
  ok: { alignItems: 'center', gap: 10, paddingTop: 12, paddingHorizontal: 6, paddingBottom: 4 },
  okC: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.okT, alignItems: 'center', justifyContent: 'center' },
  okTitle: { fontFamily: fonts.display, fontSize: 21, lineHeight: 24, color: colors.ink, textAlign: 'center' },
  okBtn: { alignSelf: 'stretch', marginTop: 10 },
  inviteIntro: { marginBottom: 12 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 6, borderRadius: radius.note, borderWidth: 1, borderColor: colors.ringInput, marginTop: 4 },
  linkText: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  shareRow: { flexDirection: 'row', gap: 6, marginTop: 6, marginBottom: 4 },
  shareBtn: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 6 },
  shareC: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  shareLabel: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink },
  qr: { alignSelf: 'center', marginTop: 6, padding: 12, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  center: { textAlign: 'center', marginTop: 10 },
});

