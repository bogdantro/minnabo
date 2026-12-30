/**
 * The building blocks the three final-2027 chats share (Ny-Chat, Ny-MinNabo, Ny-ArrangementChat, `.xch-*` in mnx.css):
 * the white header bar with a face and a name, day labels, grey system lines, the bubble frame with the time under
 * it, the three typing dots and the composer row with the round send button.
 */
import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { isSameDay } from '@/lib/calendar';
import { shortDate } from '@/lib/datetime';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { colors, fonts, hitSlopFor, radius, shadow, sizes } from '@/theme/theme';
import { Icon, IconButton, type IconName } from '@/components/ui';

const X = nb.xChat;
/** A web textarea starts two rows tall; one row like the design, it still grows. */
const WEB_ROWS = Platform.OS === 'web' ? 1 : undefined;
/** The composer's text grows to about five lines, then scrolls (`.xch-in textarea` max-height 110). */
const FIELD_MAX = 110;
/** Under the composer: the home indicator area in the design (`.xch-in` padding-bottom 30). */
const COMPOSER_BOTTOM = 30;
/** The 42 pt send/mic circle gets 1 pt more on each side to reach 44 without growing. */
const SEND_HIT = hitSlopFor(sizes.chatField);

/** Day label over a run of messages: «I dag», «I går», otherwise «Man 14. des» (capital at the start of the line). */
export function chatDayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (isSameDay(d, now)) return X.today;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (isSameDay(d, y)) return X.yesterday;
  const s = shortDate(iso);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ---------- header (`.xch-hd`) ---------- */

/**
 * The header bar: ‹ back, the face and the name (the screen's only header), and one icon button on the right.
 * `onWho` makes the face + name one button (profile, «Om gruppen»).
 */
export function ChatHead({
  onBack,
  face,
  title,
  titleAfter,
  sub,
  onWho,
  whoA11y,
  right,
}: {
  onBack: () => void;
  face: ReactNode;
  title: string;
  /** e.g. the blue «Offisiell konto» tick after «MinNabo» */
  titleAfter?: ReactNode;
  sub?: string;
  onWho?: () => void;
  whoA11y?: string;
  right?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const body = (
    <>
      {face}
      <View style={styles.whoText}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          {titleAfter}
        </View>
        {sub ? (
          <Text style={styles.sub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
    </>
  );
  return (
    <View style={[styles.head, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <IconButton icon="left" variant="flat" accessibilityLabel={X.back} onPress={onBack} />
        {onWho ? (
          <Pressable accessibilityLabel={whoA11y} onPress={onWho} style={({ pressed }) => [styles.who, pressed && styles.pressedDim]}>
            {body}
          </Pressable>
        ) : (
          <View style={styles.who}>{body}</View>
        )}
        {right}
      </View>
    </View>
  );
}

/* ---------- day label, system line, time ---------- */

export function ChatDay({ label }: { label: string }) {
  return <Text style={styles.day}>{label}</Text>;
}

/** `.xch-sys` – a grey centred line: «Chatten stenger 9. jan.», «Du delte adressen: …». */
export function ChatSys({ children, icon, right, testID }: { children: ReactNode; icon?: IconName; right?: ReactNode; testID?: string }) {
  return (
    <View style={styles.sys} testID={testID}>
      <Text style={styles.sysText}>
        {icon ? (
          <>
            <Icon name={icon} size={12} color={colors.ink2} />{' '}
          </>
        ) : null}
        {children}
      </Text>
      {right}
    </View>
  );
}

/** `.xm-t` – «18:04» under a bubble; on my side «09:14 · Lest». */
export function ChatTime({ mine, children, tone }: { mine: boolean; children: ReactNode; tone?: 'danger' }) {
  return <Text style={[styles.time, mine ? styles.timeOut : styles.timeIn, tone === 'danger' && styles.timeDanger]}>{children}</Text>;
}

/* ---------- a message row (`.xm`) ---------- */

/**
 * One row: the face (only on the last of a run) and the bubble. `children` is the bubble's content;
 * `bare` drops the bubble look (a photo, a card).
 */
export function ChatRow({
  mine,
  face,
  showFace,
  name,
  children,
  style,
}: {
  mine: boolean;
  face?: ReactNode;
  showFace?: boolean;
  /** `.xm .nm` – the sender's name over the first bubble of a run in a group chat */
  name?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.row, mine && styles.rowOut, style]}>
      {!mine ? <View style={styles.faceBox}>{showFace ? face : null}</View> : null}
      <View style={[styles.col, mine && styles.colOut]}>
        {name}
        {children}
      </View>
    </View>
  );
}

/** `.xm .bb` – grey for them, ink for me; the corner by the face is 6. */
export function bubbleStyle(mine: boolean): StyleProp<ViewStyle> {
  return [styles.bb, mine ? styles.bbOut : styles.bbIn];
}

export function BubbleText({ mine, children }: { mine: boolean; children: ReactNode }) {
  return <Text style={[styles.bbText, mine && styles.bbTextOut]}>{children}</Text>;
}

export function Bubble({ mine, children }: { mine: boolean; children: ReactNode }) {
  return (
    <View style={bubbleStyle(mine)}>
      {typeof children === 'string' ? <BubbleText mine={mine}>{children}</BubbleText> : children}
    </View>
  );
}

/** `.xm .nm` – «Kari Holm» with «Arrangør» in lime after it. */
export function SenderName({ name, tag }: { name: string; tag?: string }) {
  return (
    <Text style={styles.nm} numberOfLines={1}>
      {name}
      {tag ? <Text style={styles.nmTag}>{`  ${tag}`}</Text> : null}
    </Text>
  );
}

/* ---------- typing dots (`.xch-typ`) ---------- */

function Dot({ delay }: { delay: number }) {
  const y = useSharedValue(0);
  const o = useSharedValue(0.35);
  useEffect(() => {
    const beat = (to: number, rest: number) => withDelay(delay, withRepeat(withSequence(withTiming(to, { duration: 360 }), withTiming(rest, { duration: 360 }), withTiming(rest, { duration: 480 })), -1));
    y.set(beat(-3, 0));
    o.set(beat(1, 0.35));
    return () => {
      cancelAnimation(y);
      cancelAnimation(o);
    };
  }, [delay, y, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.get(), transform: [{ translateY: y.get() }] }));
  return <Animated.View style={[styles.dot, anim]} />;
}

export function ChatTyping({ name }: { name: string }) {
  return (
    <View style={styles.typing} accessible accessibilityLabel={X.typing(name)}>
      <Dot delay={0} />
      <Dot delay={200} />
      <Dot delay={400} />
    </View>
  );
}

/* ---------- composer (`.xch-in`) ---------- */

export function ChatInput({
  value,
  onChangeText,
  onSend,
  placeholder,
  left,
  above,
  inField,
  mic,
  onMic,
  inputRef,
  maxLength,
  accessibilityLabel = X.inputLabel,
  sendLabel = X.send,
  busy = false,
  testID,
}: {
  value: string;
  onChangeText: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  /** the «+» on the left (Chat only) */
  left?: ReactNode;
  /** rows over the field: quick replies, «Svarer på: …» */
  above?: ReactNode;
  /** a line inside the field over the text (`.f .rp`) */
  inField?: ReactNode;
  /** with no text the round button is a microphone (Chat) */
  mic?: boolean;
  onMic?: () => void;
  inputRef?: React.Ref<TextInput>;
  maxLength?: number;
  accessibilityLabel?: string;
  sendLabel?: string;
  busy?: boolean;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardVisible();
  const can = !!value.trim() && !busy;
  const showMic = !!mic && !value.trim();
  return (
    <View style={styles.inWrap}>
      {above}
      <View style={[styles.inRow, { paddingBottom: keyboardOpen ? 8 : Math.max(COMPOSER_BOTTOM, insets.bottom + 8) }]}>
        {left}
        <View style={styles.field}>
          {inField}
          <TextInput
            ref={inputRef}
            value={value}
            onChangeText={onChangeText}
            onSubmitEditing={() => can && onSend()}
            // the «Send» key (change log › text fields); Enter sends instead of adding a line
            returnKeyType="send"
            submitBehavior="submit"
            enterKeyHint="send"
            multiline
            numberOfLines={WEB_ROWS}
            maxLength={maxLength}
            placeholder={placeholder}
            placeholderTextColor={colors.mute}
            accessibilityLabel={accessibilityLabel ?? nb.xChat.inputLabel}
            style={styles.input}
            testID={testID}
          />
        </View>
        {showMic ? (
          <Pressable accessibilityRole="button" accessibilityLabel={X.chat.mic} onPress={onMic} hitSlop={SEND_HIT} style={({ pressed }) => [styles.snd, styles.sndMic, pressed && styles.pressed]} testID="voice-record">
            <Icon name="mic" size={19} color={colors.ink} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={sendLabel}
            accessibilityState={{ disabled: !can }}
            disabled={!can}
            onPress={onSend}
            hitSlop={SEND_HIT}
            style={({ pressed }) => [styles.snd, !can && styles.sndOff, pressed && styles.pressed]}
          >
            <Icon name="send" size={19} color={colors.lime} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** The «+» left of the field (`.xch-in .xib`, 42). */
export function ChatPlusButton({ onPress, accessibilityLabel }: { onPress: () => void; accessibilityLabel: string }) {
  return <IconButton icon="plus" variant="flat" accessibilityLabel={accessibilityLabel} onPress={onPress} style={styles.plus} />;
}

/** The thread (`.xch-body`) and the quick-reply chips over the composer (`.xch-qr`). */
export const chatStyles = StyleSheet.create({
  body: { flexGrow: 1, paddingTop: 12, paddingHorizontal: 14, paddingBottom: 12, gap: 3, backgroundColor: colors.white },
  qr: { gap: 8, paddingTop: 8, paddingHorizontal: 14, paddingBottom: 2 },
  qrChip: { minHeight: 34, borderRadius: 17 },
});

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  pressedDim: { opacity: 0.7 },
  head: { backgroundColor: colors.white, zIndex: 5, ...shadow.lineBelow },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: sizes.chatHead, paddingHorizontal: 8 },
  who: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  whoText: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.ink },
  sub: { marginTop: 1, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  day: { alignSelf: 'center', marginTop: 12, marginBottom: 8, fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 12, color: colors.mute },
  sys: { alignSelf: 'center', maxWidth: 300, marginVertical: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.chatSys, backgroundColor: colors.line2, alignItems: 'center', gap: 4 },
  sysText: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 17.5, color: colors.ink2, textAlign: 'center' },
  time: { fontFamily: fonts.body, fontSize: 11, lineHeight: 11, color: colors.mute, marginTop: 2, marginBottom: 6 },
  timeIn: { marginLeft: 40 },
  timeOut: { alignSelf: 'flex-end', marginRight: 4 },
  timeDanger: { color: colors.danger },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '84%' },
  rowOut: { alignSelf: 'flex-end' },
  faceBox: { width: sizes.chatFace, height: sizes.chatFace },
  col: { flexShrink: 1, minWidth: 0, alignItems: 'flex-start' },
  colOut: { alignItems: 'flex-end' },
  bb: { paddingVertical: 9, paddingHorizontal: 13, borderRadius: radius.chatBubble, maxWidth: '100%' },
  bbIn: { backgroundColor: colors.line2, borderBottomLeftRadius: radius.chatTail },
  bbOut: { backgroundColor: colors.ink, borderBottomRightRadius: radius.chatTail },
  bbText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  bbTextOut: { color: colors.white },
  nm: { marginLeft: 12, marginBottom: 4, fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 12, color: colors.mute },
  nmTag: { color: colors.limeDeep },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginLeft: 36, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.chatBubble, backgroundColor: colors.line2 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.control },
  inWrap: { backgroundColor: colors.white },
  inRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingTop: 8, paddingHorizontal: 10, backgroundColor: colors.white, boxShadow: `0 -1px 0 ${colors.line}` },
  plus: { width: sizes.chatField, height: sizes.chatField },
  field: { flex: 1, minWidth: 0, minHeight: sizes.chatField, borderRadius: radius.chatField, backgroundColor: colors.line2, justifyContent: 'center' },
  input: { minWidth: 0, minHeight: sizes.chatField, maxHeight: FIELD_MAX, paddingVertical: 11, paddingHorizontal: 14, fontFamily: fonts.body, fontSize: 15.5, lineHeight: 21, color: colors.ink },
  snd: { width: sizes.chatField, height: sizes.chatField, borderRadius: sizes.chatField / 2, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  sndMic: { backgroundColor: colors.line2 },
  sndOff: { opacity: 0.35 },
});

