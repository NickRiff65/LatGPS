import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { ISO_ARROW, ISO_OUTER } from '@/components/Logo';
import { motion, palette } from '@/theme';

const APolygon = Animated.createAnimatedComponent(Polygon);
const PERIMETER = 421;
const SIZE = 132;
/** Una onda de ubicación cada tanto mientras se espera. */
const PULSE_MS = 1600;
/** Si la carga demora más que esto (tras dibujar el logo), aparece "Cargando…". */
const SLOW_MS = 1200;
/** El isotipo ya dibujado se queda un momento, para que la secuencia se vea entera antes de abrir. */
const HOLD_MS = 450;

/**
 * Continúa el splash nativo (isotipo sobre blanco): la A se "dibuja" con su contorno, se rellena y la flecha
 * sube a su lugar. La secuencia siempre llega al final antes de abrir. Si la app aún no está lista, espera
 * con la flecha latiendo hacia arriba y ondas de ubicación saliendo desde la A (y "Cargando…" si demora).
 * Al estar lista, todo se funde con un leve zoom.
 */
export function AnimatedSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const dark = useColorScheme() === 'dark';
  const reduce = useReducedMotion();
  const draw = useSharedValue(0);
  const fill = useSharedValue(0);
  const arrow = useSharedValue(0);
  const exit = useSharedValue(0);
  const pulse = useSharedValue(0);
  const bob = useSharedValue(0);
  const [animDone, setDrawn] = useState(false);
  const [slow, setSlow] = useState(false);
  const markIntroDone = useCallback(() => {
    setTimeout(() => setDrawn(true), HOLD_MS);
  }, []);
  // Con "Reducir movimiento" el isotipo aparece completo de inmediato.
  const drawn = animDone || reduce;
  const waiting = drawn && !ready;

  useEffect(() => {
    if (reduce) {
      draw.set(1);
      fill.set(1);
      arrow.set(1);
      return;
    }
    const d = motion.splash.duration;
    draw.value = withTiming(1, { duration: d * 0.65, easing: Easing.inOut(Easing.cubic) });
    fill.value = withDelay(d * 0.5, withTiming(1, { duration: d * 0.3 }));
    arrow.value = withDelay(
      d * 0.55,
      withTiming(1, { duration: d * 0.45, easing: motion.splash.easing }, (finished) => {
        if (finished) scheduleOnRN(markIntroDone);
      }),
    );
    // En web el aviso de fin de Reanimated a veces no llega. Sin este reloj el splash
    // se queda encima del mapa (aunque ya no se vea) y los botones no reciben el toque.
    const fallback = setTimeout(() => setDrawn(true), d + HOLD_MS);
    return () => clearTimeout(fallback);
  }, [reduce, draw, fill, arrow, markIntroDone]);

  // Espera: ondas que salen de la A y la flecha que late hacia arriba, en el hilo de UI.
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    if (!reduce) {
      pulse.value = 0;
      pulse.value = withRepeat(
        withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.cubic) }),
        -1,
        false,
      );
      bob.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 420, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 520, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: PULSE_MS - 940 }),
        ),
        -1,
        false,
      );
    }
    return () => {
      clearTimeout(t);
      cancelAnimation(pulse);
      pulse.value = 0;
      cancelAnimation(bob);
      bob.value = withTiming(0, { duration: 160 });
    };
  }, [waiting, reduce, pulse, bob]);

  useEffect(() => {
    if (!ready || !drawn) return;
    const ms = reduce ? 150 : 380;
    // Misma red de seguridad: si el fundido no avisa, el splash se desmonta igual.
    const fallback = setTimeout(onDone, ms + 80);
    exit.value = withTiming(1, { duration: ms, easing: Easing.out(Easing.quad) }, (f) => {
      if (f) scheduleOnRN(onDone);
    });
    return () => clearTimeout(fallback);
  }, [ready, drawn, reduce, exit, onDone]);

  const outline = useAnimatedProps(() => ({
    strokeDashoffset: PERIMETER * (1 - draw.value),
    fillOpacity: fill.value,
  }));
  const arrowProps = useAnimatedProps(() => ({ opacity: arrow.value }));
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - arrow.value) * 22 - bob.value * 7 }],
  }));
  const root = useAnimatedStyle(() => ({
    opacity: 1 - exit.value,
    transform: [{ scale: 1 + exit.value * 0.12 }],
  }));

  return (
    <Animated.View
      pointerEvents={ready && drawn ? 'none' : 'auto'}
      style={[
        StyleSheet.absoluteFill,
        styles.root,
        { backgroundColor: dark ? palette.neutral[900] : '#FFFFFF' },
        root,
      ]}
      onLayout={() => void SplashScreen.hideAsync()}
      accessible
      accessibilityRole={waiting ? 'progressbar' : undefined}
      accessibilityLabel={waiting ? 'LATGPS, cargando' : 'LATGPS'}
    >
      <View style={styles.stage}>
        <Ring progress={pulse} offset={0} />
        <Ring progress={pulse} offset={0.5} />
        <Svg width={SIZE} height={88} viewBox="-4 -4 140 96">
          <APolygon
            points={ISO_OUTER}
            fill={palette.red[500]}
            stroke={palette.red[500]}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeDasharray={PERIMETER}
            animatedProps={outline}
          />
        </Svg>
        <Animated.View style={[styles.arrowLayer, arrowStyle]}>
          <Svg width={SIZE} height={88} viewBox="-4 -4 140 96">
            <APolygon
              points={ISO_ARROW}
              fill={dark ? '#FFFFFF' : palette.neutral[900]}
              animatedProps={arrowProps}
            />
          </Svg>
        </Animated.View>
      </View>
      {waiting && slow && (
        <Animated.Text
          entering={reduce ? undefined : FadeIn.duration(300)}
          style={[styles.label, { color: dark ? palette.neutral[300] : palette.neutral[500] }]}
        >
          Cargando…
        </Animated.Text>
      )}
    </Animated.View>
  );
}

/** Onda de ubicación: un anillo rojo que crece desde la A y se desvanece. Dos desfasadas = radar suave. */
function Ring({ progress, offset }: { progress: SharedValue<number>; offset: number }) {
  const style = useAnimatedStyle(() => {
    const p = (progress.value + offset) % 1;
    // Sin animación (antes de esperar o al terminar), invisible.
    const on = progress.value > 0 ? 1 : 0;
    return {
      opacity: on * (1 - p) * 0.35,
      transform: [{ scale: 0.55 + p * 1.25 }],
    };
  });
  return <Animated.View pointerEvents="none" style={[styles.ring, style]} />;
}

const RING = 168;

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  stage: { width: RING * 1.8, height: RING * 1.8, alignItems: 'center', justifyContent: 'center' },
  arrowLayer: { position: 'absolute' },
  ring: {
    position: 'absolute',
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 2,
    borderColor: palette.red[500],
  },
  label: {
    position: 'absolute',
    bottom: '22%',
    // Fuente del sistema: Archivo puede no estar cargada todavía mientras se espera.
    fontWeight: '500',
    fontSize: 14,
    letterSpacing: 0.3,
  },
});
