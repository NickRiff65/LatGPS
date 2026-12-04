import { useEffect, type ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { motion, radius, space, useTheme } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { EmptyArt, type EmptyArtKind } from './EmptyArt';

/* ---------- Skeleton con shimmer ---------- */

export function Skeleton({
  width = '100%',
  height = 16,
  r = radius.sm,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  r?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, scheme } = useTheme();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(
      withTiming(1, { duration: motion.shimmer, easing: Easing.inOut(Easing.ease) }),
      -1,
      false,
    );
  }, [t]);
  const band = useAnimatedStyle(() => ({ transform: [{ translateX: -200 + t.value * 600 }] }));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        { width, height, borderRadius: r, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
        style,
      ]}
    >
      <Animated.View
        style={[
          styles.band,
          {
            backgroundColor: scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.7)',
          },
          band,
        ]}
      />
    </View>
  );
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <View style={{ gap: space.lg }} accessibilityLabel="Cargando" accessibilityRole="progressbar">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
          <Skeleton width={40} height={40} r={12} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="70%" height={14} />
            <Skeleton width="45%" height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

/* ---------- Estados vacío / error / sin conexión ---------- */

export function EmptyState({
  kind = 'empty',
  title,
  body,
  actionLabel,
  onAction,
  children,
}: {
  kind?: EmptyArtKind;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}) {
  return (
    <Animated.View entering={FadeIn.duration(250)} style={styles.empty} accessibilityRole="summary">
      <EmptyArt kind={kind} />
      <AppText variant="headline" center>
        {title}
      </AppText>
      {body && (
        <AppText color="textMuted" center style={{ maxWidth: 300 }}>
          {body}
        </AppText>
      )}
      {actionLabel && onAction && (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant="secondary"
          size="md"
          style={{ marginTop: space.sm }}
        />
      )}
      {children}
    </Animated.View>
  );
}

export const ErrorState = ({ onRetry, title }: { onRetry: () => void; title?: string }) => (
  <EmptyState
    kind="error"
    title={title ?? 'No pudimos cargar esto'}
    body="Puede ser la conexión. Tus datos están a salvo."
    actionLabel="Reintentar"
    onAction={onRetry}
  />
);

export const OfflineState = ({ onRetry }: { onRetry: () => void }) => (
  <EmptyState
    kind="offline"
    title="Sin conexión"
    body="Revisa tus datos móviles o el Wi‑Fi. Tu equipo GPS sigue funcionando."
    actionLabel="Reintentar"
    onAction={onRetry}
  />
);

const styles = StyleSheet.create({
  band: { position: 'absolute', top: 0, bottom: 0, width: 120, opacity: 1 },
  empty: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xxl,
    paddingHorizontal: space.xl,
  },
});
