import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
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

/** `.sec` (2027) – 19 px Figtree title, optional subtitle, and a quiet «Se alle ›» link on the right. */
export function SectionHeader({
  title,
  subtitle,
  icon,
  iconBg = colors.fill,
  iconColor = colors.ink,
  actionLabel,
  onAction,
  actionChevron = true,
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
          <Text style={text.sectionTitle} accessibilityRole="header" numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? <Text style={[text.meta, styles.sub]}>{subtitle}</Text> : null}
        </View>
      </View>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole={actionChevron ? 'link' : 'button'} accessibilityLabel={actionLabel} onPress={onAction} hitSlop={{ top: 0, bottom: 0, left: 8, right: 8 }} style={styles.link}>
          <Text style={styles.linkText}>{actionLabel}</Text>
          {actionChevron ? <Icon name="right" size={16} color={colors.mute} /> : null}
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
    marginTop: 28,
    marginBottom: 12,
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
  sub: { marginTop: 4 },
  // 44 px tall target, pulled back so the row keeps the title's height (`.sec a{margin:-14px 0}`)
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, marginVertical: -14 },
  linkText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },
});
