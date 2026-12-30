import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { MessageDelivery } from '@/domain/types';
import { Image } from '@/components/ui/Image';
import { colors, fonts, radius, shadow, sizes } from '@/theme/theme';
import { Avatar, Icon, Pill, type IconName } from '@/components/ui';
import type { SwipeAction } from '@/components/SwipeRow';

const t = nb.meld27.meldinger;
const tx = nb.main.meld;
const logo = require('../../../assets/logo-icon.png');

/** `.st-ok/.st-new/.st-wait/.st-mute/.st-bad/.st-blue` – the colour of the status line under the message */
export type MessageTone = 'ok' | 'new' | 'wait' | 'mute' | 'bad' | 'blue';
const TONE: Record<MessageTone, string> = {
  ok: colors.ok,
  new: colors.limeD,
  wait: colors.warn,
  mute: colors.mute,
  bad: colors.danger,
  blue: colors.blue,
};

/** The round picture on the left: the other person, or a group's photo / icon (a deleted user gets an icon too). */
export type MessageRowAvatar = { kind: 'person'; initials: string; uri?: string; seed: string } | { kind: 'icon'; icon: IconName; uri?: string };

export type MessageRowProps = {
  avatar: MessageRowAvatar;
  /** the oppdrag's photo in the avatar's corner (`.th`) */
  corner?: string;
  name: string;
  time: string;
  unread: boolean;
  /** the number in the ink badge; 1 when unknown */
  unreadCount?: number;
  /** the last line: plain text, «skriver …», or «Utkast: …»; empty → «Ingen meldinger ennå» in italics */
  preview: string;
  /** the last message was a photo: an image icon before the text */
  image?: boolean;
  typing?: boolean;
  draft?: string;
  /** my last message: one tick sendt, two levert, two in blue lest */
  delivery?: MessageDelivery;
  /** the newest message looks like a scam: a red warning before it */
  warn?: boolean;
  muted?: boolean;
  pinned?: boolean;
  /** a deleted user: the name in grey */
  gone?: boolean;
  /** the coloured line with a dot (`.st`) */
  status?: { label: string; tone: MessageTone };
  /** the search word, marked in the preview (`.ms-hit`) */
  needle?: string;
  selecting?: boolean;
  selected?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
  /** the «…» that appears on hover (web); the same menu as a long press */
  onMore?: () => void;
  moreLabel?: string;
  /** the swipe actions again, as accessibility actions for people who can't swipe */
  actions?: SwipeAction[];
  testID?: string;
};

/** «… snø …» with the word on a lime tint; a preview without the word is left as it is. */
function marked(textValue: string, needle?: string): ReactNode {
  if (!needle) return textValue;
  const i = textValue.toLowerCase().indexOf(needle.toLowerCase());
  if (i < 0) return textValue;
  return (
    <>
      {textValue.slice(0, i)}
      <Text style={styles.mark}>{textValue.slice(i, i + needle.length)}</Text>
      {textValue.slice(i + needle.length)}
    </>
  );
}

/** `.ms-row` (Ny-Meldinger) – face with the oppdrag's photo in the corner, name and time, one-line message, status line. */
export function MessageRow(props: MessageRowProps) {
  const { avatar, corner, name, time, unread, unreadCount, preview, image, typing, draft, delivery, warn, muted, pinned, status, gone } = props;
  const [hover, setHover] = useState(false);
  const n = Math.max(unreadCount ?? 1, 1);
  const empty = !preview && !typing && !draft;
  return (
    <View style={styles.wrap} testID={props.testID}>
      <Pressable
        accessibilityRole={props.selecting ? 'checkbox' : 'link'}
        accessibilityLabel={props.accessibilityLabel}
        accessibilityState={props.selecting ? { checked: !!props.selected } : undefined}
        accessibilityActions={(props.actions ?? []).map((a) => ({ name: a.key, label: a.label }))}
        onAccessibilityAction={(e) => props.actions?.find((a) => a.key === e.nativeEvent.actionName)?.onPress()}
        onPress={props.onPress}
        onLongPress={props.selecting ? undefined : props.onLongPress}
        delayLongPress={500}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        style={({ pressed }) => [styles.row, (pressed || hover) && styles.pressed]}
      >
        {props.selecting ? (
          <View style={[styles.ck, props.selected && styles.ckOn]}>{props.selected ? <Icon name="check" size={14} color={colors.white} strokeWidth={3} /> : null}</View>
        ) : null}
        <View style={styles.av}>
          {avatar.kind === 'person' ? (
            <Avatar initials={avatar.initials} uri={avatar.uri} seed={avatar.seed} size={sizes.msgFace} />
          ) : avatar.uri ? (
            <Image source={{ uri: avatar.uri }} style={styles.round} accessibilityIgnoresInvertColors />
          ) : (
            <View style={[styles.round, styles.iconAv]}>
              <Icon name={avatar.icon} size={24} color={colors.mute} />
            </View>
          )}
          {corner ? <Image source={{ uri: corner }} style={styles.th} accessibilityIgnoresInvertColors /> : null}
        </View>
        <View style={[styles.tx, unread && styles.txUnread]}>
          <View style={styles.r1}>
            <Text style={[styles.name, unread && styles.nameUnread, gone && styles.nameGone]} numberOfLines={1}>
              {name}
            </Text>
            <View style={styles.timeBox}>
              {muted ? <Icon name="belloff" size={13} color={colors.mute} /> : null}
              {pinned ? (
                <View accessible accessibilityLabel={nb.innboks.filters.pinned}>
                  <Icon name="pinned" size={13} color={colors.mute} />
                </View>
              ) : null}
              <Text style={styles.time}>{time}</Text>
            </View>
          </View>
          <View style={styles.lmRow}>
            {delivery ? (
              <View accessible accessibilityLabel={nb.inbox.receipt[delivery]}>
                <Icon name={delivery === 'SENT' ? 'check' : 'checks'} size={15} color={delivery === 'READ' ? colors.blue : colors.mute} />
              </View>
            ) : null}
            {warn ? <Icon name="alert" size={15} color={colors.danger} /> : null}
            {image && !typing && !draft ? <Icon name="image" size={15} color={unread ? colors.ink : colors.mute} /> : null}
            {/* one line, always (change log round 11): a long message ends in «…» */}
            {typing ? (
              <Text style={[styles.lm, styles.lmUnread]} numberOfLines={1}>
                {t.typing}
              </Text>
            ) : draft ? (
              <Text style={styles.lm} numberOfLines={1}>
                <Text style={styles.draft}>{t.draft}</Text> {draft}
              </Text>
            ) : (
              <Text style={[styles.lm, unread && styles.lmUnread, empty && styles.lmNone]} numberOfLines={1}>
                {empty ? tx.noMessages : marked(preview, props.needle)}
              </Text>
            )}
          </View>
          {status ? (
            <View style={styles.st}>
              <View style={[styles.dot, { backgroundColor: TONE[status.tone] }]} />
              <Text style={[styles.stText, { color: TONE[status.tone] }]} numberOfLines={1}>
                {status.label}
              </Text>
            </View>
          ) : null}
        </View>
        {unread ? (
          <View style={styles.ud}>
            <Text style={styles.udText} maxFontSizeMultiplier={1.2}>
              {n > 99 ? '99+' : n}
            </Text>
          </View>
        ) : null}
      </Pressable>
      {props.onMore && !props.selecting && Platform.OS === 'web' && hover ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={props.moreLabel ?? t.optionsFor(name)}
          onPress={props.onMore}
          onHoverIn={() => setHover(true)}
          style={[styles.opt, shadow.sh2]}
        >
          <Icon name="more" size={22} color={colors.ink} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** `.ms-off` – MinNabo's own thread: warm row, the logo on ink, «Offisiell konto». */
export function OfficialRow({
  time,
  preview,
  unread,
  accessibilityLabel,
  onPress,
  onLongPress,
}: {
  time: string;
  preview: string;
  unread: boolean;
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
      style={({ pressed }) => [styles.off, pressed && styles.offPressed]}
      testID="official-row"
    >
      <View style={styles.logoBox}>
        <Image source={logo} style={styles.logo} accessibilityIgnoresInvertColors />
      </View>
      <View style={styles.offTx}>
        <View style={styles.r1}>
          <Text style={[styles.name, styles.nameUnread]} numberOfLines={1}>
            {nb.minnabo.name}
          </Text>
          <Text style={styles.time}>{time}</Text>
        </View>
        <Text style={[styles.offLine, unread && styles.lmUnread]} numberOfLines={1}>
          {preview}
        </Text>
        <Pill label={tx.official} tone="ink" style={styles.offPill} />
      </View>
    </Pressable>
  );
}

/** One row of the search hits inside messages (`.ml-hit`): face, name and time, the message with the word marked. */
export function HitRow({
  initials,
  uri,
  seed,
  name,
  when,
  text,
  needle,
  onPress,
}: {
  initials: string;
  uri?: string;
  seed: string;
  name: string;
  when: string;
  text: string;
  needle: string;
  onPress: () => void;
}) {
  const i = text.toLowerCase().indexOf(needle.toLowerCase());
  // start a little before the word, so it shows in a long message
  const from = Math.max(0, i - 24);
  const line = i >= 0 ? marked((from ? '…' : '') + text.slice(from), needle) : text;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${name}: ${text}`} onPress={onPress} style={({ pressed }) => [styles.hit, pressed && styles.pressed]}>
      <Avatar initials={initials} uri={uri} seed={seed} size={44} />
      <View style={styles.hitBody}>
        <View style={styles.r1}>
          <Text style={[styles.name, styles.nameUnread]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.time}>{when}</Text>
        </View>
        <Text style={styles.lm} numberOfLines={1}>
          {line}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  // `.ms-row`: padding 14 20, gap 14, top-aligned
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 14, paddingHorizontal: 20 },
  pressed: { backgroundColor: colors.warm },
  ck: { width: 24, height: 24, borderRadius: 12, marginTop: 16, borderWidth: 2, borderColor: colors.control, alignItems: 'center', justifyContent: 'center' },
  ckOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  av: { width: sizes.msgFace, height: sizes.msgFace },
  round: { width: sizes.msgFace, height: sizes.msgFace, borderRadius: sizes.msgFace / 2, backgroundColor: colors.sand },
  iconAv: { alignItems: 'center', justifyContent: 'center' },
  th: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: sizes.msgThumb,
    height: sizes.msgThumb,
    borderRadius: radius.msgThumb,
    borderWidth: 2.5,
    borderColor: colors.white,
    backgroundColor: colors.line,
  },
  // the divider runs under the text only, and reaches to the row's bottom edge
  tx: { flex: 1, minWidth: 0, borderBottomWidth: 1, borderBottomColor: colors.line2, paddingBottom: 14, marginBottom: -14 },
  txUnread: { paddingRight: 28 },
  r1: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, minWidth: 0 },
  name: { flexShrink: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 15.5, lineHeight: 19.4, color: colors.ink },
  nameUnread: { fontFamily: fonts.bodyBold },
  nameGone: { color: colors.mute },
  timeBox: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  time: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16, color: colors.mute },
  lmRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, minWidth: 0 },
  lm: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 19.6, color: colors.mute },
  lmUnread: { fontFamily: fonts.bodyMedium, color: colors.ink },
  lmNone: { fontStyle: 'italic' },
  draft: { fontFamily: fonts.bodyMedium, color: colors.danger },
  mark: { fontFamily: fonts.bodyBold, color: colors.ink, backgroundColor: colors.limeT },
  st: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  stText: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15 },
  // `.ud`: the ink count, right side, level with the message line
  ud: {
    position: 'absolute',
    right: 20,
    top: 42,
    minWidth: sizes.msgBadge,
    minHeight: sizes.msgBadge,
    paddingHorizontal: 6,
    borderRadius: sizes.msgBadge / 2,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  udText: { fontFamily: fonts.bodyBold, fontSize: 11.5, lineHeight: 14, color: colors.white },
  opt: {
    position: 'absolute',
    right: 12,
    top: '50%',
    marginTop: -sizes.minTouch / 2,
    width: sizes.minTouch,
    height: sizes.minTouch,
    borderRadius: sizes.minTouch / 2,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `.ms-off`
  off: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 20, backgroundColor: colors.warm, borderBottomWidth: 1, borderBottomColor: colors.sand },
  offPressed: { backgroundColor: colors.sand },
  logoBox: { width: sizes.msgFace, height: sizes.msgFace, borderRadius: sizes.msgFace / 2, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 30, height: 30 },
  offTx: { flex: 1, minWidth: 0 },
  offLine: { marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 19.6, color: colors.ink },
  offPill: { alignSelf: 'flex-start', marginTop: 6 },
  hit: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingHorizontal: 20, minHeight: 68 },
  hitBody: { flex: 1, minWidth: 0, gap: 3 },
});
