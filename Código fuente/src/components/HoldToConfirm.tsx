import { useRef, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { confirmAction } from '@/lib/confirm';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { haptics } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { AppText } from './AppText';
import { useIsDesktop } from './WebFrame';

const ACircle = Animated.createAnimatedComponent(Circle);
const ACount = Animated.createAnimatedComponent(TextInput);

/**
 * En el teléfono el toque va por el gesto nativo: si no, soltar el dedo cancela el SOS antes de los 3 s.
 * En la web ese mismo control se dibuja como un botón y mete otro botón adentro. Ahí basta un Pressable.
 */
function HoldTouch({
  children,
  style,
  ...rest
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPressIn?: () => void;
  onPressOut?: () => void;
  disabled?: boolean | null;
  accessibilityRole?: 'button';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: { disabled?: boolean };
  accessibilityActions?: { name: 'activate' }[];
  onAccessibilityAction?: () => void;
}) {
  if (Platform.OS === 'web') {
    // Un solo botón, encima del dibujo: así el anillo recibe el click y no queda un botón dentro de otro.
    return (
      <View style={style}>
        <View pointerEvents="none">{children}</View>
        <Pressable style={[StyleSheet.absoluteFill, styles.webHit]} {...rest} />
      </View>
    );
  }
  return (
    <TouchableOpacity activeOpacity={1} delayPressIn={0} style={style} {...rest}>
      {children}
    </TouchableOpacity>
  );
}

type Props = {
  durationMs: number;
  onConfirm: () => void;
  /** Texto bajo el botón mientras no se presiona. */
  hint: string;
  /** Texto de accesibilidad y de la confirmación alternativa para lectores de pantalla. */
  accessibilityLabel: string;
  color?: string;
  size?: number;
  disabled?: boolean;
  showCountdown?: boolean;
  children: ReactNode;
};

/**
 * Hold-to-confirm para acciones críticas (corta corriente, SOS): hay que mantener presionado
 * mientras se llena el anillo, con vibración que sube de intensidad. Soltar antes cancela.
 * Con VoiceOver/TalkBack se ofrece una confirmación explícita en su lugar.
 */
export function HoldToConfirm({
  durationMs,
  onConfirm,
  hint,
  accessibilityLabel,
  color,
  size = 168,
  disabled,
  showCountdown,
  children,
}: Props) {
  const { colors } = useTheme();
  const stroke = 8;
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const progress = useSharedValue(0);
  const scale = useSharedValue(1);
  const holding = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const startedAt = useRef(0);
  const done = useRef(false);
  const tint = color ?? colors.primary;
  const desktop = useIsDesktop();

  const stopTicks = () => {
    if (timer.current) clearInterval(timer.current);
    if (finishTimer.current) clearTimeout(finishTimer.current);
    timer.current = undefined;
    finishTimer.current = undefined;
  };

  const complete = () => {
    if (done.current) return;
    done.current = true;
    stopTicks();
    holding.value = 0;
    haptics.success();
    onConfirm();
    progress.value = withTiming(0, { duration: 400 });
  };

  const start = () => {
    if (disabled) return;
    done.current = false;
    stopTicks();
    startedAt.current = Date.now();
    holding.value = 1;
    scale.value = withSpring(0.94);
    // El anillo es solo visual. El aviso sale de un temporizador en JS: el callback de la
    // animación a veces no corre. No hay setState mientras el dedo está abajo: en Android eso suelta el botón.
    progress.value = withTiming(1, { duration: durationMs, easing: Easing.linear });
    haptics.light();
    timer.current = setInterval(() => {
      haptics.ramp(Math.min(1, (Date.now() - startedAt.current) / durationMs));
    }, 280);
    finishTimer.current = setTimeout(complete, durationMs);
  };

  const cancel = () => {
    if (done.current) return;
    // Soltar justo al cumplir los 3 s no debe anular el envío.
    if (startedAt.current && Date.now() - startedAt.current >= durationMs - 80) {
      complete();
      return;
    }
    scale.value = withSpring(1);
    holding.value = 0;
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: 220 });
    stopTicks();
  };

  const ring = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - progress.value) }));
  const countProps = useAnimatedProps(() => {
    const left = Math.max(1, Math.ceil((1 - progress.value) * durationMs / 1000));
    return { text: holding.value ? String(left) : '' };
  });
  const body = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const labelOpacity = useAnimatedStyle(() => ({ opacity: holding.value && showCountdown ? 0 : 1 }));
  const countOpacity = useAnimatedStyle(() => ({ opacity: holding.value && showCountdown ? 1 : 0 }));

  const a11y = {
    accessibilityRole: 'button' as const,
    accessibilityLabel,
    accessibilityHint: 'Mantén presionado para confirmar',
    accessibilityState: { disabled },
    accessibilityActions: [{ name: 'activate' as const }],
    onAccessibilityAction: () =>
confirmAction({
          title: accessibilityLabel,
          message: '¿Confirmas esta acción?',
          confirmLabel: 'Confirmar',
          destructive: true,
          onConfirm,
        }),
  };

  // Escritorio (web, ventana ancha): barra horizontal que se llena mientras se mantiene presionado el
  // mouse, en vez del botón redondo para el pulgar. Sigue exigiendo mantener presionado.
  if (desktop) {
    return (
      <View style={{ alignItems: 'center', gap: 10, alignSelf: 'stretch' }}>
        <HoldTouch onPressIn={start} onPressOut={cancel} disabled={disabled} {...a11y} style={styles.barHit}>
          <Animated.View
            style={[styles.bar, { backgroundColor: tint }, body, disabled && { opacity: 0.45 }]}
          >
            <Animated.View style={[styles.barFill, fill]} />
            <View style={styles.barContent}>
              <Animated.View style={labelOpacity}>{children}</Animated.View>
              {showCountdown && (
                <ACount
                  animatedProps={countProps}
                  defaultValue=""
                  editable={false}
                  pointerEvents="none"
                  style={[styles.count, countOpacity, { color: '#fff', fontSize: 28 }]}
                />
              )}
            </View>
          </Animated.View>
        </HoldTouch>
        <AppText variant="label" color="textMuted" center>
          {hint.replace('Mantén presionado', 'Mantén presionado el botón')}
        </AppText>
      </View>
    );
  }

  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <HoldTouch
        onPressIn={start}
        onPressOut={cancel}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint="Mantén presionado para confirmar"
        accessibilityState={{ disabled: !!disabled }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() =>
          confirmAction({
            title: accessibilityLabel,
            message: '¿Confirmas esta acción?',
            confirmLabel: 'Confirmar',
            destructive: true,
            onConfirm,
          })
        }
      >
        <Animated.View style={[{ width: size, height: size }, body, disabled && { opacity: 0.45 }]}>
          <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={colors.surfaceAlt}
              strokeWidth={stroke}
              fill="none"
            />
            <ACircle
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={tint}
              strokeWidth={stroke}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${C} ${C}`}
              animatedProps={ring}
              // rotate(ángulo cx cy) parte el anillo arriba. `origin` en la web se vuelve
              // `transform-origin` y React lo marca como propiedad inválida.
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          </Svg>
          <View
            style={[
              styles.inner,
              { margin: stroke + 8, backgroundColor: tint, borderRadius: size },
            ]}
          >
            <Animated.View style={[styles.inner, labelOpacity]}>{children}</Animated.View>
            {showCountdown && (
              <ACount
                animatedProps={countProps}
                defaultValue=""
                editable={false}
                pointerEvents="none"
                underlineColorAndroid="transparent"
                style={[styles.count, countOpacity, { color: '#fff', fontSize: 56 }]}
              />
            )}
          </View>
        </Animated.View>
      </HoldTouch>
      <AppText variant="label" color="textMuted" center>
        {hint}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  barHit: { alignSelf: 'stretch', alignItems: 'center' },
  webHit: { cursor: 'pointer', backgroundColor: 'transparent' },
  bar: {
    width: '100%',
    maxWidth: 420,
    height: 64,
    borderRadius: 32,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  // El avance oscurece la barra de izquierda a derecha; el texto blanco se sigue leyendo.
  barFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.32)',
  },
  barContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  count: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontVariant: ['tabular-nums'],
    padding: 0,
    backgroundColor: 'transparent',
  },
});
