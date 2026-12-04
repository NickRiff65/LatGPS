import { useEffect } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motion, tabular, useTheme } from '@/theme';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

function Digit({ d, size, lh, color, font }: { d: number; size: number; lh: number; color: string; font: string }) {
  const y = useSharedValue(-d * lh);
  useEffect(() => {
    y.value = withTiming(-d * lh, { duration: motion.counter, easing: motion.ease });
  }, [d, lh, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={{ height: lh, overflow: 'hidden' }}>
      <Animated.View style={style}>
        {DIGITS.map((n) => (
          <Animated.Text
            key={n}
            allowFontScaling={false}
            style={[tabular, { fontSize: size, lineHeight: lh, height: lh, color, fontFamily: font }]}
          >
            {n}
          </Animated.Text>
        ))}
      </Animated.View>
    </View>
  );
}

/** Contador que "rueda" dígito por dígito al cambiar (velocidad, km). Cifras tabulares: no salta el ancho. */
export function AnimatedNumber({
  value,
  size = 40,
  style,
  accessibilityLabel,
}: {
  value: number;
  size?: number;
  style?: TextStyle;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const lh = Math.round(size * 1.1);
  const digits = String(Math.max(0, Math.round(value))).split('').map(Number);
  const color = (style?.color as string) ?? colors.text;
  const font = (style?.fontFamily as string) ?? 'ArchivoCondensed';
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={accessibilityLabel ?? String(Math.round(value))}
    >
      {digits.map((d, i) => (
        <Digit key={digits.length - i} d={d} size={size} lh={lh} color={color} font={font} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row' } });
