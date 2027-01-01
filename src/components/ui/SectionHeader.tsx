import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radius, screenPadding, space, text } from '@/theme/theme';
import { HEADING_2 } from '@/lib/a11yLevel';
import { Icon, type IconName } from './Icon';

export type SectionHeaderProps = {
  title: string;
  subtitle?: string;
  /** Optional 40 px neutral `.th` tile left of the title. */
  icon?: IconName;
  /** Icon tile colours; defaults to the neutral fill / ink. */
  iconBg?: string;
  iconColor?: string;
  /** Right-hand link, e.g. "Se alle". */
  actionLabel?: string;
  onAction?: () => void;
  /** The «›» after the action. Off for an action that stays on the screen (Varsler «Merk alle som lest»). */
  actionChevron?: boolean;
  /** Apply the 20 px screen gutter (default true). */
  inset?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * `.xsec` (final 2027) – Bricolage 21 section title, optional 13.5 mute subtitle, and an underlined «Se alle» link
 * (600 14, invisible 44 pt hit area). The title is a level-2 heading (the design's `h2.xh2`); the screen title stays the
 * only level-1 header.
 */
export function SectionHeader({
  title,
  subtitle,
  icon,
  iconBg = colors.fill,
  iconColor = colors.ink,
  actionLabel,
  onAction,
  actionChevron = false,
  inset = true,
  style,
}: SectionHeaderProps) {
  return (
    <View style={[styles.wrap, inset && styles.inset, style]}>
      <View style={styles.left}>
        {icon ? (
          <View style={[styles.tile, { backgroundColor: iconBg }]}>
            <Icon name={icon} size={20} color={iconColor} />
          </View>
        ) : null}
        <View style={styles.titles}>
          <Text style={text.sectionTitle} numberOfLines={2} textBreakStrategy="balanced" {...HEADING_2}>
            {title}
          </Text>
          {subtitle ? <Text style={[text.meta, styles.sub]}>{subtitle}</Text> : null}
        </View>
      </View>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole={actionChevron ? 'link' : 'button'} accessibilityLabel={actionLabel} onPress={onAction} hitSlop={{ top: 0, bottom: 0, left: 6, right: 6 }} style={styles.link}>
          <Text style={styles.linkText}>{actionLabel}</Text>
          {actionChevron ? <Icon name="right" size={16} color={colors.ink} /> : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    // a new section: clearly apart from what came before (the design's 30 read as part of the block above,
    // TestFlight 2027-01-01); the heading stays close to its own content
    marginTop: space.xxxl,
    marginBottom: 14,
  },
  inset: { paddingHorizontal: screenPadding },
  left: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  tile: {
    width: 40,
    height: 40,
    borderRadius: radius.tileRow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: { flexShrink: 1 },
  sub: { marginTop: 3 },
  // 44 px tall target, pulled back so the row keeps the title's height (`.sec a{margin:-14px 0}`)
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, marginVertical: -14 },
  linkText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, textDecorationLine: 'underline' },
});
