import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import nb from '@/i18n/nb';
import { colors } from '@/theme/theme';
import { Icon } from './Icon';

/** The round play mark on a video's first frame. */
const BADGE = 34;

type VideoModule = typeof import('expo-video');

/** expo-video is native: loaded only when a video is shown, so an older build without it still opens the screen. */
export function loadVideo(): VideoModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- optional native module
    return require('expo-video') as VideoModule;
  } catch {
    return null;
  }
}

/**
 * A video where a photo would be (cards, grids, carousels): its first frame, still and silent, with a play mark.
 * Tapping is up to the parent – the same tap that opens a photo opens the video in ImageViewer, where it plays.
 */
export function VideoPoster({ uri, style, contentFit = 'cover', testID }: { uri: string; style?: StyleProp<ViewStyle>; contentFit?: 'cover' | 'contain' | 'fill'; testID?: string }) {
  const Video = loadVideo();
  return (
    <View style={[styles.wrap, style]} accessible accessibilityRole="image" accessibilityLabel={nb.media.video} testID={testID}>
      {Video ? <Frame Video={Video} uri={uri} contentFit={contentFit} /> : null}
      <View style={styles.badge} pointerEvents="none">
        <Icon name="play" size={16} color={colors.white} />
      </View>
    </View>
  );
}

function Frame({ Video, uri, contentFit }: { Video: VideoModule; uri: string; contentFit: 'cover' | 'contain' | 'fill' }) {
  const player = Video.useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = false;
  });
  return <Video.VideoView player={player} style={StyleSheet.absoluteFill} contentFit={contentFit} nativeControls={false} pointerEvents="none" />;
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  badge: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
