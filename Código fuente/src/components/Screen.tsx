import { useRouter } from 'expo-router';
import { ArrowLeft, Lock, MessageCircle, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
} from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, {
  Extrapolation,
  FadeInDown,
  interpolate,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatPlate } from '@/lib/format';
import { openWhatsApp } from '@/lib/links';
import { LOCKED_COPY, PLAN_INFO, upgradeTarget, type Feature } from '@/lib/plans';
import { motion, radius, space, useTheme } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { IconButton } from './primitives';
import { useIsDesktop } from './WebFrame';

/** Desde cuánto scroll (px) aparece la barra fija: cuando el título grande ya casi no se ve. */
const STICKY_FROM = 60;

/** Contenedor de pantalla con header grande (título condensado de la marca) y botón volver opcional. */
export function Screen({
  title,
  subtitle,
  back,
  right,
  children,
  scroll = true,
  contentStyle,
  dialog,
  sheet,
  ...scrollProps
}: {
  title?: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  children?: ReactNode;
  scroll?: boolean;
  contentStyle?: ScrollViewProps['contentContainerStyle'];
  /** Escritorio (web): se muestra como ventana centrada sobre la pantalla anterior, con X para cerrar. */
  dialog?: boolean;
  /** Se abre como hoja (presentation: modal en iPhone): ya empieza bajo la barra de estado, sin ese margen extra. */
  sheet?: boolean;
} & Omit<ScrollViewProps, 'contentContainerStyle'>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // Escritorio (web): contenido en una columna legible, centrada.
  const desktop = useIsDesktop();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  if (dialog && desktop) {
    return (
      <DesktopDialog onClose={close}>
        <View style={styles.dialogHeader}>
          <View style={{ flex: 1 }}>
            {title && (
              <AppText variant="title" accessibilityRole="header">
                {title}
              </AppText>
            )}
            {subtitle && (
              <AppText color="textMuted" style={{ marginTop: space.xs }}>
                {subtitle}
              </AppText>
            )}
          </View>
          {right}
          <IconButton icon={X} label="Cerrar" size={40} onPress={close} />
        </View>
        <ScrollView
          contentContainerStyle={[{ padding: space.lg, paddingTop: 0 }, contentStyle]}
          {...scrollProps}
        >
          {children}
        </ScrollView>
      </DesktopDialog>
    );
  }

  const header = (title || back) && (
    <View
      style={[
        styles.header,
        { paddingTop: sheet && Platform.OS === 'ios' ? space.md : insets.top + space.sm },
        desktop && styles.column,
      ]}
    >
      <View style={styles.headerRow}>
        {back ? (
          <IconButton icon={ArrowLeft} label="Volver" onPress={close} size={44} />
        ) : (
          <View />
        )}
        {right}
      </View>
      {title && (
        <AppText
          variant="display"
          accessibilityRole="header"
          style={{ marginTop: back ? space.md : 0 }}
        >
          {title}
        </AppText>
      )}
      {subtitle && (
        <AppText color="textMuted" style={{ marginTop: space.xs }}>
          {subtitle}
        </AppText>
      )}
    </View>
  );

  if (!scroll) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {header}
        {children}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[{ paddingBottom: insets.bottom + 120 }, contentStyle]}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={16}
        {...scrollProps}
      >
        {header}
        <View style={[{ paddingHorizontal: space.lg }, desktop && styles.column]}>{children}</View>
      </Animated.ScrollView>
      {back && title && <StickyBar title={title} scrollY={scrollY} right={right} sheet={sheet} />}
    </View>
  );
}

/**
 * Barra fija que aparece al bajar, cuando el título grande ya se fue: desenfoque, safe area, volver y
 * el título en chico. Así siempre se puede volver sin subir hasta arriba.
 */
function StickyBar({
  title,
  scrollY,
  sheet,
  right,
}: {
  title: string;
  scrollY: SharedValue<number>;
  sheet?: boolean;
  right?: ReactNode;
}) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const desktop = useIsDesktop();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.value,
      [STICKY_FROM, STICKY_FROM + 40],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));
  const [shown, setShown] = useState(false);
  useAnimatedReaction(
    () => scrollY.value > STICKY_FROM + 10,
    (on, prev) => {
      if (on !== prev) scheduleOnRN(setShown, on);
    },
  );
  return (
    <Animated.View
      style={[
        styles.sticky,
        {
          paddingTop: sheet && Platform.OS === 'ios' ? 0 : insets.top,
          borderBottomColor: colors.border,
        },
        style,
      ]}
      pointerEvents={shown ? 'box-none' : 'none'}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
    >
      <BlurView intensity={50} tint={scheme} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glass }]} />
      <View style={[styles.stickyRow, desktop && styles.column]}>
        <IconButton icon={ArrowLeft} label="Volver" onPress={close} size={44} />
        <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </AppText>
        {right}
      </View>
    </Animated.View>
  );
}

/**
 * Ventana centrada de escritorio (web): fondo oscuro que cierra al tocarlo y tarjeta de hasta 600 px.
 * La usa `Screen dialog` y pantallas con diseño propio (p. ej. el editor de zonas, con mapa arriba).
 */
export function DesktopDialog({
  onClose,
  children,
  maxWidth = 600,
}: {
  onClose: () => void;
  children: ReactNode;
  maxWidth?: number;
}) {
  const { colors } = useTheme();
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]}
        onPress={onClose}
        accessibilityLabel="Cerrar"
        accessibilityRole="button"
      />
      <View style={styles.dialogWrap} pointerEvents="box-none">
        <View
          style={[
            styles.dialog,
            { maxWidth, backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          accessibilityViewIsModal
        >
          {children}
        </View>
      </View>
    </View>
  );
}

/** Entrada escalonada para listas (stagger 40 ms, 250 ms). */
export function Stagger({ index, children }: { index: number; children: ReactNode }) {
  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 12) * motion.list.stagger).duration(
        motion.list.duration,
      )}
    >
      {children}
    </Animated.View>
  );
}

/** Función no incluida en el plan: explica el beneficio y ofrece mejorar por WhatsApp. Nunca bloquea la navegación. */
export function LockedFeature({
  feature,
  plate,
  compact,
}: {
  feature: Feature;
  plate?: string;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const target = PLAN_INFO[upgradeTarget(feature)];
  const copy = LOCKED_COPY[feature];
  return (
    <View
      style={[
        styles.locked,
        { backgroundColor: colors.surface, borderColor: colors.border },
        compact && { padding: space.lg },
      ]}
    >
      <View style={[styles.lockIcon, { backgroundColor: colors.surfaceAlt }]}>
        <Lock size={22} color={colors.text} />
      </View>
      <AppText variant="title" center>
        {copy.title}
      </AppText>
      <AppText color="textMuted" center>
        {copy.body}
      </AppText>
      <Button
        label={`Mejorar a ${target.name}`}
        icon={<MessageCircle size={20} color={colors.onPrimary} />}
        onPress={() =>
          openWhatsApp(
            `Hola, quiero mejorar a ${target.name}${plate ? ` para mi vehículo ${formatPlate(plate)}` : ''}.`,
          )
        }
        style={{ alignSelf: 'stretch', marginTop: space.sm }}
        accessibilityHint="Abre WhatsApp con el equipo de LATGPS"
      />
      <AppText variant="caption" color="textMuted" center>
        Te responde una persona del equipo LATGPS.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  dialogWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
  },
  dialog: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '100%',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    boxShadow: '0 16px 48px rgba(0,0,0,0.45)',
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    padding: space.lg,
  },
  column: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  header: { paddingHorizontal: space.lg, paddingBottom: space.lg },
  sticky: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stickyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
  },
  locked: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.xl,
    alignItems: 'center',
    gap: space.md,
  },
  lockIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
