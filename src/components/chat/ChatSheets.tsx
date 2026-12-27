import type React from 'react';
import { useMemo, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicProfile } from '@/domain/types';
import nb from '@/i18n/nb';
import { shortDate } from '@/lib/datetime';
import { toast } from '@/lib/toast';
import { rescheduleSuggestions } from '@/lib/reschedule';
import { colors, fonts, radius, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  Chip,
  FadeUp,
  Field,
  Icon,
  Input,
  ListGroup,
  ListRow,
  Sheet,
  Toggle,
  type IconKey,
} from '@/components/ui';

/* ---------- Del i samtalen ---------- */

const TILE_GAP = 4;

/** The order of the tiles in «Del» (Chat.dc.html `TILES`). Keys not listed go last. */
const TILE_ORDER = ['img', 'cam', 'pdf', 'video', 'time', 'later', 'listing', 'crop', 'blur', 'place', 'address'];
const TILES_PER_ROW = 4;

export function ShareSheet({
  visible,
  onClose,
  busy,
  canOffer,
  canPlace,
  onImage,
  onCamera,
  onTime,
  onPlace,
  onOffer,
  extra = [],
}: {
  /** more tiles (0109): video, PDF, crop, «Send senere», «Del adresse», «Del et oppdrag» */
  extra?: { key: string; label: string; icon: IconKey; bg?: string; fg?: string; onPress: () => void; locked?: boolean }[];
  visible: boolean;
  onClose: () => void;
  busy: boolean;
  canOffer: boolean;
  canPlace: boolean;
  onImage: () => void;
  onCamera: () => void;
  onTime: () => void;
  onPlace: () => void;
  onOffer: () => void;
}) {
  const S = nb.meld27.chat.share;
  // four a row from the measured width, so a short last row keeps the same tile size
  const [rowW, setRowW] = useState(0);
  const tileW = rowW ? Math.floor((rowW - (TILES_PER_ROW - 1) * TILE_GAP) / TILES_PER_ROW) : undefined;
  // "Del sted" is always there, but locked until a tilbud is accepted (rule: no exact address before an avtale)
  const lockedPlace = () => toast.info(S.locked, { icon: 'lock', bottom: 150 });
  const list: { key: string; label: string; icon: IconKey; onPress: () => void; locked?: boolean }[] = [
    { key: 'img', label: nb.chat.tileImage, icon: 'image', onPress: onImage },
    { key: 'cam', label: nb.chat.tileCamera, icon: 'camera', onPress: onCamera },
    { key: 'time', label: nb.chat.tileTime, icon: 'cal', onPress: onTime },
    canPlace
      ? { key: 'place', label: nb.chat.tilePlace, icon: 'pin', onPress: onPlace }
      : { key: 'place', label: nb.chat.tilePlace, icon: 'lock', onPress: lockedPlace, locked: true },
    ...extra,
  ];
  const tiles = list.sort((x, y) => (TILE_ORDER.indexOf(x.key) + 1 || 99) - (TILE_ORDER.indexOf(y.key) + 1 || 99));
  return (
    // scroll: with eleven tiles and «Send tilbud» the sheet is taller than a small phone
    <Sheet visible={visible} onClose={onClose} title={S.title} titleSize="h2" scroll>
      {busy ? (
        <View style={styles.busy}>
          <Icon name="refresh" size={16} color={colors.mute} />
          <Text style={text.meta}>{S.busy}</Text>
        </View>
      ) : null}
      <View style={styles.atiles} onLayout={(e) => setRowW(e.nativeEvent.layout.width)}>
        {tiles.map((t) => (
          <Pressable
            key={t.key}
            accessibilityRole="button"
            accessibilityLabel={t.locked ? `${t.label} – ${S.locked.toLowerCase()}` : t.label}
            disabled={busy}
            onPress={t.onPress}
            style={({ pressed }) => [styles.atile, tileW ? { width: tileW } : styles.atileWrap, pressed && styles.pressed, busy && styles.dim]}
          >
            <View style={styles.th}>
              <Icon name={t.icon} size={22} color={t.locked ? colors.mute : colors.ink} />
            </View>
            <Text style={[styles.atileText, t.locked && styles.muted]} numberOfLines={2}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {canPlace ? null : (
        <View style={styles.lockNote}>
          <Icon name="lock" size={14} color={colors.mute} />
          <Text style={styles.lockText}>{S.lockNote}</Text>
        </View>
      )}
      {/* only the helper sends a tilbud (0076); the others never see the row */}
      {canOffer ? (
        <View style={styles.mt18}>
          <ListGroup tone="page">
            <ListRow icon="tag" title={nb.chat.sendOfferRow} subtitle={nb.chat.sendOfferSub} onPress={onOffer} />
          </ListGroup>
        </View>
      ) : null}
    </Sheet>
  );
}

/* ---------- Foreslå tid ---------- */

const SLOTS = ['08:00', '09:00', '10:00', '12:00', '14:00', '16:00'];

export function TimeSheet({
  visible,
  onClose,
  first,
  onSend,
  title,
  subtitle,
  cta,
  busy,
  current,
}: {
  visible: boolean;
  onClose: () => void;
  first: string;
  /** `when` = "lør 12. okt kl. 10:00", `iso` = the same moment as a timestamp */
  onSend: (when: string, iso: string) => void;
  /** other wording when the sheet is used on an avtale */
  title?: string;
  subtitle?: string;
  cta?: string;
  busy?: boolean;
  /** the agreed time now: one-tap suggestions keep the same time of day ("I morgen samme tid") */
  current?: string;
}) {
  const quick = useMemo(() => rescheduleSuggestions(current, new Date()), [current]);
  const days = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i + 1);
      const [dow, ...rest] = shortDate(d.toISOString()).split(' ');
      return { key: `${dow} ${rest.join(' ')}`, dow, date: rest.join(' '), at: d };
    });
  }, []);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const ready = !!day && !!slot;
  const send = () => {
    if (!ready) return;
    const at = new Date(days.find((d) => d.key === day)?.at ?? Date.now());
    const [h, m] = (slot ?? '00:00').split(':').map(Number);
    at.setHours(h, m, 0, 0);
    onSend(`${day} kl. ${slot}`, at.toISOString());
    setDay(null);
    setSlot(null);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={title ?? nb.chat.proposeTime} titleSize="h2" subtitle={subtitle ?? nb.chat.timeSheetSub(first)}>
      {quick.length ? (
        <View style={styles.quickWrap}>
          <Text style={[text.label, styles.mb10]}>{nb.chat.quickTimes}</Text>
          <View style={styles.quick}>
            {quick.map((q) => (
              <Pressable
                key={q.iso}
                accessibilityRole="button"
                accessibilityLabel={`${q.label}, ${q.when}`}
                disabled={busy}
                onPress={() => onSend(q.when, q.iso)}
                style={({ pressed }) => [styles.quickBtn, pressed && styles.quickPressed]}
              >
                <Icon name="clock" size={16} color={colors.cyanDeep} />
                <View style={styles.quickBody}>
                  <Text style={[text.label, styles.quickLabel]}>{q.label}</Text>
                  <Text style={text.meta}>{q.when}</Text>
                </View>
                <Icon name="send" size={16} color={colors.cyanDeep} />
              </Pressable>
            ))}
          </View>
          <Text style={[text.label, styles.mb10]}>{nb.chat.orPick}</Text>
        </View>
      ) : (
        <Text style={[text.label, styles.mb10]}>{nb.chat.day}</Text>
      )}
      <View style={styles.dayrow}>
        {days.map((d) => {
          const on = day === d.key;
          return (
            <Pressable
              key={d.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={d.key}
              onPress={() => setDay(d.key)}
              style={[styles.day, on && styles.dayOn]}
            >
              <Text style={[styles.dow, on && styles.onText]}>{d.dow}</Text>
              <Text style={[styles.dayDate, on && styles.onText]}>{d.date}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[text.label, styles.mt20, styles.mb10]}>{nb.chat.clock}</Text>
      <View style={styles.tslots}>
        {SLOTS.map((s) => (
          <Chip key={s} label={`kl. ${s}`} size="sm" selected={slot === s} onPress={() => setSlot(s)} style={styles.slot} />
        ))}
      </View>
      {ready ? (
        <FadeUp style={styles.tprev}>
          <View style={styles.tprevIc}>
            <Icon name="cal" size={18} color={colors.cyanDeep} />
          </View>
          <View>
            <Text style={[text.meta, { color: colors.cyanDeep }]}>{nb.chat.yourSuggestion}</Text>
            <Text style={styles.tprevB}>{`${day} · kl. ${slot}`}</Text>
          </View>
        </FadeUp>
      ) : null}
      <Button label={cta ?? nb.chat.sendTime} icon="send" size="lg" disabled={!ready} loading={busy} onPress={send} style={styles.mt18} />
    </Sheet>
  );
}

/* ---------- Del sted (after an agreement) ---------- */

function mapsUrl(q: string): string {
  const e = encodeURIComponent(q);
  return Platform.OS === 'ios' ? `https://maps.apple.com/?q=${e}` : `https://www.google.com/maps/search/?api=1&query=${e}`;
}

export function PlaceSheet({
  visible,
  onClose,
  defaultPlace,
  onSend,
}: {
  visible: boolean;
  onClose: () => void;
  defaultPlace?: string;
  onSend: (textValue: string) => void;
}) {
  const [place, setPlace] = useState(defaultPlace ?? '');
  return (
    <Sheet visible={visible} onClose={onClose} title={nb.chat.sharePlace} titleSize="h2" subtitle={nb.chat.sharePlaceHint}>
      <Field label={nb.chat.meetingPoint}>
        <Input value={place} onChangeText={setPlace} placeholder={nb.common.placeExample} accessibilityLabel={nb.chat.meetingPoint} />
      </Field>
      <Button
        label={nb.chat.sendSuggestion}
        icon="send"
        size="lg"
        disabled={!place.trim()}
        onPress={() => {
          const t = place.trim();
          if (!t) return;
          onSend(`📍 ${nb.chat.meetingPoint}: ${t}\n${mapsUrl(t)}`);
        }}
        style={styles.mt18}
      />
    </Sheet>
  );
}

/** Opens a "📍 Møteplass" link in the maps app. */
export function openMapLink(textValue: string): boolean {
  const url = /https?:\/\/\S+/.exec(textValue)?.[0];
  if (!url) return false;
  void Linking.openURL(url);
  return true;
}

/* ---------- menu ---------- */

export function ChatMenuSheet({
  visible,
  onClose,
  profile,
  muted,
  blocked,
  verified = false,
  onProfile,
  onToggleMute,
  onReport,
  onBlock,
  onFiles,
  fileCount,
  onSearch,
  onChecklist,
  onPdf,
  extraRows = [],
}: {
  /** rows only some conversations have, like «Oversett alltid til norsk» */
  extraRows?: { key: string; icon: IconKey; title: string; subtitle?: string; right?: React.ReactNode; onPress?: () => void }[];
  /** «Bilder og filer»: everything sent in the conversation */
  onFiles: () => void;
  fileCount: number;
  /** «Søk i samtalen» (0101) */
  onSearch: () => void;
  /** «Sjekkliste for jobben», only with an avtale */
  onChecklist?: () => void;
  onPdf: () => void;
  visible: boolean;
  onClose: () => void;
  profile: PublicProfile;
  muted: boolean;
  blocked: boolean;
  verified?: boolean;
  onProfile: () => void;
  onToggleMute: () => void;
  onReport: () => void;
  onBlock: () => void;
}) {
  const M = nb.meld27.chat.menu;
  const place = profile.location.place || profile.location.municipality;
  const meta = [
    profile.rating?.count ? M.reviews(profile.rating.count) : '',
    place,
  ].filter(Boolean);
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={styles.mhead}>
        <Avatar initials={profile.initials} uri={profile.avatarUrl} seed={profile.id} size={64} ring={false} verified={verified} />
        <Text style={styles.mname} numberOfLines={1}>
          {profile.displayName}
        </Text>
        <View style={styles.mmeta}>
          {profile.rating?.count ? (
            <>
              <Icon name="star" size={14} color={colors.ink} filled />
              <Text style={styles.mrating}>{profile.rating.average.toFixed(1).replace('.', ',')}</Text>
            </>
          ) : null}
          {meta.length ? <Text style={text.meta}>{`${profile.rating?.count ? '· ' : ''}${meta.join(' · ')}`}</Text> : null}
        </View>
      </View>
      <ListGroup tone="page">
        <ListRow icon="user" title={M.profile} onPress={onProfile} />
        <ListRow icon="search" title={M.search} onPress={onSearch} />
        <ListRow icon="image" title={M.files} value={String(fileCount)} onPress={onFiles} />
        {onChecklist ? <ListRow icon="list" title={M.checklist} onPress={onChecklist} /> : null}
        <ListRow icon="download" title={M.pdf} onPress={onPdf} chevron={false} />
        {extraRows.map((r) => (
          <ListRow key={r.key} icon={r.icon} title={r.title} subtitle={r.subtitle} right={r.right} onPress={r.onPress} />
        ))}
        <ListRow icon="belloff" title={M.mute} chevron={false} right={<Toggle value={muted} onValueChange={onToggleMute} accessibilityLabel={M.mute} />} />
      </ListGroup>
      <View style={styles.mt12}>
        <ListGroup tone="page">
          <ListRow icon="flag" title={M.report} onPress={onReport} />
          <ListRow icon="ban" danger chevron={false} title={blocked ? M.unblock : M.block} onPress={onBlock} />
        </ListGroup>
      </View>
    </Sheet>
  );
}

/* ---------- pin (long press) ---------- */

const styles = StyleSheet.create({
  quickWrap: { marginBottom: 6 },
  quick: { gap: 8, marginBottom: 18 },
  quickBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, borderRadius: radius.card, backgroundColor: colors.cyanTint },
  quickPressed: { opacity: 0.8 },
  quickBody: { flex: 1, minWidth: 0, gap: 2 },
  quickLabel: { fontSize: 14.5, color: colors.cyanDeep },
  flex: { flex: 1, minWidth: 0, gap: 3 },
  dim: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.95 }] },
  mt12: { marginTop: 12 },
  mt18: { marginTop: 18 },
  mt20: { marginTop: 20 },
  mb10: { marginBottom: 10 },
  atiles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: TILE_GAP, rowGap: 14 },
  atileWrap: { width: '22%' }, // only until the row is measured
  atile: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  th: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  atileText: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15.5, color: colors.ink, textAlign: 'center' },
  muted: { color: colors.mute },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  lockNote: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18 },
  lockText: { flex: 1, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: colors.mute },
  dayrow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: {
    width: '22.5%',
    flexGrow: 1,
    height: 60,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  dayOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  dow: { fontFamily: text.bodySemi.fontFamily, fontSize: 11, opacity: 0.75, color: colors.ink },
  dayDate: { fontFamily: text.label.fontFamily, fontSize: 14, color: colors.ink },
  onText: { color: colors.white, opacity: 1 },
  tslots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { width: '31%', justifyContent: 'center' },
  tprev: { marginTop: 18, padding: 14, borderRadius: 18, backgroundColor: colors.cyanTint, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tprevIc: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  tprevB: { fontFamily: text.h3.fontFamily, fontSize: 17, lineHeight: 19, color: colors.ink },
  mhead: { alignItems: 'center', gap: 6, marginTop: 4, marginBottom: 18 },
  mname: { ...text.h3, marginTop: 6, textAlign: 'center' },
  mmeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mrating: { fontFamily: text.label.fontFamily, fontSize: 13, color: colors.ink },
  sumRadius: { borderRadius: radius.card },
});
