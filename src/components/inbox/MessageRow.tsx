import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { MessageDelivery } from '@/domain/types';
import { Image } from '@/components/ui/Image';
import { colors, fonts, radius, shadow, sizes } from '@/theme/theme';
import { Avatar, Icon, PhotoSlot, StatusTag, Tile, VerifiedIcon, type IconName, type StatusTagTone } from '@/components/ui';
import type { SwipeAction } from '@/components/SwipeRow';

const t = nb.meld27.meldinger;
const logo = require('../../../assets/logo-icon.png');

export type MessageRowThumb =
  | { kind: 'photo'; uri?: string; icon: IconName }
  | { kind: 'tile'; icon: IconName }
  | { kind: 'official' };

export type MessageRowProps = {
  thumb: MessageRowThumb;
  /** the other person's face in the thumb's corner (`.ml-face`) */
  face?: { initials: string; uri?: string; seed: string };
  name: string;
  verified?: boolean;
  time: string;
  unread: boolean;
  /** the number in the ink badge; 1 when unknown */
  unreadCount?: number;
  /** the last line: plain text, «skriver …», or «Utkast: …» */
  preview: string;
  typing?: boolean;
  draft?: string;
  /** my last message: one tick sendt, two levert, two in blue lest */
  delivery?: MessageDelivery;
  /** the newest message looks like a scam: a red warning before it */
  warn?: boolean;
  muted?: boolean;
  pinned?: boolean;
  /** third line: a status tag with a dot, or a quiet line (`.ml-st`) */
  status?: { label: string; tone?: StatusTagTone; plain?: boolean };
  selecting?: boolean;
  selected?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
  /** `.ml-opt` – the «…» that appears on hover (web); the same menu as a long press */
  onMore?: () => void;
  moreLabel?: string;
  /** the swipe actions again, as accessibility actions for people who can't swipe */
  actions?: SwipeAction[];
  testID?: string;
};

/** `.ml-row` (Meldinger 2027) – 56 px thumb with a face, name and time, last message, status line. */
export function MessageRow(props: MessageRowProps) {
  const { thumb, face, name, verified, time, unread, unreadCount, preview, typing, draft, delivery, warn, muted, pinned, status } = props;
  const [hover, setHover] = useState(false);
  const n = Math.max(unreadCount ?? 1, 1);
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
        style={({ pressed }) => [styles.cv, pressed && styles.pressed]}
      >
        {props.selecting ? (
          <View style={[styles.sel, props.selected && styles.selOn]}>
            {props.selected ? <Icon name="check" size={14} color={colors.white} strokeWidth={3} /> : null}
          </View>
        ) : null}
        <View style={styles.th}>
          {thumb.kind === 'official' ? (
            <View style={styles.logoBox}>
              <Image source={logo} style={styles.logo} accessibilityIgnoresInvertColors />
            </View>
          ) : thumb.kind === 'photo' && thumb.uri ? (
            <PhotoSlot uri={thumb.uri} icon={thumb.icon} width={56} height={56} rounded={radius.tile56} />
          ) : (
            <Tile icon={thumb.icon} size={56} tone="white" />
          )}
          {face ? (
            <View style={styles.face}>
              <Avatar initials={face.initials} uri={face.uri} seed={face.seed} size={24} />
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          <View style={styles.l1}>
            <Text style={[styles.name, unread && styles.nameUnread]} numberOfLines={1}>
              {name}
            </Text>
            {verified ? <VerifiedIcon size={16} /> : null}
            <Text style={[styles.time, unread && styles.timeUnread]}>{time}</Text>
          </View>
          <View style={styles.l2}>
            {delivery ? (
              <View accessible accessibilityLabel={nb.inbox.receipt[delivery]}>
                <Icon name={delivery === 'SENT' ? 'check' : 'checks'} size={16} color={delivery === 'READ' ? colors.blue : colors.mute} />
              </View>
            ) : null}
            {warn ? <Icon name="alert" size={16} color={colors.danger} /> : null}
            {typing ? (
              <Text style={[styles.pv, styles.typing]} numberOfLines={1}>
                {t.typing}
              </Text>
            ) : draft ? (
              <Text style={styles.pv} numberOfLines={1}>
                <Text style={styles.draft}>{t.draft}</Text> {draft}
              </Text>
            ) : (
              <Text style={[styles.pv, unread && styles.pvUnread]} numberOfLines={1}>
                {preview}
              </Text>
            )}
            {muted ? <Icon name="belloff" size={16} color={colors.mute} /> : null}
            {pinned ? <Icon name="pinned" size={16} color={colors.mute} /> : null}
            {unread ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{n > 99 ? '99+' : n}</Text>
              </View>
            ) : null}
          </View>
          {status ? (
            status.plain ? (
              <Text style={styles.st} numberOfLines={1}>
                {status.label}
              </Text>
            ) : (
              <StatusTag label={status.label} tone={status.tone} style={styles.tag} />
            )
          ) : null}
        </View>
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

/** One row of the search hits (`.ml-hit`): face, name and time, the message with the word marked. */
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
  let line: ReactNode = text;
  if (i >= 0)
    line = (
      <>
        {(from ? '…' : '') + text.slice(from, i)}
        <Text style={styles.mark}>{text.slice(i, i + needle.length)}</Text>
        {text.slice(i + needle.length)}
      </>
    );
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${name}: ${text}`} onPress={onPress} style={({ pressed }) => [styles.hit, pressed && styles.pressed]}>
      <Avatar initials={initials} uri={uri} seed={seed} size={44} />
      <View style={styles.body}>
        <View style={styles.l1}>
          <Text style={[styles.name, styles.hitName]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.time}>{when}</Text>
        </View>
        <Text style={styles.pv} numberOfLines={1}>
          {line}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  cv: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 10, paddingHorizontal: 20, minHeight: 86 },
  pressed: { backgroundColor: colors.pressTint },
  th: { width: 56, height: 56 },
  logoBox: { width: 56, height: 56, borderRadius: radius.tile56, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  logo: { width: '60%', height: '60%' },
  face: { position: 'absolute', right: -7, bottom: -7, borderRadius: 14, borderWidth: 2.5, borderColor: colors.bg },
  body: { flex: 1, minWidth: 0, gap: 3 },
  l1: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  name: { flexShrink: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 20, letterSpacing: -0.16, color: colors.ink },
  nameUnread: { fontFamily: fonts.bodySemi },
  hitName: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 15.5 },
  time: { marginLeft: 'auto', paddingLeft: 8, fontFamily: fonts.body, fontSize: 13, lineHeight: 16, color: colors.mute },
  timeUnread: { fontFamily: fonts.bodySemi, color: colors.ink },
  l2: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0, minHeight: 20 },
  pv: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 19, color: colors.mute },
  pvUnread: { fontFamily: fonts.bodyMedium, color: colors.ink },
  typing: { fontFamily: fonts.bodyMedium, color: colors.ok },
  draft: { fontFamily: fonts.bodyMedium, color: colors.danger },
  badge: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', marginLeft: 2 },
  badgeText: { fontFamily: fonts.bodySemi, fontSize: 11.5, lineHeight: 20, color: colors.white },
  st: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 17, color: colors.mute },
  tag: { alignSelf: 'flex-start' },
  sel: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.control, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  selOn: { backgroundColor: colors.ink, borderColor: colors.ink },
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
  hit: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingHorizontal: 20, minHeight: 68 },
  mark: { backgroundColor: colors.searchMark, color: colors.ink },
});
