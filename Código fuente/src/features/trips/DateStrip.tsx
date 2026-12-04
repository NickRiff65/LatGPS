import { useEffect, useMemo, useRef } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PressableScale } from '@/components/PressableScale';
import { toDateKey } from '@/lib/format';
import { radius, space, useTheme } from '@/theme';

const WEEKDAY = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const ITEM_W = 56;

export type DayRange = { from: string; to: string };

/**
 * Calendario horizontal: solo los días que cubre el plan (15/30/90), con un punto rojo en los días
 * con actividad. En modo rango, el primer toque fija el inicio y el segundo el fin.
 */
export function DateStrip({
  historyDays,
  activeDays,
  range,
  onChange,
  rangeMode,
}: {
  historyDays: number;
  activeDays: Set<string>;
  range: DayRange;
  onChange: (r: DayRange) => void;
  rangeMode: boolean;
}) {
  const { colors } = useTheme();
  const list = useRef<FlatList<Date>>(null);
  const days = useMemo(() => {
    const out: Date[] = [];
    const today = new Date();
    for (let i = historyDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      out.push(d);
    }
    return out;
  }, [historyDays]);

  useEffect(() => {
    const t = setTimeout(() => list.current?.scrollToEnd({ animated: false }), 50);
    return () => clearTimeout(t);
  }, [days.length]);

  // El día elegido queda al centro de la tira (el de hoy, al final, queda lo más a la derecha posible).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const index = days.findIndex((d) => toDateKey(d) === range.to);
    if (index >= 0) list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
  }, [range.to, days]);

  const pick = (key: string) => {
    if (!rangeMode) return onChange({ from: key, to: key });
    if (range.from !== range.to || key < range.from) return onChange({ from: key, to: key });
    onChange({ from: range.from, to: key });
  };

  return (
    <FlatList
      ref={list}
      horizontal
      data={days}
      keyExtractor={(d) => toDateKey(d)}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: space.lg, gap: 6 }}
      getItemLayout={(_, i) => ({ length: ITEM_W + 6, offset: (ITEM_W + 6) * i, index: i })}
      renderItem={({ item }) => {
        const key = toDateKey(item);
        const selected = key >= range.from && key <= range.to;
        const edge = key === range.from || key === range.to;
        const active = activeDays.has(key);
        return (
          <PressableScale
            onPress={() => pick(key)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`${WEEKDAY[item.getDay()]} ${item.getDate()}${active ? ', con recorridos' : ', sin recorridos'}`}
            style={[
              styles.day,
              {
                backgroundColor: edge ? colors.text : selected ? colors.surfaceAlt : colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <AppText variant="caption" style={{ color: edge ? colors.bg : colors.textMuted }}>
              {WEEKDAY[item.getDay()]}
            </AppText>
            <AppText variant="headline" tabular style={{ color: edge ? colors.bg : colors.text }}>
              {item.getDate()}
            </AppText>
            <View
              style={[styles.dot, { backgroundColor: active ? colors.primary : 'transparent' }]}
            />
          </PressableScale>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  day: {
    width: ITEM_W,
    height: 72,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
