import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ErrorState, SkeletonList } from '@/components/feedback';
import { Chip } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Screen, Stagger } from '@/components/Screen';
import { VehicleAvatar } from '@/components/VehicleIcon';
import { formatPlate, stateLabel, vehicleState } from '@/lib/format';
import { bodyOf } from '@/lib/vehicles';
import type { Vehicle } from '@/services/api';
import { usePosition, useVehicles } from '@/services/queries';
import { radius, space, useTheme } from '@/theme';

function Row({ v, index }: { v: Vehicle; index: number }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { data: p } = usePosition(v.id);
  const state = vehicleState(p);
  return (
    <Stagger index={index}>
      <PressableScale
        onPress={() => router.push({ pathname: '/vehicle/[id]', params: { id: v.id } })}
        accessibilityLabel={`Editar ${v.alias ?? formatPlate(v.plate)}`}
        style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <VehicleAvatar body={bodyOf(v)} color={v.color} size={56} photoUrl={v.photoUrl} />
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="headline">{v.alias ?? 'Sin nombre'}</AppText>
          <AppText variant="caption" color="textMuted">
            {formatPlate(v.plate)} · {stateLabel(p, state, undefined, v.type === 'portable')}
          </AppText>
          <Chip
            label={
              v.type === 'portable'
                ? `GPS portátil · ${v.features.historyDays} días de historial`
                : `${v.features.historyDays} días de historial`
            }
          />
        </View>
      </PressableScale>
    </Stagger>
  );
}

export default function Vehicles() {
  const { data, isLoading, isError, refetch } = useVehicles();
  return (
    <Screen
      back
      title="Vehículos"
      subtitle="Ponles un nombre fácil de reconocer, como “Auto de mamá”."
    >
      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isLoading ? (
        <SkeletonList rows={2} />
      ) : (
        <View style={{ gap: space.sm }}>
          {data?.map((v, i) => (
            <Row key={v.id} v={v} index={i} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
});
