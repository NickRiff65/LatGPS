import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { motion, palette, useTheme } from '@/theme';

const W = 52;
const H = 32;
const THUMB = 26;
const PAD = 3;
const TRAVEL = W - THUMB - PAD * 2;

/**
 * Interruptor: encendido = verde lleno con la perilla a la derecha y un ✓; apagado = gris con la perilla
 * a la izquierda. El thumb se estira al presionar + háptico ligero.
 */
export function Toggle({
  value,
  onChange,
  label,
  disabled,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const progress = useDerivedValue(() => withTiming(value ? 1 : 0, { duration: motion.toggle.duration }));
  const pressed = useSharedValue(0);
  // El estirón va en su propio valor derivado: un withSpring dentro del estilo devuelve una animación,
  // no un número, y en Android dejaba la perilla del ancho del riel (se veía solo el borde verde).
  const stretch = useDerivedValue(() => withSpring(pressed.value * 6, { damping: 18 }));
  const offTrack = scheme === 'dark' ? palette.neutral[600] : palette.neutral[300];

  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [offTrack, colors.success]),
  }));
  // Al presionar, el thumb se estira hacia el lado al que va a moverse.
  const thumb = useAnimatedStyle(() => ({
    width: THUMB + stretch.value,
    transform: [{ translateX: progress.value * (TRAVEL - stretch.value) }],
  }));
  const check = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPressIn={() => (pressed.value = 1)}
      onPressOut={() => (pressed.value = 0)}
      onPress={() => {
        haptics.light();
        onChange(!value);
      }}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.thumb, thumb]}>
          <Animated.View style={check}>
            <Check size={16} strokeWidth={3} color={colors.success} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: W,
    height: H,
    borderRadius: H / 2,
    padding: PAD,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  thumb: {
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: palette.neutral[0],
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: palette.neutral[900],
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
