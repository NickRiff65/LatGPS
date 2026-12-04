import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { speedProfile } from '@/lib/speedProfile';
import type { Trip } from '@/services/api/types';
import { space, useTheme } from '@/theme';

const H = 72;

/**
 * Velocidad del viaje en el tiempo, con la línea del límite y los tramos sobre el límite en ámbar.
 * La línea vertical sigue a la reproducción; tocar el gráfico salta a ese momento.
 */
export function SpeedChart({
  trip,
  progress,
  limit,
  onSeek,
}: {
  trip: Trip;
  /** 0–1 en el tiempo del viaje. */
  progress: number;
  limit?: number;
  onSeek: (frac: number) => void;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const p = useMemo(
    () => speedProfile(trip.pathTimes, trip.pathSpeeds, w, H, limit),
    [trip.pathTimes, trip.pathSpeeds, w, limit],
  );
  const along = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const x = along * (Number.isFinite(w) ? w : 0);
  const summary =
    limit && p
      ? p.overMin > 0
        ? `${p.overMin} min sobre ${limit} km/h`
        : `Siempre bajo ${limit} km/h`
      : `Máx. ${trip.maxSpeed} km/h`;

  return (
    <View style={{ gap: space.xs }}>
      <View style={styles.head}>
        <AppText variant="caption" color="textMuted">
          Velocidad
        </AppText>
        <AppText
          variant="caption"
          tabular
          style={{ color: p && p.overMin > 0 ? colors.warning : colors.textMuted }}
        >
          {summary}
        </AppText>
      </View>
      <Pressable
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onPress={(e) => {
          if (!(w > 0)) return;
          const native = e.nativeEvent as { locationX?: number; offsetX?: number };
          const at = native.locationX ?? native.offsetX;
          if (!Number.isFinite(at)) return;
          onSeek(Math.max(0, Math.min(1, at / w)));
        }}
        accessibilityRole="adjustable"
        accessibilityLabel={`Gráfico de velocidad del viaje. Máxima ${trip.maxSpeed} km/h. ${summary}.`}
        accessibilityHint="Toca un punto para ir a ese momento del recorrido"
        style={{ height: H }}
      >
        {p && w > 0 && (
          <Svg width={w} height={H}>
            <Defs>
              <LinearGradient id="sp-fill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.text} stopOpacity={0.18} />
                <Stop offset="1" stopColor={colors.text} stopOpacity={0} />
              </LinearGradient>
              {p.limitY !== undefined && (
                <ClipPath id="sp-over">
                  <Rect x={0} y={0} width={w} height={p.limitY} />
                </ClipPath>
              )}
            </Defs>
            <Path d={p.area} fill="url(#sp-fill)" />
            <Path
              d={p.line}
              stroke={colors.text}
              strokeWidth={2}
              strokeLinejoin="round"
              fill="none"
            />
            {p.limitY !== undefined && (
              <G>
                {/* Lo que pasa sobre el límite, en ámbar (advertencia). */}
                <G clipPath="url(#sp-over)">
                  <Path d={p.area} fill={colors.warning} opacity={0.25} />
                  <Path
                    d={p.line}
                    stroke={colors.warning}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    fill="none"
                  />
                </G>
                <Line
                  x1={0}
                  x2={w}
                  y1={p.limitY}
                  y2={p.limitY}
                  stroke={colors.warning}
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
              </G>
            )}
            <Line x1={x} x2={x} y1={0} y2={H} stroke={colors.primary} strokeWidth={2} />
          </Svg>
        )}
        {p?.limitY !== undefined && w > 0 && (
          <AppText
            variant="caption"
            tabular
            style={[styles.limit, { top: Math.max(0, p.limitY - 16), color: colors.warning }]}
          >
            {limit}
          </AppText>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between' },
  limit: { position: 'absolute', right: 0, fontSize: 11 },
});
