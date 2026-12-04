import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { ISO_ARROW } from '@/components/Logo';
import { radius, shadow, useTheme } from '@/theme';

/**
 * Ilustraciones animadas del onboarding, hechas con SVG + Reanimated (UI thread) y las formas del
 * isotipo. Reemplazan a Lottie para no depender de archivos externos; se pueden cambiar por
 * animaciones Lottie cuando el equipo de diseño las entregue.
 */

const ACircle = Animated.createAnimatedComponent(Circle);
const W = 280;
const H = 220;

export function LiveIllustration() {
  const { colors } = useTheme();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 3600, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [t]);
  // Trayectoria en "S" por el mapa
  const dot = useAnimatedProps(() => {
    const x = 40 + t.value * 200;
    const y = 160 - Math.sin(t.value * Math.PI) * 90 + t.value * 10;
    return { cx: x, cy: y };
  });
  const halo = useAnimatedProps(() => {
    const x = 40 + t.value * 200;
    const y = 160 - Math.sin(t.value * Math.PI) * 90 + t.value * 10;
    return { cx: x, cy: y, r: 14 + ((t.value * 6) % 1) * 14, opacity: 0.35 - ((t.value * 6) % 1) * 0.35 };
  });
  return (
    <Svg width={W} height={H}>
      <Rect width={W} height={H} rx={radius.lg} fill={colors.surfaceAlt} />
      <Path d="M0 70 L280 40" stroke={colors.surface} strokeWidth={14} />
      <Path d="M90 0 L120 220" stroke={colors.surface} strokeWidth={10} />
      <Path d="M0 180 L280 150" stroke={colors.surface} strokeWidth={10} />
      <Path d="M40 160 Q140 -20 240 170" stroke={colors.primary} strokeWidth={5} fill="none" strokeLinecap="round" strokeDasharray="2 10" />
      <ACircle animatedProps={halo} fill={colors.success} />
      <ACircle animatedProps={dot} r={11} fill={colors.surface} stroke={colors.success} strokeWidth={4} />
    </Svg>
  );
}

export function AlertIllustration() {
  const { colors } = useTheme();
  const y = useSharedValue(-80);
  const ring = useSharedValue(0);
  useEffect(() => {
    y.value = withRepeat(
      withSequence(withSpring(0, { damping: 9, stiffness: 120 }), withDelay(1800, withTiming(-80, { duration: 300 }))),
      -1,
    );
    ring.value = withRepeat(withSequence(withTiming(1, { duration: 120 }), withTiming(-1, { duration: 120 }), withTiming(0, { duration: 120 })), -1);
  }, [y, ring]);
  const card = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }], opacity: y.value > -60 ? 1 : 0 }));
  const bell = useAnimatedStyle(() => ({ transform: [{ rotate: `${ring.value * 12}deg` }] }));
  return (
    <View style={[styles.phone, { borderColor: colors.text, backgroundColor: colors.surface }]}>
      <Animated.View style={[styles.notif, { backgroundColor: colors.surface, borderColor: colors.border }, shadow.soft, card]}>
        <Animated.View style={[styles.notifIcon, { backgroundColor: colors.primary }, bell]}>
          <Svg width={20} height={16} viewBox="44 45 44 40">
            <Polygon points={ISO_ARROW} fill="#fff" />
          </Svg>
        </Animated.View>
        <View style={{ flex: 1 }}>
          <AppText variant="label" numberOfLines={1}>
            Tu auto superó los 100 km/h
          </AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            Autopista Concepción–Talcahuano
          </AppText>
        </View>
      </Animated.View>
    </View>
  );
}

export function ActIllustration() {
  const { colors } = useTheme();
  const C = 2 * Math.PI * 60;
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(withSequence(withTiming(1, { duration: 2000, easing: Easing.linear }), withDelay(900, withTiming(0, { duration: 300 }))), -1);
  }, [p]);
  const ring = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - p.value) }));
  const lock = useAnimatedStyle(() => ({ transform: [{ scale: p.value > 0.99 ? 1.08 : 1 }] }));
  return (
    <View style={{ width: W, height: H, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={150} height={150} style={StyleSheet.absoluteFill as object}>
        <Circle cx={75} cy={75} r={60} stroke={colors.surfaceAlt} strokeWidth={10} fill="none" />
      </Svg>
      <Svg width={150} height={150} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <ACircle cx={75} cy={75} r={60} stroke={colors.primary} strokeWidth={10} fill="none" strokeLinecap="round" strokeDasharray={`${C} ${C}`} animatedProps={ring} />
      </Svg>
      <Animated.View style={[styles.lock, { backgroundColor: colors.primary }, lock]}>
        <Svg width={44} height={36} viewBox="44 45 44 40">
          <Polygon points={ISO_ARROW} fill="#fff" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  phone: {
    width: 180,
    height: H,
    borderRadius: 32,
    borderWidth: 6,
    alignItems: 'center',
    paddingTop: 28,
    overflow: 'hidden',
  },
  notif: {
    width: 240,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  notifIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  lock: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
});
