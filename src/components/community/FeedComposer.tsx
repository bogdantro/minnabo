/**
 * «Del noe med naboene» (final 2027, Ny-Fellesskap-Velgtype / -Innlegg / -Mangler): first «Hva vil du dele?» with
 * four types (Innlegg, Arrangement, Låne ut noe, Spørsmål), then one form for all of them: who writes and who
 * sees it, a big title, the text with «n/600», the arrangement's Dato / Klokkeslett / Sted, a note per type, up to
 * four photos and «Del med naboene». Errors show only after the first try, under the field that is wrong.
 *
 * What each type becomes: Innlegg = GENERAL, Arrangement = GENERAL with a date and a type (0101), Låne ut noe =
 * TOOL_LEND (the database makes it a thing on Utlån, 0107), Spørsmål = GENERAL with topic RECOMMEND (0108).
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import nb from '@/i18n/nb';
import type { EventType, NoticeKind } from '@/domain/types';
import { useCreateNoticeboardPost } from '@/api/queries';
import { dayMonth } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { pickAndUpload } from '@/lib/uploads';
import { colors, fonts, radius, MIN_TOUCH } from '@/theme/theme';
import { AudienceMenu } from './AudienceMenu';
import { Avatar, Button, ErrorText, Icon, IconButton, OptionRow, Sheet, Spinner, type IconName } from '@/components/ui';
import { Image } from '@/components/ui/Image';
import type { Me } from '@/components/noticeboard/NoticeSheets';
import { HEADING_2 } from '@/lib/a11yLevel';
import { SaleFields, emptySaleDraft, saleFromDraft, type SaleDraft } from '@/components/noticeboard/Sale';

const t = nb.xFelles;
export type ComposeType = 'post' | 'ev' | 'lend' | 'ask' | 'sale';
const TYPES: { key: ComposeType; icon: IconName; bg: string; fg: string }[] = [
  { key: 'post', icon: 'msg', bg: colors.blueT, fg: colors.blue },
  { key: 'ev', icon: 'cal', bg: colors.limeTint, fg: colors.limeDeep },
  { key: 'lend', icon: 'repeat', bg: colors.okTint, fg: colors.ok },
  { key: 'ask', icon: 'info', bg: colors.warnTint, fg: colors.warn },
  // «Selges» (0191): a small ad – price, condition, pickup – and neighbours send a message
  { key: 'sale', icon: 'tag', bg: colors.savedBg, fg: colors.heart },
];
const TITLE_MAX = 80;
const TITLE_MIN = 4;
const BODY_MAX = 600;
const BODY_MIN = 10;
const MAX_PHOTOS = 4;
/** «Dato» offers the next weeks; an arrangement further ahead is rare in a nabolag. */
const DATE_DAYS = 28;
/** No time typed: the arrangement starts at 10:00, as on Oppslagstavla. */
const DEFAULT_TIME = '10:00';
const WEEKDAYS = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const TIME_RE = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;

type Photo = { path: string; url: string };

/** «Lørdag 2. jan» for the date row and the picker. */
const dayLabel = (d: Date) => {
  const w = WEEKDAYS[d.getDay()];
  return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${dayMonth(d.toISOString())}`;
};

export function FeedComposer({
  visible,
  me,
  kommune,
  place,
  nabolag,
  onClose,
  initialType,
}: {
  visible: boolean;
  me: Me;
  kommune: string;
  /** my own place, used as the post's area */
  place: string;
  /** the nabolag the feed shows now; the post goes there unless «Hele kommunen» is picked */
  nabolag: { id: string; place: string } | null;
  onClose: () => void;
  /** «Til Fellesskap» on «Hva vil du legge ut?» opens straight on the form for this type */
  initialType?: ComposeType;
}) {
  const create = useCreateNoticeboardPost();
  const [step, setStep] = useState<'pick' | 'form'>(initialType ? 'form' : 'pick');
  const [type, setType] = useState<ComposeType>(initialType ?? 'post');
  const [toAll, setToAll] = useState(!nabolag);
  const [audOpen, setAudOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [day, setDay] = useState<Date | null>(null);
  const [time, setTime] = useState('');
  const [where, setWhere] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [tried, setTried] = useState(false);
  const [shake, setShake] = useState(0);
  const [pickDay, setPickDay] = useState(false);
  const [saleDraft, setSaleDraft] = useState<SaleDraft>(emptySaleDraft);

  const audience = !toAll && nabolag ? t.areaNabolag(nabolag.place) : t.areaAll(kommune);
  const titleOk = title.trim().length >= TITLE_MIN;
  const bodyOk = body.trim().length >= BODY_MIN;
  const dateOk = type !== 'ev' || !!day;
  const timeOk = type !== 'ev' || !time.trim() || TIME_RE.test(time.trim());
  const sale = type === 'sale' ? saleFromDraft(saleDraft) : null;
  const saleOk = type !== 'sale' || !!sale;
  const typeText = t.types[type];

  const close = () => {
    if (create.isPending) return;
    setStep('pick');
    setTitle('');
    setBody('');
    setDay(null);
    setTime('');
    setWhere('');
    setPhotos([]);
    setTried(false);
    setToAll(!nabolag);
    setAudOpen(false);
    setSaleDraft(emptySaleDraft());
    onClose();
  };

  const addPhoto = async () => {
    if (uploading || photos.length >= MAX_PHOTOS || !me.id) return;
    setUploading(true);
    try {
      const res = await pickAndUpload({ bucket: 'listing-images', folder: me.id, source: 'library', video: true });
      if (res) setPhotos((list) => [...list, { path: res.path, url: res.publicUrl }].slice(0, MAX_PHOTOS));
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError));
    } finally {
      setUploading(false);
    }
  };

  const publish = () => {
    if (!titleOk || !bodyOk || !dateOk || !timeOk || !saleOk) {
      setTried(true);
      setShake((n) => n + 1);
      haptics.warning();
      return;
    }
    const kind: NoticeKind = type === 'lend' ? 'TOOL_LEND' : 'GENERAL';
    let event: { eventAt: string; eventType: EventType; isDugnad: boolean } | null = null;
    if (type === 'ev' && day) {
      const [h, m] = (TIME_RE.test(time.trim()) ? time.trim() : DEFAULT_TIME).split(/[:.]/).map(Number);
      const at = new Date(day);
      at.setHours(h, m, 0, 0);
      // «Dugnad» in the title makes it a dugnad (its own icon and the «Hvem tar med hva» list); else «Annet»
      const eventType: EventType = /dugnad/i.test(title) ? 'DUGNAD' : 'ANNET';
      event = { eventAt: at.toISOString(), eventType, isDugnad: eventType === 'DUGNAD' };
    }
    create.mutate(
      {
        kind,
        title: title.trim(),
        body: body.trim(),
        // an arrangement's «Sted» is where it happens, typed by the organiser; otherwise only my area
        place: (type === 'ev' && where.trim()) || place || kommune,
        municipality: kommune,
        imagePath: photos[0]?.path,
        imagePaths: photos.map((p) => p.path),
        neighbourhoodId: !toAll && nabolag ? nabolag.id : undefined,
        ...(event ?? {}),
        ...(type === 'ask' ? { topic: 'RECOMMEND' as const } : {}),
        ...(sale ? { sale } : {}),
      },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(t.published, { icon: 'check' });
          close();
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };

  // ---------------------------------------------------------------- «Hva vil du dele?»
  if (step === 'pick') {
    return (
      <Sheet visible={visible} onClose={close} title={t.pickTitle} subtitle={t.pickSub(audience)} testID="composer-pick">
        <View style={styles.pk}>
          {TYPES.map((x) => (
            <Pressable
              key={x.key}
              accessibilityRole="button"
              accessibilityLabel={`${t.types[x.key].t}. ${t.types[x.key].d}`}
              onPress={() => {
                setType(x.key);
                setTried(false);
                setStep('form');
              }}
              style={({ pressed }) => [styles.pkBtn, pressed && styles.pkOn]}
              testID={`composer-type-${x.key}`}
            >
              <View style={[styles.ti, { backgroundColor: x.bg }]}>
                <Icon name={x.icon} size={24} color={x.fg} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.pkT}>{t.types[x.key].t}</Text>
                <Text style={styles.pkD}>{t.types[x.key].d}</Text>
              </View>
              <Icon name="right" size={18} color={colors.mute} />
            </Pressable>
          ))}
        </View>
      </Sheet>
    );
  }

  // ---------------------------------------------------------------- the form
  const footer = (
    <View style={styles.cbar}>
      <View style={styles.flex}>
        <Button label={t.publish} onPress={publish} loading={create.isPending} testID="composer-publish" />
      </View>
    </View>
  );

  return (
    <Sheet visible={visible} onClose={close} hideClose scroll heightRatio={0.94} footer={footer} testID="composer-form">
      <View style={styles.hd}>
        <IconButton icon="left" variant="flat" accessibilityLabel={t.backToPick} onPress={() => setStep('pick')} />
        <Text style={styles.hdT} {...HEADING_2} numberOfLines={1}>
          {typeText.head}
        </Text>
        <IconButton icon="x" variant="flat" accessibilityLabel={nb.common.close} onPress={close} />
      </View>

      {/* the audience menu floats over the form, so the fields under it don't jump when it opens */}
      <View style={styles.whoWrap}>
      <View style={styles.who}>
        <Avatar initials={me.initials} uri={me.avatarUrl} seed={me.id} size={44} ring={false} />
        <View style={styles.flex}>
          <Text style={styles.whoName} numberOfLines={1}>
            {me.name}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.audA11y(audience)}
            accessibilityState={{ expanded: audOpen, disabled: !nabolag }}
            disabled={!nabolag}
            // a real dropdown: it opens the two choices instead of swapping silently (user, TestFlight 2027-01-01)
            onPress={() => setAudOpen((v) => !v)}
            hitSlop={{ top: 8, bottom: 8 }}
            style={styles.aud}
            testID="composer-audience"
          >
            <Icon name="users" size={13} color={colors.ink} />
            <Text style={styles.audText} numberOfLines={1}>
              {audience}
            </Text>
            {nabolag ? <Icon name={audOpen ? 'up' : 'down'} size={13} color={colors.ink} /> : null}
          </Pressable>
        </View>
      </View>
      {audOpen && nabolag ? (
        <AudienceMenu
          caption={t.audPick}
          choices={[
            { key: 'nabolag', label: t.areaNabolag(nabolag.place), sub: t.audNabolagSub, icon: 'home' },
            { key: 'all', label: t.areaAll(kommune), sub: t.audAllSub2, icon: 'globe' },
          ]}
          value={toAll ? 'all' : 'nabolag'}
          onPick={(k) => {
            setToAll(k === 'all');
            setAudOpen(false);
          }}
          testID="composer-audience-menu"
        />
      ) : null}
      </View>

      <TextInput
        value={title}
        onChangeText={(v) => setTitle(v.slice(0, TITLE_MAX))}
        maxLength={TITLE_MAX}
        placeholder={typeText.ttl}
        placeholderTextColor={colors.placeholder}
        accessibilityLabel={t.titleLabel}
        returnKeyType="next"
        style={[styles.title, tried && !titleOk && styles.titleBad]}
        testID="composer-title"
      />
      {tried && !titleOk ? <ErrorText shakeKey={shake}>{t.titleErr}</ErrorText> : null}
      <TextInput
        value={body}
        onChangeText={(v) => setBody(v.slice(0, BODY_MAX))}
        maxLength={BODY_MAX}
        multiline
        placeholder={typeText.body}
        placeholderTextColor={colors.placeholder}
        accessibilityLabel={t.bodyLabel}
        textAlignVertical="top"
        style={[styles.body, tried && !bodyOk && styles.bodyBad]}
        testID="composer-body"
      />
      <View style={styles.cnt}>
        {tried && !bodyOk ? <ErrorText shakeKey={shake}>{t.bodyErr}</ErrorText> : null}
        <Text style={styles.cntText}>{`${body.length}/${BODY_MAX}`}</Text>
      </View>

      {type === 'ev' ? (
        <>
          <View style={styles.evg}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t.date}: ${day ? dayLabel(day) : t.datePh}`}
              onPress={() => setPickDay(true)}
              style={[styles.evr, tried && !dateOk && styles.evrBad]}
              testID="composer-date"
            >
              <Icon name="cal" size={18} color={tried && !dateOk ? colors.danger : colors.ink2} />
              <Text style={[styles.evLabel, tried && !dateOk && styles.danger]}>{t.date}</Text>
              <Text style={[styles.evVal, !day && styles.ph]} numberOfLines={1}>
                {day ? dayLabel(day) : t.datePh}
              </Text>
            </Pressable>
            <View style={[styles.evr, tried && !timeOk && styles.evrBad]}>
              <Icon name="clock" size={18} color={colors.ink2} />
              <Text style={[styles.evLabel, tried && !timeOk && styles.danger]}>{t.time}</Text>
              <TextInput
                value={time}
                onChangeText={(v) => setTime(v.replace(/[^\d:.]/g, '').slice(0, 5))}
                placeholder={t.optional}
                placeholderTextColor={colors.placeholder}
                keyboardType="numbers-and-punctuation"
                accessibilityLabel={t.time}
                style={styles.evInput}
                testID="composer-time"
              />
            </View>
            <View style={[styles.evr, styles.evrLast]}>
              <Icon name="mappin" size={18} color={colors.ink2} />
              <Text style={styles.evLabel}>{t.place}</Text>
              <TextInput
                value={where}
                onChangeText={(v) => setWhere(v.slice(0, 60))}
                placeholder={t.optional}
                placeholderTextColor={colors.placeholder}
                accessibilityLabel={t.place}
                style={styles.evInput}
                testID="composer-place"
              />
            </View>
          </View>
          {tried && !dateOk ? <ErrorText shakeKey={shake}>{t.dateErr}</ErrorText> : null}
          {tried && dateOk && !timeOk ? <ErrorText shakeKey={shake}>{t.timeErr}</ErrorText> : null}
          <NoteLine icon="msg" text={t.evChatNote} first />
        </>
      ) : null}
      {type === 'lend' ? <NoteLine icon="msg" text={t.lendNote} /> : null}
      {type === 'ask' ? <NoteLine icon="info" text={t.askNote} /> : null}
      {type === 'sale' ? <SaleFields value={saleDraft} onChange={setSaleDraft} showError={tried} shakeKey={shake} /> : null}

      {/* the photos are a field of their own in the form, shaped like the other fields (TestFlight, 2027-01-01) */}
      <View style={styles.picWrap}>
        <Text style={styles.picLabel}>{t.photosLabel}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.photoAddA11y(photos.length)}
          accessibilityState={{ disabled: photos.length >= MAX_PHOTOS }}
          disabled={photos.length >= MAX_PHOTOS || uploading}
          onPress={() => void addPhoto()}
          style={({ pressed }) => [styles.picField, pressed && styles.pressed, photos.length >= MAX_PHOTOS && styles.picOff]}
          testID="composer-photo"
        >
          {uploading ? <Spinner size={18} color={colors.ink} /> : <Icon name="camera" size={20} color={colors.ink} />}
          <Text style={[styles.picText, styles.flex]}>{t.photoAdd}</Text>
          <Text style={styles.picCount}>{t.photoN(photos.length)}</Text>
        </Pressable>
      </View>
      {photos.length ? (
        <View style={styles.att}>
          {photos.map((p, i) => (
            <View key={p.path} style={styles.attCell}>
              <Image source={{ uri: p.url }} style={styles.attImg} resizeMode="cover" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.photoRemove}
                onPress={() => setPhotos((list) => list.filter((_, j) => j !== i))}
                hitSlop={10}
                style={styles.attX}
              >
                <Icon name="x" size={12} color={colors.white} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <Sheet visible={pickDay} onClose={() => setPickDay(false)} kind="menu" title={t.pickDate} scroll heightRatio={0.7}>
        {Array.from({ length: DATE_DAYS }, (_, i) => {
          const d = new Date();
          d.setHours(0, 0, 0, 0);
          d.setDate(d.getDate() + i);
          const label = i === 0 ? `${nb.xFelles.event.today} · ${dayLabel(d)}` : i === 1 ? `${nb.xFelles.event.tomorrow} · ${dayLabel(d)}` : dayLabel(d);
          return (
            <OptionRow
              key={d.toISOString()}
              title={label}
              selected={!!day && day.getTime() === d.getTime()}
              last={i === DATE_DAYS - 1}
              onPress={() => {
                setDay(d);
                setPickDay(false);
              }}
              testID={`composer-day-${i}`}
            />
          );
        })}
      </Sheet>
    </Sheet>
  );
}

function NoteLine({ icon, text, first = false }: { icon: IconName; text: string; first?: boolean }) {
  return (
    <View style={[styles.note, first && styles.noteFirst]}>
      <Icon name={icon} size={14} color={colors.mute} />
      <Text style={styles.noteText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  danger: { color: colors.danger },
  ph: { color: colors.placeholder },
  pk: { gap: 10 },
  pkBtn: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringIb },
  pkOn: { borderColor: colors.ink },
  ti: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pkT: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20, color: colors.ink },
  pkD: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.mute },
  hd: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hdT: { flex: 1, minWidth: 0, textAlign: 'center', fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: colors.ink },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  whoName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  aud: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5, minHeight: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.line2, borderWidth: 1, borderColor: colors.ringIb },
  audText: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.ink },
  whoWrap: { zIndex: 10 },
  title: { marginTop: 14, paddingVertical: 10, fontFamily: fonts.display, fontSize: 20, lineHeight: 25, letterSpacing: -0.2, color: colors.ink, borderBottomWidth: 1, borderBottomColor: colors.line },
  titleBad: { borderBottomColor: colors.danger },
  body: { minHeight: 120, marginTop: 6, paddingVertical: 10, fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.ink },
  bodyBad: { borderBottomWidth: 1.5, borderBottomColor: colors.danger },
  cnt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cntText: { marginLeft: 'auto', fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.mute },
  evg: { marginTop: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.ringIb, overflow: 'hidden' },
  evr: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  evrLast: { borderBottomWidth: 0 },
  evrBad: { backgroundColor: colors.dangerTint },
  evLabel: { width: 96, fontFamily: fonts.bodyMedium, fontSize: 14.5, color: colors.ink },
  evVal: { flex: 1, minWidth: 0, textAlign: 'right', fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  evInput: { flex: 1, minWidth: 0, minHeight: MIN_TOUCH, textAlign: 'right', fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  note: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  noteFirst: { marginTop: 8 },
  noteText: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  att: { flexDirection: 'row', gap: 8, marginTop: 16 },
  attCell: { flex: 1, aspectRatio: 1, maxWidth: '25%' },
  attImg: { width: '100%', height: '100%', borderRadius: radius.tile },
  attX: { position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.white },
  cbar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  picWrap: { marginTop: 16, gap: 8 },
  picLabel: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18, color: colors.ink },
  picField: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: MIN_TOUCH + 4, paddingHorizontal: 14, borderRadius: radius.input, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringIb },
  picCount: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.mute },
  picOff: { opacity: 0.45 },
  picText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
});
