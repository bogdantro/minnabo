import type React from 'react';
import { useMemo, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicProfile } from '@/domain/types';
import nb from '@/i18n/nb';
import { shortDate } from '@/lib/datetime';
import { colors, fonts, radius, text } from '@/theme/theme';
import {
  Button,
  Chip,
  FadeUp,
  Field,
  Icon,
  Input,
  OptionRow,
  Sheet,
  type IconKey,
} from '@/components/ui';

/* ---------- Del i samtalen ---------- */

const TILE_GAP = 8;

/**
 * The order of the tiles in «Legg til»: Bilde with Video right after it (user 2027-01-02), then Ny-Chat's Foreslå tid,
 * Del adresse, Del oppdrag and the extras. No Kamera, Beskjær or «Send senere» tiles: «Bilde» asks camera or library
 * and the photos can be cropped before they are sent.
 */
const TILE_ORDER = ['img', 'video', 'time', 'address', 'listing', 'pdf', 'blur', 'place'];
const TILES_PER_ROW = 4;

export function ShareSheet({
  visible,
  onClose,
  busy,
  canOffer,
  canPlace,
  onImage,
  onTime,
  onPlace,
  onOffer,
  extra = [],
}: {
  /** more tiles (0109): video, PDF, «Del adresse», «Del et oppdrag» */
  extra?: { key: string; label: string; icon: IconKey; bg?: string; fg?: string; onPress: () => void; locked?: boolean }[];
  visible: boolean;
  onClose: () => void;
  busy: boolean;
  canOffer: boolean;
  canPlace: boolean;
  onImage: () => void;
  onTime: () => void;
  onPlace: () => void;
  onOffer: () => void;
}) {
  const S = nb.meld27.chat.share;
  // four a row from the measured width, so a short last row keeps the same tile size
  const [rowW, setRowW] = useState(0);
  const tileW = rowW ? Math.floor((rowW - (TILES_PER_ROW - 1) * TILE_GAP) / TILES_PER_ROW) : undefined;
  // "Del sted" is always there, but locked until a tilbud is accepted (rule: no exact address before an avtale)
  const A = nb.xChat.chat.att;
  const list: { key: string; label: string; icon: IconKey; onPress: () => void; locked?: boolean }[] = [
    { key: 'img', label: A.image, icon: 'image', onPress: onImage },
    { key: 'time', label: A.time, icon: 'cal', onPress: onTime },
    { key: 'place', label: nb.chat.tilePlace, icon: 'pin', onPress: onPlace, locked: !canPlace },
    ...extra,
  ];
  const tiles = list.sort((x, y) => (TILE_ORDER.indexOf(x.key) + 1 || 99) - (TILE_ORDER.indexOf(y.key) + 1 || 99));
  return (
    // scroll: with eleven tiles and «Send tilbud» the sheet is taller than a small phone
    <Sheet visible={visible} onClose={onClose} title={A.title} kind="menu" scroll>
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
            accessibilityLabel={t.label}
            accessibilityState={{ disabled: busy || !!t.locked }}
            // `.ch-att button[disabled]`: address and place wait for an accepted tilbud (no exact address before)
            disabled={busy || t.locked}
            onPress={t.onPress}
            style={({ pressed }) => [styles.atile, tileW ? { width: tileW } : styles.atileWrap, pressed && styles.pressed, (busy || t.locked) && styles.dim]}
          >
            <View style={styles.th}>
              <Icon name={t.icon} size={21} color={colors.ink} />
            </View>
            <Text style={styles.atileText} numberOfLines={2}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {canPlace ? null : <Text style={styles.lockText}>{A.addressLocked}</Text>}
      {/* only the helper sends a tilbud (0076); the others never see the row */}
      {canOffer ? (
        <View style={styles.mt18}>
          <OptionRow icon="tag" title={nb.chat.sendOfferRow} sub={nb.chat.sendOfferSub} onPress={onOffer} last />
        </View>
      ) : null}
    </Sheet>
  );
}

/* ---------- Legg til bilde: camera or library ---------- */

/** «Bilde» in «Legg til»: take a photo now or pick from the library; either way they are shown before sending. */
export function PhotoSourceSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (source: 'camera' | 'library') => void }) {
  const C = nb.innboks.chat;
  return (
    <Sheet visible={visible} onClose={onClose} title={C.photoSourceTitle} kind="menu" testID="photo-source-sheet">
      <OptionRow icon="camera" title={C.photoTake} sub={C.photoTakeSub} onPress={() => onPick('camera')} testID="photo-source-camera" />
      <OptionRow icon="image" title={C.photoLibrary} sub={C.photoLibrarySub} onPress={() => onPick('library')} last testID="photo-source-library" />
    </Sheet>
  );
}

/* ---------- Foreslå tid ---------- */

const SLOTS = ['08:00', '09:00', '10:00', '12:00', '14:00', '16:00'];

/** The four suggestions in «Foreslå tid» (Ny-Chat): tonight 18, tomorrow 08, then 10 and 12 on the next two days. */
export function timeSuggestions(now: Date): { key: string; label: string; at: Date }[] {
  const at = (days: number, h: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h, 0, 0, 0);
  const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
  const later = (days: number, h: number) => {
    const d = at(days, h);
    return { key: `d${days}`, label: `${cap(shortDate(d.toISOString()))} kl. ${String(h).padStart(2, '0')}`, at: d };
  };
  return [
    // after five there is no «I kveld kl. 18» left to suggest
    ...(now.getHours() < 17 ? [{ key: 'tonight', label: nb.xChat.chat.time.tonight, at: at(0, 18) }] : []),
    { key: 'tomorrow', label: nb.xChat.chat.time.tomorrow, at: at(1, 8) },
    later(2, 10),
    later(3, 12),
  ];
}

export function TimeSheet({
  visible,
  onClose,
  onSend,
  busy,
}: {
  visible: boolean;
  onClose: () => void;
  first?: string;
  /** `when` = "I morgen kl. 08" or "lør 12. okt kl. 10:00", `iso` = the same moment as a timestamp */
  onSend: (when: string, iso: string) => void;
  busy?: boolean;
}) {
  const T = nb.xChat.chat.time;
  const [openedAt] = useState(() => new Date());
  const chips = useMemo(() => timeSuggestions(openedAt), [openedAt]);
  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(openedAt.getFullYear(), openedAt.getMonth(), openedAt.getDate() + i + 1);
        const [dow, ...rest] = shortDate(d.toISOString()).split(' ');
        return { key: `${dow} ${rest.join(' ')}`, dow, date: rest.join(' '), at: d };
      }),
    [openedAt],
  );
  // the design starts on «I morgen kl. 08»
  const [pick, setPick] = useState<string>('tomorrow');
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const other = pick === 'other';
  const ready = other ? !!day && !!slot : true;
  const send = () => {
    if (!ready) return;
    if (other) {
      const at = new Date(days.find((d) => d.key === day)?.at ?? Date.now());
      const [h, m] = (slot ?? '00:00').split(':').map(Number);
      at.setHours(h, m, 0, 0);
      onSend(`${day} kl. ${slot}`, at.toISOString());
    } else {
      const c = chips.find((x) => x.key === pick) ?? chips[0];
      onSend(c.label, c.at.toISOString());
    }
    setPick('tomorrow');
    setDay(null);
    setSlot(null);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={T.title} scroll>
      <View style={styles.tchips}>
        {chips.map((c) => (
          <Chip key={c.key} label={c.label} size="sm" selected={pick === c.key} onPress={() => setPick(c.key)} />
        ))}
        {/* not in the board: a free day and time, so a nabo is never stuck with four choices */}
        <Chip label={nb.chat.orPick} size="sm" selected={other} onPress={() => setPick('other')} />
      </View>
      {other ? (
        <FadeUp>
          <Text style={[text.label, styles.mt20, styles.mb10]}>{nb.chat.day}</Text>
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
            {SLOTS.map((v) => (
              <Chip key={v} label={`kl. ${v}`} size="sm" selected={slot === v} onPress={() => setSlot(v)} style={styles.slot} />
            ))}
          </View>
        </FadeUp>
      ) : null}
      <Button label={T.send} disabled={!ready} loading={busy} onPress={send} style={styles.mt16} />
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
  extraRows?: { key: string; icon: IconKey; title: string; subtitle?: string; onPress: () => void }[];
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
  const X = nb.xChat.chat.more;
  const first = profile.displayName.split(' ')[0];
  // Ny-Chat «Valg for samtalen»: profile, PDF, report, then our extras, and Blokker last in red
  return (
    <Sheet visible={visible} onClose={onClose} kind="menu" scroll>
      <OptionRow icon="user" title={X.profile(first)} onPress={onProfile} />
      <OptionRow icon="download" title={X.pdf} onPress={onPdf} />
      <OptionRow icon="flag" title={X.report} onPress={onReport} />
      <OptionRow icon="search" title={M.search} onPress={onSearch} />
      <OptionRow icon="image" title={M.files} sub={fileCount ? String(fileCount) : undefined} onPress={onFiles} />
      {onChecklist ? <OptionRow icon="list" title={M.checklist} onPress={onChecklist} /> : null}
      {extraRows.map((r) => (
        <OptionRow key={r.key} icon={r.icon} title={r.title} sub={r.subtitle} onPress={r.onPress} />
      ))}
      <OptionRow icon={muted ? 'bell' : 'belloff'} title={muted ? nb.xChat.event.unmute : M.mute} onPress={onToggleMute} />
      <OptionRow icon="ban" danger title={blocked ? X.unblock(first) : X.block(first)} onPress={onBlock} last />
    </Sheet>
  );
}

/* ---------- pin (long press) ---------- */

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 3 },
  dim: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.95 }] },
  mt12: { marginTop: 12 },
  mt18: { marginTop: 18 },
  mt16: { marginTop: 16 },
  tchips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mt20: { marginTop: 20 },
  mb10: { marginBottom: 10 },
  atiles: { flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP, marginTop: 6 },
  atileWrap: { width: '22%' }, // only until the row is measured
  atile: { alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 2, borderRadius: radius.chatOrg, backgroundColor: colors.warm, boxShadow: `inset 0 0 0 1px ${colors.sand}` },
  th: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  atileText: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 14.4, color: colors.ink, textAlign: 'center' },
  muted: { color: colors.mute },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  lockText: { marginTop: 12, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.mute },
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
  sumRadius: { borderRadius: radius.card },
});
