import { useEffect, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ListRenderItem,
  type RefreshControlProps,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Image } from './Image';
import { BlurView } from 'expo-blur';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useIsOffline } from '@/lib/offline';
import { colors, fonts, safeTopExtra, screenPadding, sizes, text } from '@/theme/theme';
import { Avatar } from './Avatar';
import { IconButton } from './IconButton';
import { KommuneBanner } from '../KommuneBanner';
import { plural } from '@/i18n/plural';
import nb from '@/i18n/nb';

const logo = require('../../../assets/logo-icon.png');

export type ScreenProps = {
  children: ReactNode;
  /** `.phone.white` – white background instead of `bg`. */
  white?: boolean;
  /** Wrap children in a ScrollView (`.scroll`). */
  scroll?: boolean;
  /**
   * A band in the page colour behind the clock and battery, for a page whose title scrolls with it (Fellesskap,
   * Meg): without it the content slides up under the status bar on iPhone (TestFlight 2027-01-01).
   */
  statusCover?: boolean;
  /** Bottom spacer: `nav` = 128 (floating tab bar), `foot` = 140 (sticky footer). */
  spacer?: 'nav' | 'foot' | 'none';
  /** Header rendered above the scroll area (stays put). */
  header?: ReactNode;
  /** Absolute footer (StickyFooter) rendered over the content. */
  footer?: ReactNode;
  scrollProps?: ScrollViewProps;
  /** Ref to the ScrollView (with `scroll`), e.g. to jump back to the top. */
  scrollRef?: RefObject<ScrollView | null>;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * `.gray` in design/screens/Tilstander.dc.html: while the phone is offline the
 * content is what was last saved, so it is shown greyed out (the header and
 * footer stay as they are). Fades over .5 s both ways.
 */
function CachedContent({ children }: { children: ReactNode }) {
  const offline = useIsOffline();
  const p = useSharedValue(offline ? 1 : 0);
  useEffect(() => {
    p.set(withTiming(offline ? 1 : 0, { duration: 500 }));
  }, [offline, p]);
  const dim = useAnimatedStyle(() => ({ opacity: 1 - 0.45 * p.value }));
  return <Animated.View style={[styles.flex, dim, offline && styles.gray]}>{children}</Animated.View>;
}

/** `.phone` + `.scroll` – screen container. Headers handle the top safe area. */
export function Screen({
  children,
  white = false,
  scroll = false,
  spacer = 'none',
  header,
  footer,
  scrollProps,
  scrollRef,
  contentStyle,
  testID,
  statusCover = false,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  const bottom =
    spacer === 'nav' ? sizes.spacerNav + insets.bottom : spacer === 'foot' ? sizes.spacerFoot + insets.bottom : 0;
  // Android draws edge-to-edge, so the window no longer shrinks for the keyboard: the screen lifts itself
  // and the scroll view keeps the focused field in view. iOS does this with automaticallyAdjustKeyboardInsets.
  // The footer button is hidden while typing on Android, as the keyboard covers it on iOS – it would
  // otherwise take the little room left above the keyboard (Legg ut steg 7).
  const android = Platform.OS === 'android';
  const Root = android ? KeyboardAvoidingView : View;
  return (
    <Root
      testID={testID}
      behavior={android ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: white ? colors.white : colors.bg }]}
    >
      {header}
      {/* no kommune on the profile: asked for under the header of every screen */}
      {header ? <KommuneBanner /> : null}
      <CachedContent>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          // iOS: keep the focused field (e.g. the price) above the keyboard.
          automaticallyAdjustKeyboardInsets
          {...scrollProps}
          // only set when there is a nav/foot spacer, so a screen's own paddingBottom in contentStyle is kept
          contentContainerStyle={[contentStyle, bottom ? { paddingBottom: bottom } : null]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, contentStyle, bottom ? { paddingBottom: bottom } : null]}>{children}</View>
      )}
      </CachedContent>
      {statusCover && insets.top ? (
        <View pointerEvents="none" testID="status-cover" style={[styles.statusCover, { height: insets.top, backgroundColor: white ? colors.white : colors.bg }]} />
      ) : null}
      {android && keyboard ? null : footer}
    </Root>
  );
}

/** Rows rendered at first and added per "page" as the list nears its end. */
export const LIST_PAGE = 20;

/**
 * How many rows of a long list to render: one page at first, one more per `more()`, never more
 * than there are. A new `resetKey` (filter, search) starts from the first page again.
 */
export function useListPaging(length: number, resetKey = '') {
  const [paging, setPaging] = useState({ key: resetKey, n: LIST_PAGE });
  const n = paging.key === resetKey ? paging.n : LIST_PAGE;
  if (paging.key !== resetKey) setPaging({ key: resetKey, n: LIST_PAGE });
  const shown = Math.min(n, length);
  const more = () => {
    if (n < length) setPaging({ key: resetKey, n: n + LIST_PAGE });
  };
  return { shown, more };
}

export type ListScreenProps<T> = {
  /** lets the screen scroll its list (tap the tab you're on → back to the top) */
  listRef?: RefObject<FlatList<T> | null>;
  data: readonly T[];
  renderItem: ListRenderItem<T>;
  keyExtractor: (item: T, index: number) => string;
  /** Everything above the rows (title, filters …) – scrolls with the list. */
  listHeader?: ReactElement | null;
  /** Shown instead of rows when `data` is empty (also the loading skeleton / error). */
  empty?: ReactElement | null;
  /** Below the last row. */
  listFooter?: ReactElement | null;
  /** Space between rows. */
  gap?: number;
  white?: boolean;
  spacer?: 'nav' | 'foot' | 'none';
  header?: ReactNode;
  footer?: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Change it to start again from the first page (a new filter or search). */
  resetKey?: string;
  /** 'on-drag' closes the keyboard when the list is scrolled (Søk). */
  keyboardDismissMode?: 'none' | 'on-drag' | 'interactive';
  /**
   * The screen pages its rows itself (e.g. Varsler: rows inside day cards, see useListPaging).
   * Then every item in `data` is rendered and this is called near the end.
   */
  onEndReached?: () => void;
  testID?: string;
};

/**
 * `Screen` for long lists: the same frame (header, kommune banner, offline grey, footer), but the rows
 * live in a FlatList, so only what is on screen is drawn. Rows arrive `LIST_PAGE` at a time as the
 * person scrolls, which keeps the first paint fast on a list of hundreds.
 */
export function ListScreen<T>({
  listRef,
  data,
  renderItem,
  keyExtractor,
  listHeader,
  empty,
  listFooter,
  gap = 12,
  white = false,
  spacer = 'none',
  header,
  footer,
  refreshControl,
  resetKey = '',
  keyboardDismissMode,
  onEndReached,
  testID,
}: ListScreenProps<T>) {
  const insets = useSafeAreaInsets();
  const { shown, more } = useListPaging(data.length, resetKey);
  const bottom =
    spacer === 'nav' ? sizes.spacerNav + insets.bottom : spacer === 'foot' ? sizes.spacerFoot + insets.bottom : 0;
  return (
    <View testID={testID} style={[styles.screen, { backgroundColor: white ? colors.white : colors.bg }]}>
      {header}
      {header ? <KommuneBanner /> : null}
      <CachedContent>
        <FlatList
          ref={listRef}
          data={onEndReached ? data : data.slice(0, shown)}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={empty}
          ListFooterComponent={listFooter}
          ItemSeparatorComponent={gap ? () => <View style={{ height: gap }} /> : undefined}
          onEndReached={onEndReached ?? more}
          onEndReachedThreshold={0.6}
          initialNumToRender={10}
          windowSize={9}
          removeClippedSubviews
          refreshControl={refreshControl}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={keyboardDismissMode}
          contentContainerStyle={{ paddingBottom: bottom }}
        />
      </CachedContent>
      {footer}
    </View>
  );
}

export type MainHeaderProps = {
  /** Current user's initials / photo for the avatar button. */
  initials: string;
  avatarUri?: string | null;
  /** Red dot on the bell. */
  unread?: boolean;
  unreadCount?: number;
  /** testID for the bell dot (tests). */
  dotTestID?: string;
  onBell: () => void;
  onAvatar: () => void;
  onLogo?: () => void;
};

/** `.topbar` – logo + "MinNabo" left; bell (dot) and avatar right. */
export function MainHeader({ initials, avatarUri, unread, unreadCount, dotTestID, onBell, onAvatar, onLogo }: MainHeaderProps) {
  const insets = useSafeAreaInsets();
  const bellLabel = unreadCount ? `Varsler, ${plural(unreadCount, 'ulest', 'uleste')}` : 'Varsler';
  return (
    <View style={[styles.topbar, { paddingTop: insets.top + safeTopExtra }]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={nb.a11y.home}
        onPress={onLogo}
        disabled={!onLogo}
        style={styles.brand}
      >
        <Image source={logo} style={styles.logo} />
        <Text style={text.brand}>MinNabo</Text>
      </Pressable>
      <View style={styles.tbr}>
        <IconButton icon="bell" accessibilityLabel={bellLabel} dot={unread} dotTestID={dotTestID} onPress={onBell} />
        <Pressable accessibilityRole="button" accessibilityLabel={nb.a11y.openProfile} onPress={onAvatar} style={styles.avbtn}>
          <Avatar initials={initials} uri={avatarUri} me size={40} />
        </Pressable>
      </View>
    </View>
  );
}

export type SubHeaderProps = {
  title?: string;
  /** Small mute line under the title (`.navbar .title small`). */
  subtitle?: string;
  /** Back button handler. Omit to hide the back button. */
  onBack?: () => void;
  /** Use an X instead of the back arrow (modal flows). */
  close?: boolean;
  /** Right slot (40 wide), e.g. an IconButton "Flere valg" (`variant="flat"`). */
  right?: ReactNode;
  /** Several actions on the right (`.xtop .acts`, gap 4); the left slot grows to the same width so the title stays centred. */
  actions?: ReactNode;
  /** Width of both side slots (default 40; Jobbdag uses 96 for the live pill). */
  sideWidth?: number;
  /**
   * The title is the screen's one `accessibilityRole="header"` (default). Pass false when the screen has its own
   * header further down (Profil: the person's name), so there is exactly one per screen.
   */
  titleIsHeader?: boolean;
  /** `.navbar.line` – hairline under the bar. */
  line?: boolean;
  /** `.navbar.white` – white bar (on white pages such as Chat). */
  white?: boolean;
  /** Put the header over content (transparent), e.g. on photo galleries. */
  style?: StyleProp<ViewStyle>;
};

/**
 * `.xtop` (final 2027) – 52 high, white: a flat 40 pt back chevron (44 pt tap) labelled «Tilbake», the centred
 * 17/700 title (the screen's header), actions on the right. `line` = the hairline under the bar.
 */
export function SubHeader({ title, subtitle, onBack, close = false, right, actions, sideWidth, line = false, white = true, titleIsHeader = true, style }: SubHeaderProps) {
  const [actsWidth, setActsWidth] = useState(0);
  const w = sideWidth ?? Math.max(sizes.iconButton, actsWidth);
  const side = [styles.side, { width: w }];
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.subbar, { paddingTop: insets.top, minHeight: sizes.topBar + insets.top }, line && styles.navLine, white && styles.navWhite, style]}>
      <View style={side}>
        {onBack ? (
          <IconButton icon={close ? 'x' : 'left'} variant="flat" accessibilityLabel={close ? nb.common.close : nb.a11y.back} onPress={onBack} />
        ) : null}
      </View>
      <View style={styles.title}>
        {/* shrinks to fit before it cuts: with large text and two buttons on the right it read «Oppslagst…» (2026-11-18) */}
        <Text
          style={[text.topTitle, styles.centerText]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          accessibilityRole={titleIsHeader ? 'header' : undefined}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.navSub, styles.centerText]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actions ? (
        <View style={styles.topActs} onLayout={(e) => setActsWidth(Math.ceil(e.nativeEvent.layout.width))}>
          {actions}
        </View>
      ) : (
        <View style={[side, styles.sideEnd]}>{right}</View>
      )}
    </View>
  );
}

export type LargeHeaderProps = {
  title: string;
  /** Icon buttons on the right (`.hdr .acts`, usually `variant="card"`). */
  actions?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** `.hdr` – the tab pages' big Bricolage 32 title with actions on the right (Meldinger, Fellesskap, Meg). */
export function LargeHeader({ title, actions, style }: LargeHeaderProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hdr, { paddingTop: insets.top + safeTopExtra + 18 }, style]}>
      <Text style={[text.h1, styles.flex]} accessibilityRole="header" numberOfLines={2}>
        {title}
      </Text>
      {actions ? <View style={styles.acts}>{actions}</View> : null}
    </View>
  );
}

/** `.foot` – absolute bottom bar, white 96 % + blur, hairline on top. Children stack with gap 10. */
export function StickyFooter({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.foot, { paddingBottom: Math.max(30, insets.bottom + 14) }, style]}>
      <BlurView intensity={40} tint="light" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.footBg]} />
      {children}
    </View>
  );
}

export type ActionBarProps = {
  /** Bold line on the left, usually the price («ca. 400 kr»). */
  title?: string;
  /** Small mute line under it («Avtales direkte»). */
  sub?: string;
  /** Anything else on the left instead of title/sub (Rediger profil: «Ulagrede endringer» + «Forkast»). */
  left?: ReactNode;
  /** The button(s) on the right. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** `.actionbar` – bottom bar with price + note on the left and the main button on the right. */
export function ActionBar({ title, sub, left, children, style }: ActionBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.foot, styles.abar, { paddingBottom: Math.max(30, insets.bottom + 14) }, style]}>
      <BlurView intensity={40} tint="light" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.footBg]} />
      {left ? <View style={styles.abL}>{left}</View> : null}
      {!left && (title || sub) ? (
        <View style={styles.abL}>
          {title ? (
            <Text style={styles.abTitle} numberOfLines={1}>
              {title}
            </Text>
          ) : null}
          {sub ? (
            <Text style={styles.abSub} numberOfLines={2}>
              {sub}
            </Text>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** `.foot .fr` – horizontal button row inside a StickyFooter. */
export function FooterRow({ children }: { children: ReactNode }) {
  return <View style={styles.fr}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  statusCover: { position: 'absolute', top: 0, left: 0, right: 0 },
  flex: { flex: 1 },
  gray: { filter: [{ grayscale: 1 }] },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: screenPadding,
    paddingBottom: 10,
    zIndex: 5,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: sizes.minTouch },
  logo: { width: 34, height: 34 },
  tbr: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avbtn: { width: sizes.minTouch, height: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
  // `.xtop`: 52 high, padding 0 8, gap 4
  subbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    zIndex: 5,
  },
  navLine: { boxShadow: `0 1px 0 ${colors.line}` },
  navWhite: { backgroundColor: colors.white },
  navSub: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.25, color: colors.mute, marginTop: 2 },
  centerText: { textAlign: 'center' },
  hdr: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingBottom: 14 },
  acts: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  side: { width: sizes.iconButton, height: sizes.iconButton },
  sideEnd: { alignItems: 'flex-end', justifyContent: 'center' },
  topActs: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { flex: 1, minWidth: 0 },
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: 10,
    zIndex: 15,
    overflow: 'hidden',
  },
  footBg: { backgroundColor: colors.footBg },
  fr: { flexDirection: 'row', gap: 10 },
  abar: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  abL: { flex: 1, minWidth: 0 },
  abTitle: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 20.6, color: colors.ink },
  abSub: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.9, color: colors.mute },
});
