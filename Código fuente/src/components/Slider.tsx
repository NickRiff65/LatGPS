import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from '@/lib/haptics';
import { AppText } from './AppText';
import { useTheme } from '@/theme';

const THUMB = 28;

type Props = {
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Vibra cada vez que se cruza un múltiplo de este valor (p. ej. cada 10 km/h). */
  hapticEvery?: number;
  onChange: (v: number) => void;
  onChangeEnd?: (v: number) => void;
  label: string;
  formatValue?: (v: number) => string;
  color?: string;
  /** Marcas con su número debajo del riel (p. ej. 40, 60, 80… km/h). */
  marks?: number[];
};

/** Slider con gestos en el UI thread. También es "ajustable" para VoiceOver/TalkBack. */
export function Slider({
  value,
  min,
  max,
  step = 1,
  hapticEvery,
  onChange,
  onChangeEnd,
  label,
  formatValue,
  color,
  marks,
}: Props) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const startX = useSharedValue(0);
  const lastBucket = useSharedValue(-1);
  const w = useSharedValue(0);

  const toX = (v: number, width: number) => ((v - min) / (max - min)) * width;

  useEffect(() => {
    if (width) x.value = withSpring(toX(value, width), { damping: 20, stiffness: 240 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, width]);

  const emit = (v: number) => onChange(v);
  const end = (v: number) => onChangeEnd?.(v);
  const buzz = () => haptics.tap();

  const valueAt = (px: number) => {
    'worklet';
    const raw = min + (Math.min(Math.max(px, 0), w.value) / Math.max(1, w.value)) * (max - min);
    return Math.round(raw / step) * step;
  };

  const handle = (px: number) => {
    'worklet';
    const clamped = Math.min(Math.max(px, 0), w.value);
    x.set(clamped);
    const v = valueAt(clamped);
    scheduleOnRN(emit, v);
    if (hapticEvery) {
      const bucket = Math.floor(v / hapticEvery);
      if (bucket !== lastBucket.value) {
        lastBucket.value = bucket;
        scheduleOnRN(buzz);
      }
    }
    return v;
  };

  const pan = usePanGesture({
    activeOffsetX: [-4, 4],
    onBegin: () => {
      'worklet';
      startX.value = x.value;
    },
    onUpdate: (e) => {
      'worklet';
      handle(startX.value + e.translationX);
    },
    onDeactivate: () => {
      'worklet';
      scheduleOnRN(end, valueAt(x.value));
    },
  });

  const tap = useTapGesture({
    onActivate: (e) => {
      'worklet';
      const v = handle(e.x - THUMB / 2);
      scheduleOnRN(end, v);
    },
  });

  const fill = useAnimatedStyle(() => ({ width: x.value + THUMB / 2 }));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const onLayout = (e: LayoutChangeEvent) => {
    const usable = e.nativeEvent.layout.width - THUMB;
    setWidth(usable);
    w.value = usable;
  };

  const adjust = (dir: 1 | -1) => {
    const v = Math.min(max, Math.max(min, value + dir * (hapticEvery ?? step)));
    onChange(v);
    onChangeEnd?.(v);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value, text: formatValue?.(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => adjust(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <GestureDetector gesture={pan}>
        <View>
          <GestureDetector gesture={tap}>
            <View style={styles.hit} onLayout={onLayout}>
              <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]} />
              <Animated.View
                style={[
                  styles.track,
                  styles.fill,
                  { backgroundColor: color ?? colors.primary },
                  fill,
                ]}
              />
              <Animated.View
                style={[styles.thumb, { borderColor: color ?? colors.primary }, thumb]}
              />
            </View>
          </GestureDetector>
        </View>
      </GestureDetector>
      {!!marks?.length && width > 0 && (
        <View
          style={styles.marks}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {marks.map((m) => {
            const left = toX(m, width) + THUMB / 2;
            const passed = m <= value;
            return (
              <View key={m} style={[styles.mark, { left: left - 16 }]}>
                <View
                  style={[
                    styles.tick,
                    { backgroundColor: passed ? (color ?? colors.primary) : colors.border },
                  ]}
                />
                <AppText variant="caption" color={m === value ? 'text' : 'textMuted'} tabular>
                  {m}
                </AppText>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { height: 44, justifyContent: 'center' },
  track: { position: 'absolute', left: THUMB / 2, right: THUMB / 2, height: 6, borderRadius: 3 },
  fill: { right: undefined, left: 0 },
  marks: { height: 30, marginTop: -6 },
  mark: { position: 'absolute', width: 32, alignItems: 'center', gap: 2 },
  tick: { width: 2, height: 6, borderRadius: 1 },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
