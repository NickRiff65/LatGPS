import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Bell, Map, Route, UserRound, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Polygon } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { PressableScale } from '@/components/PressableScale';
import { haptics } from '@/lib/haptics';
import { useAlerts } from '@/services/queries';
import { useUiStore } from '@/store/ui';
import { A_SLOPE, motion, shadow, space, useTheme } from '@/theme';

const ACircle = Animated.createAnimatedComponent(Circle);
const SOS_SIZE = 64;
/** El anillo vive en el disco rojo, no en el botón con borde: si no, el borde lo corre. */
const SOS_FACE = SOS_SIZE - 8;
const SOS_RING_R = 22;
const SOS_RING = 2 * Math.PI * SOS_RING_R;

const ICONS: Record<string, LucideIcon> = {
  index: Map,
  trips: Route,
  alerts: Bell,
  account: UserRound,
};
const IND_W = 36;
const IND_H = 6;
/** Lo que el botón SOS sobresale por encima de la barra. */
export const SOS_OVERHANG = 28;

/** El círculo rojo de la barra: se llena al mantenerlo 3 segundos y ahí mismo envía el SOS. */
function SosHold({ color, border }: { color: string; border: string }) {
  const askSos = useUiStore((s) => s.askSos);
  const setSosOpen = useUiStore((s) => s.setSosOpen);
  const progress = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const started = useRef(0);
  const done = useRef(false);
  const ring = useAnimatedProps(() => ({ strokeDashoffset: SOS_RING * (1 - progress.value) }));

  const start = () => {
    done.current = false;
    started.current = Date.now();
    if (timer.current) clearTimeout(timer.current);
    progress.value = withTiming(1, { duration: motion.holdSos, easing: Easing.linear });
    haptics.light();
    timer.current = setTimeout(() => {
      done.current = true;
      haptics.success();
      askSos();
      progress.value = withTiming(0, { duration: 280 });
    }, motion.holdSos);
  };

  const cancel = () => {
    if (done.current) return;
    const elapsed = Date.now() - started.current;
    if (timer.current) clearTimeout(timer.current);
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: 180 });
    if (elapsed < 280) setSosOpen(true);
  };

  const face = (
    <View pointerEvents="none" style={[styles.sosShell, { backgroundColor: border }, shadow.lifted]}>
      <View style={[styles.sosFace, { backgroundColor: color }]}>
        <Svg width={SOS_FACE} height={SOS_FACE} style={StyleSheet.absoluteFill}>
          <Circle
            cx={SOS_FACE / 2}
            cy={SOS_FACE / 2}
            r={SOS_RING_R}
            stroke="rgba(255,255,255,0.35)"
            strokeWidth={3.5}
            fill="none"
          />
          <ACircle
            cx={SOS_FACE / 2}
            cy={SOS_FACE / 2}
            r={SOS_RING_R}
            stroke="#FFFFFF"
            strokeWidth={3.5}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${SOS_RING} ${SOS_RING}`}
            animatedProps={ring}
            transform={`rotate(-90 ${SOS_FACE / 2} ${SOS_FACE / 2})`}
          />
        </Svg>
        <AppText variant="headline" style={{ color: '#fff', letterSpacing: 0.5 }}>
          SOS
        </AppText>
      </View>
    </View>
  );
  const props = {
    onPressIn: start,
    onPressOut: cancel,
    accessibilityRole: 'button' as const,
    accessibilityLabel: 'SOS y acciones rápidas',
    accessibilityHint: 'Mantén presionado 3 segundos para avisar. Un toque abre las opciones.',
    style: styles.sos,
  };
  if (Platform.OS === 'web') return <Pressable {...props}>{face}</Pressable>;
  return (
    <TouchableOpacity activeOpacity={1} delayPressIn={0} {...props}>
      {face}
    </TouchableOpacity>
  );
}

/**
 * Tab bar propia: 4 pestañas + botón SOS central. El indicador activo es una pestaña en forma de A
 * (motivo gráfico del Manual) que se desliza con resorte.
 */
export function TabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const { colors } = useTheme();
  const { data: alerts } = useAlerts();
  const unread = alerts?.filter((a) => !a.read).length ?? 0;
  const [slotW, setSlotW] = useState(0);
  const x = useSharedValue(0);

  // Slots: [0, 1, SOS, 2, 3]
  const slotOf = (i: number) => (i >= 2 ? i + 1 : i);
  useEffect(() => {
    if (slotW)
      x.value = withSpring(slotOf(state.index) * slotW + (slotW - IND_W) / 2, motion.screen);
  }, [state.index, slotW, x]);
  const ind = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const tab = (routeIndex: number) => {
    const route = state.routes[routeIndex];
    const focused = state.index === routeIndex;
    const title = descriptors[route.key]?.options.title ?? route.name;
    const Icon = ICONS[route.name] ?? Map;
    const badge = route.name === 'alerts' && unread > 0;
    return (
      <PressableScale
        key={route.key}
        haptic="tap"
        onPress={() => !focused && navigateToTab(route.key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={badge ? `${title}, ${unread} sin leer` : title}
        style={styles.tab}
      >
        <View>
          <Icon
            size={24}
            color={focused ? colors.text : colors.textMuted}
            strokeWidth={focused ? 2.4 : 2}
          />
          {badge && (
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.primary, borderColor: colors.surface },
              ]}
            >
              <AppText
                variant="caption"
                style={{ color: colors.onPrimary, fontSize: 10, lineHeight: 12 }}
                tabular
              >
                {unread > 9 ? '9+' : unread}
              </AppText>
            </View>
          )}
        </View>
        <AppText variant="caption" color={focused ? 'text' : 'textMuted'} numberOfLines={1}>
          {title}
        </AppText>
      </PressableScale>
    );
  };

  return (
    // El contenedor sube SOS_OVERHANG sobre la pantalla para que la parte del SOS que sobresale quede
    // dentro de sus límites: iOS solo entrega toques dentro del padre. box-none deja pasar los toques
    // de esa franja transparente al mapa o la lista de abajo.
    <View pointerEvents="box-none" style={styles.overhang}>
      <View
        style={[
          styles.bar,
          {
            paddingBottom: Math.max(insets.bottom, space.sm),
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
        onLayout={(e) => setSlotW(e.nativeEvent.layout.width / 5)}
        accessibilityRole="tablist"
      >
        <Animated.View style={[styles.indicator, ind]} pointerEvents="none">
          <Svg width={IND_W} height={IND_H}>
            <Polygon
              points={`0,0 ${IND_W},0 ${IND_W - IND_H * A_SLOPE},${IND_H} ${IND_H * A_SLOPE},${IND_H}`}
              fill={colors.primary}
            />
          </Svg>
        </Animated.View>
        {tab(0)}
        {tab(1)}
        <View style={styles.tab}>
          <SosHold color={colors.primary} border={colors.surface} />
        </View>
        {tab(2)}
        {tab(3)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overhang: { marginTop: -SOS_OVERHANG, paddingTop: SOS_OVERHANG },
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.sm },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 48 },
  indicator: { position: 'absolute', top: 0, left: 0 },
  sos: {
    width: SOS_SIZE,
    height: SOS_SIZE,
    marginTop: -SOS_OVERHANG,
    padding: 0,
    zIndex: 1,
    backgroundColor: 'transparent',
  },
  sosShell: {
    width: SOS_SIZE,
    height: SOS_SIZE,
    borderRadius: SOS_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosFace: {
    width: SOS_FACE,
    height: SOS_FACE,
    borderRadius: SOS_FACE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
});
