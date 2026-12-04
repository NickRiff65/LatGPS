import { useRouter } from 'expo-router';
import { ChevronRight, Wrench } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card, SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { formatPlate } from '@/lib/format';
import { formatKmTotal, maintenanceLabel, maintenanceStatus } from '@/lib/maintenance';
import type { MaintenanceItem, Vehicle } from '@/services/api';
import { useMaintenance, useOdometer } from '@/services/queries';
import { space, useTheme } from '@/theme';

/**
 * En Vencimientos: las mantenciones por kilometraje junto a las de fecha, para ver todo lo que le toca al
 * auto en un solo lugar. Lleva a Mantenimiento para agregarlas o marcarlas como hechas.
 */
export function MaintenanceSummary({ vehicles }: { vehicles: Vehicle[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { data } = useMaintenance();
  const items = data ?? [];
  const withItems = vehicles.filter((v) => items.some((m) => m.vehicleId === v.id));

  return (
    <>
      <SectionTitle>Por kilometraje</SectionTitle>
      <Card style={{ paddingVertical: space.xs }}>
        {withItems.map((v) => (
          <VehicleRows
            key={v.id}
            vehicle={v}
            items={items.filter((m) => m.vehicleId === v.id)}
            showName={vehicles.length > 1}
          />
        ))}
        <PressableScale
          onPress={() => router.push('/maintenance')}
          accessibilityRole="button"
          style={styles.link}
        >
          <Wrench size={18} color={colors.primaryText} />
          <AppText variant="label" color="primaryText" style={{ flex: 1 }}>
            {withItems.length
              ? 'Ver y agregar mantenciones'
              : 'Avisos de aceite, neumáticos y frenos según los km del GPS'}
          </AppText>
          <ChevronRight size={18} color={colors.textMuted} />
        </PressableScale>
      </Card>
    </>
  );
}

function VehicleRows({
  vehicle,
  items,
  showName,
}: {
  vehicle: Vehicle;
  items: MaintenanceItem[];
  showName: boolean;
}) {
  const { colors } = useTheme();
  const { data: odo } = useOdometer(vehicle.id);
  if (!odo) return null;
  return (
    <View style={[styles.group, { borderBottomColor: colors.border }]}>
      {showName && (
        <AppText variant="caption" color="textMuted">
          {`${vehicle.alias ?? 'Vehículo'} · ${formatPlate(vehicle.plate)} · ${formatKmTotal(odo.km)}`}
        </AppText>
      )}
      {items
        .map((m) => ({ m, s: maintenanceStatus(m, odo.km) }))
        .sort((a, b) => a.s.leftKm - b.s.leftKm)
        .map(({ m, s }) => {
          const tone =
            s.level === 'due'
              ? colors.danger
              : s.level === 'soon'
                ? colors.warningText
                : colors.textMuted;
          return (
            <View key={m.id} style={styles.row} accessible>
              <AppText variant="label" style={{ flex: 1 }} numberOfLines={1}>
                {maintenanceLabel(m)}
              </AppText>
              <AppText variant="caption" tabular style={{ color: tone }}>
                {s.leftKm > 0 ? `Faltan ${formatKmTotal(s.leftKm)}` : 'Toca ahora'}
              </AppText>
            </View>
          );
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.xs, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 32 },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
});
