import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { categoryLabel } from '@/domain/categories';
import { useActiveCategories } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useMyAgreements, useUnreadConversationCount, useUnreadNotificationCount } from '@/api/queries';
import { nextAgreement } from '@/components/oppdrag/HomeParts';
import { formatTime } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { useSeniorMode } from '@/lib/seniorMode';
import { colors, fonts, radius, safeTopExtra, screenPadding, shadow, sizes, type CategoryId } from '@/theme/theme';
import { Avatar, FadeUp, Icon, PressableScale, Screen, Sheet, type IconName } from '@/components/ui';

const t = nb.hjem27.enkel;

/** The help people ask neighbours for most, first; only those the admin has switched on are shown. */
const FIRST: CategoryId[] = ['handling', 'snomaking', 'hage', 'data', 'transport', 'montering', 'rengjoring', 'ved'];
const CATEGORY_ROWS = 6;
/** Far bigger than 44 pt: easy to hit with a shaky hand. */
const TILE_MIN_H = 180;
const ROW_MIN_H = 68;

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** «Lør kl. 10», «I dag kl. 14:30», «I morgen kl. 9» – a whole hour without «:00». */
function whenLabel(iso: string, now: Date): string {
  const at = new Date(iso);
  const time = formatTime(iso).replace(/^0/, '').replace(/:00$/, '');
  const day = sameDay(at, now)
    ? t.today
    : sameDay(at, new Date(now.getTime() + 86_400_000))
      ? t.tomorrow
      : at.toLocaleDateString('nb-NO', { weekday: 'short' }).replace('.', '').replace(/^./, (c) => c.toUpperCase()).slice(0, 3);
  return t.when(day, time);
}

/**
 * «Enkel visning» (design/2027/screens/EnkelVisning.dc.html): six big tiles instead of Hjem, for adults who
 * turned it on in Innstillinger. «Be om hjelp» asks for the category, then starts the normal oppdrag wizard.
 */
export function SeniorHomeScreen() {
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  const [, setSenior] = useSeniorMode();
  const active = useActiveCategories();
  const unreadMessages = useUnreadConversationCount();
  const unreadNotifications = useUnreadNotificationCount();
  const [now] = useState(() => new Date());
  const next = nextAgreement(useMyAgreements().data, now);
  const [helpOpen, setHelpOpen] = useState(false);
  const cats = FIRST.filter((c) => active.includes(c)).slice(0, CATEGORY_ROWS);
  const first = me.displayName.split(' ')[0];

  const start = (cat?: CategoryId) => {
    haptics.light();
    setHelpOpen(false);
    safePush(cat ? `/legg-ut?kategori=${cat}` : '/legg-ut');
  };

  return (
    <Screen scroll spacer="nav" contentStyle={{ paddingTop: insets.top + safeTopExtra + 8 }}>
      <View style={styles.px}>
        <View style={styles.helloRow}>
          <Text style={styles.hello} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {t.hello(first)}
          </Text>
          {/* rule 9: the avatar goes to the profile on every main screen */}
          <Pressable accessibilityRole="button" accessibilityLabel={t.profile} onPress={() => safePush('/profil')} hitSlop={4}>
            <Avatar initials={me.initials} uri={me.avatarUrl} me size={sizes.minTouch} />
          </Pressable>
        </View>
        <Text style={styles.ask}>{t.ask}</Text>
      </View>

      <FadeUp style={[styles.px, styles.grid]}>
        <View accessibilityRole="menu" accessibilityLabel={t.ask} style={styles.gridInner}>
          <Tile icon="hand" label={t.help} ink onPress={() => setHelpOpen(true)} />
          <Tile icon="msg" label={t.messages} count={unreadMessages} a11y={t.messagesA11y(unreadMessages)} onPress={() => safePush('/innboks')} />
          <Tile icon="cal" label={t.agreements} sub={next?.scheduledAt ? whenLabel(next.scheduledAt, now) : undefined} onPress={() => safePush('/avtaler')} />
          <Tile
            icon="bell"
            label={t.notifications}
            count={unreadNotifications}
            a11y={t.notificationsA11y(unreadNotifications)}
            onPress={() => safePush('/varsler')}
          />
          <Tile icon="info" label={t.helpCentre} onPress={() => safePush('/hjelp')} />
          <Tile icon="grid" label={t.normal} a11y={t.normalA11y} onPress={() => setSenior(false)} />
        </View>
      </FadeUp>

      <Sheet visible={helpOpen} onClose={() => setHelpOpen(false)} title={t.sheetTitle} testID="enkel-help">
        <View style={styles.group} accessibilityLabel={t.sheetA11y}>
          {[...cats.map((c) => ({ key: c as string, icon: c as IconName, label: categoryLabel(c), cat: c as CategoryId | undefined })), { key: 'other', icon: 'plus' as IconName, label: t.other, cat: undefined }].map(
            (row, i) => (
              <Pressable
                key={row.key}
                accessibilityRole="link"
                onPress={() => start(row.cat)}
                style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, pressed && styles.pressed]}
              >
                <Icon name={row.icon} size={26} color={colors.ink} />
                <Text style={styles.rowText} numberOfLines={2}>
                  {row.label}
                </Text>
                <Icon name="right" size={22} color={colors.mute} />
              </Pressable>
            ),
          )}
        </View>
      </Sheet>
    </Screen>
  );
}

/** `.ev-tile` – icon top-left, label at the bottom, a red count top-right; the first one is ink. */
function Tile({
  icon,
  label,
  sub,
  count,
  ink = false,
  a11y,
  onPress,
}: {
  icon: IconName;
  label: string;
  sub?: string;
  count?: number;
  ink?: boolean;
  a11y?: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={a11y ?? (sub ? `${label}, ${sub}` : label)}
      onPress={onPress}
      scaleTo={0.97}
      style={[styles.tile, ink ? styles.tileInk : shadow.card]}
    >
      <Icon name={icon} size={32} color={ink ? colors.lime : colors.ink} />
      {count ? (
        <View style={styles.count}>
          <Text style={styles.countText}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
      <View>
        <Text style={[styles.tileLabel, ink && styles.white]}>{label}</Text>
        {sub ? <Text style={styles.tileSub}>{sub}</Text> : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  helloRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  // `.t-hero` at 44 px
  hello: { flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: 44, lineHeight: 45, letterSpacing: -1.76, color: colors.ink },
  ask: { fontFamily: fonts.bodyMedium, fontSize: 21, lineHeight: 27.3, color: colors.mute, marginTop: 10 },
  grid: { marginTop: 28 },
  gridInner: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    // two columns with the 12 px gap between them
    width: '47.9%',
    flexGrow: 1,
    minHeight: TILE_MIN_H,
    paddingVertical: 20,
    paddingHorizontal: 18,
    borderRadius: radius.xl - 4,
    backgroundColor: colors.white,
    justifyContent: 'space-between',
    gap: 12,
  },
  tileInk: { backgroundColor: colors.ink },
  tileLabel: { fontFamily: fonts.bodySemi, fontSize: 22, lineHeight: 25.3, letterSpacing: -0.33, color: colors.ink },
  tileSub: { fontFamily: fonts.body, fontSize: 16, lineHeight: 20.8, color: colors.mute, marginTop: 6 },
  white: { color: colors.white },
  count: {
    position: 'absolute',
    top: 18,
    right: 18,
    minWidth: 30,
    height: 30,
    paddingHorizontal: 9,
    borderRadius: 15,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 20, color: colors.white },
  group: { borderRadius: radius.l, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', backgroundColor: colors.white },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: ROW_MIN_H, paddingHorizontal: 18 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  rowText: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 19, lineHeight: 23.75, color: colors.ink },
  pressed: { backgroundColor: colors.fill },
});
