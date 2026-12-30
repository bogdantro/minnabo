import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getNetworkStateAsync, useNetworkState } from 'expo-network';
import { useQueryClient } from '@tanstack/react-query';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { colors, fonts, hitSlopFor, MIN_TOUCH, sizes } from '@/theme/theme';
import { Icon } from './ui/Icon';

const ONLINE_MS = 2600;
// a full-width strip directly under the top bar (`.ts-off` in Ny-Tilstander): on top of it the
// banner hid the back button (2026-11-18)
const HEADER = sizes.topBar;

/**
 * «Uten nett» `.ts-off` in design/final-2027/source/Ny-Tilstander.html, mounted once at the root:
 * an ink strip with a lime wifi-off icon, «Uten nett. Du ser det som var lagret.» and a lime
 * «Prøv igjen». Back online: a green «Tilkoblet igjen» strip for a moment, and every list refetches.
 */
export function OfflineBanner() {
  const insets = useSafeAreaInsets();
  const net = useNetworkState();
  const queryClient = useQueryClient();
  // `undefined` while the first probe is in flight — treat as online.
  const reported = net.isConnected === false || net.isInternetReachable === false; // same rule as useIsOffline()
  // "Prøv igjen" can find the connection before the OS reports it; valid until the next report.
  const [probe, setProbe] = useState<{ offline: boolean; reported: boolean } | null>(null);
  const offline = probe && probe.reported === reported ? probe.offline : reported;
  const [prevOffline, setPrevOffline] = useState(offline);
  const [justOnline, setJustOnline] = useState(false);
  const [checking, setChecking] = useState(false);

  if (prevOffline !== offline) {
    setPrevOffline(offline);
    setJustOnline(!offline);
  }

  useEffect(() => {
    if (!justOnline) return;
    void queryClient.invalidateQueries();
    const t = setTimeout(() => setJustOnline(false), ONLINE_MS);
    return () => clearTimeout(t);
  }, [justOnline, queryClient]);

  const retry = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const s = await getNetworkStateAsync();
      setProbe({ offline: s.isConnected === false || s.isInternetReachable === false, reported });
    } catch {
      // still offline
    } finally {
      setChecking(false);
    }
  };

  if (!offline && !justOnline) return null;

  return (
    <View style={[styles.wrap, { top: insets.top + HEADER }]} pointerEvents="box-none">
      {offline ? (
        <Animated.View
          key="offline"
          entering={FadeIn.duration(250)}
          exiting={FadeOut.duration(200)}
          style={[styles.strip, styles.offline]}
          accessibilityRole="alert"
          testID="offline-banner"
        >
          <Icon name="wifioff" size={16} color={colors.lime} />
          <Text style={[styles.label, styles.flex]}>{nb.ui.offline}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={checking ? nb.ui.retrying : nb.ui.retry}
            onPress={retry}
            hitSlop={hitSlopFor(MIN_TOUCH, RETRY_HEIGHT)}
            style={styles.retry}
            testID="offline-retry"
          >
            <Text style={styles.retryText}>{checking ? nb.ui.retrying : nb.ui.retry}</Text>
          </Pressable>
        </Animated.View>
      ) : (
        <Animated.View
          key="online"
          entering={FadeIn.duration(250)}
          exiting={FadeOut.duration(200)}
          style={[styles.strip, styles.online]}
          accessibilityRole="alert"
        >
          <Icon name="check" size={16} color={colors.okText} />
          <Text style={[styles.label, styles.flex, styles.onlineText]}>{nb.ui.backOnline}</Text>
        </Animated.View>
      )}
    </View>
  );
}

// `.ts-off button` padding 6 0 around a 13.5 line
const RETRY_HEIGHT = 26;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, zIndex: 100 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 20 },
  offline: { backgroundColor: colors.ink },
  online: { backgroundColor: colors.okT },
  flex: { flex: 1 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 17.55, color: colors.white },
  onlineText: { color: colors.okText },
  retry: { paddingVertical: 6 },
  retryText: { fontFamily: fonts.bodyBold, fontSize: 13.5, lineHeight: 14, color: colors.lime },
});
