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
import { colors, fonts, safeTopExtra, screenPadding, sizes, type CategoryId } from '@/theme/theme';
import { Avatar, Button, FadeUp, Icon, PressableScale, Screen, Sheet, type IconName } from '@/components/ui';

const t = nb.xUtforsk.enkel;

/** The board's five, in its order; when the admin has switched one off the next of these fills in. */
const FIRST: CategoryId[] = ['snomaking', 'handling', 'transport', 'data', 'montering', 'hage', 'rengjoring', 'ved'];
/** Five categories and «Noe annet»: three rows of two. */
const CATEGORY_TILES = 5;
/** `.en-b` – far bigger than 44 pt: easy to hit with a shaky hand. */
const BUTTON_MIN_H = 84;
/** `.en-cat .en-cb` */
const CAT_MIN_H = 112;
/** `.en-sw` and the sheet buttons */
const BIG_BUTTON_H = 58;

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** «Lør kl. 10:00 · Måke innkjørsel», «I dag kl. 14:30 · …» */
function nextLabel(iso: string, title: string, now: Date): string {
  const at = new Date(iso);
  const day = sameDay(at, now)
    ? t.today
    : sameDay(at, new Date(now.getTime() + 86_400_000))
      ? t.tomorrow
      : at.toLocaleDateString('nb-NO', { weekday: 'short' }).replace('.', '').replace(/^./, (c) => c.toUpperCase()).slice(0, 3);
  return t.next(day, formatTime(iso), title);
}

/**
 * «Enkel visning» (design/final-2027/source/Ny-Enkel.html): five big buttons instead of Hjem, for adults who turned
 * it on. «Be om hjelp» asks for the category, then starts the normal oppdrag wizard. The counts are the same ones as
 * the Meldinger tab badge and the bell (change log §3).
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
  const [sheet, setSheet] = useState<'help' | 'normal' | null>(null);
  const cats = FIRST.filter((c) => active.includes(c)).slice(0, CATEGORY_TILES);
  const first = me.displayName.split(' ')[0];

  const start = (cat?: CategoryId) => {
    haptics.light();
    setSheet(null);
    safePush(cat ? `/legg-ut?kategori=${cat}` : '/legg-ut');
  };

  const toNormal = () => {
    setSheet(null);
    setSenior(false);
  };

  const tiles: { key: string; icon: IconName; label: string; cat?: CategoryId }[] = [
    ...cats.map((c) => ({ key: c, icon: c as IconName, label: categoryLabel(c), cat: c })),
    { key: 'other', icon: 'annet' as IconName, label: t.other },
  ];

  return (
    <Screen scroll contentStyle={{ paddingTop: insets.top + safeTopExtra + 10, paddingBottom: 40 }}>
      <View style={styles.px}>
        <View style={styles.helloRow}>
          <Text style={styles.hello} accessibilityRole="header">
            {t.hello(first)}
          </Text>
          {/* rule 9: the avatar goes to the profile on every main screen (not on the board) */}
          <Pressable accessibilityRole="button" accessibilityLabel={t.profile} onPress={() => safePush('/profil')} hitSlop={4}>
            <Avatar initials={me.initials} uri={me.avatarUrl} me size={sizes.minTouch} />
          </Pressable>
        </View>
        <Text style={styles.ask}>{t.ask}</Text>

        <FadeUp>
          <BigButton icon="plus" label={t.help} sub={t.helpSub} primary onPress={() => setSheet('help')} />
          <BigButton
            icon="msg"
            label={t.messages}
            sub={t.fresh(unreadMessages)}
            count={unreadMessages}
            a11y={t.countA11y(t.messages, unreadMessages)}
            onPress={() => safePush('/innboks')}
          />
          <BigButton
            icon="cal"
            label={t.agreements}
            sub={next?.scheduledAt ? nextLabel(next.scheduledAt, next.listingTitle, now) : t.agreementsNone}
            onPress={() => safePush('/avtaler')}
          />
          <BigButton
            icon="bell"
            label={t.notifications}
            sub={t.fresh(unreadNotifications)}
            count={unreadNotifications}
            a11y={t.countA11y(t.notifications, unreadNotifications)}
            onPress={() => safePush('/varsler')}
          />
          <BigButton icon="info" label={t.helpCentre} sub={t.helpCentreSub} onPress={() => safePush('/hjelp')} />
        </FadeUp>

        <Pressable accessibilityRole="button" onPress={() => setSheet('normal')} style={({ pressed }) => [styles.sw, pressed && styles.pressed]}>
          <Icon name="eye" size={20} color={colors.ink} />
          <Text style={styles.swText}>{t.toNormal}</Text>
        </Pressable>
      </View>

      <Sheet visible={sheet === 'help'} onClose={() => setSheet(null)} title={t.sheetTitle} testID="enkel-help">
        <View style={styles.cats}>
          {tiles.map((c) => (
            <Pressable key={c.key} accessibilityRole="link" onPress={() => start(c.cat)} style={({ pressed }) => [styles.cat, pressed && styles.pressed]}>
              <Icon name={c.icon} size={32} color={colors.ink} />
              <Text style={styles.catText}>{c.label}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>

      <Sheet visible={sheet === 'normal'} onClose={() => setSheet(null)} kind="menu" title={t.normalTitle} testID="enkel-normal">
        <Text style={styles.normalBody}>{t.normalBody}</Text>
        <Button label={t.normalYes} onPress={toNormal} style={styles.big} />
        <Button label={t.normalNo} variant="fill" onPress={() => setSheet(null)} style={[styles.big, styles.mt10]} />
      </Sheet>
    </Screen>
  );
}

/** `.en-b` – a full-width button with a 52 px icon tile, a 21 px label and a red count; the first is ink. */
function BigButton({
  icon,
  label,
  sub,
  count = 0,
  primary = false,
  a11y,
  onPress,
}: {
  icon: IconName;
  label: string;
  sub: string;
  count?: number;
  primary?: boolean;
  a11y?: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={a11y ?? `${label}, ${sub}`}
      onPress={onPress}
      scaleTo={0.98}
      style={[styles.btn, primary && styles.btnPri]}
    >
      <View style={[styles.ic, primary && styles.icPri]}>
        <Icon name={icon} size={28} color={colors.ink} />
      </View>
      <View style={styles.tx}>
        <Text style={[styles.label, primary && styles.white]}>{label}</Text>
        <Text style={[styles.sub, primary && styles.subPri]}>{sub}</Text>
      </View>
      {count > 0 ? (
        <View style={styles.count}>
          <Text style={styles.countText}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  helloRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  hello: { flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: 34, lineHeight: 37.4, letterSpacing: -1.02, color: colors.ink },
  ask: { fontFamily: fonts.body, fontSize: 19, lineHeight: 25.65, color: colors.ink2, marginTop: 6, marginBottom: 22 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: BUTTON_MIN_H,
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 12,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  btnPri: { backgroundColor: colors.ink },
  ic: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  icPri: { backgroundColor: colors.lime },
  tx: { flex: 1, minWidth: 0 },
  label: { fontFamily: fonts.bodyBold, fontSize: 21, lineHeight: 25.2, color: colors.ink },
  sub: { marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 19.2, color: colors.mute },
  subPri: { color: colors.onInk75 },
  white: { color: colors.white },
  count: {
    minWidth: 34,
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 17,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 20, color: colors.white },
  sw: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 20, minHeight: 56, borderRadius: 12 },
  swText: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 20.4, color: colors.ink, textDecorationLine: 'underline' },
  pressed: { backgroundColor: colors.fill },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  cat: {
    // two columns with the 10 px gap between them
    width: '48%',
    flexGrow: 1,
    minHeight: CAT_MIN_H,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 20,
    backgroundColor: colors.warm,
    borderWidth: 1.5,
    borderColor: colors.sand2,
  },
  catText: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 20.4, color: colors.ink, textAlign: 'center' },
  normalBody: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24.65, color: colors.ink2, marginBottom: 18 },
  big: { minHeight: BIG_BUTTON_H },
  mt10: { marginTop: 10 },
});
