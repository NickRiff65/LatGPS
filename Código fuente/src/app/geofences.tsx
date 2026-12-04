import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ChevronRight, Plus } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState, ErrorState, SkeletonList } from '@/components/feedback';
import { Chip } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { LockedFeature, Screen, Stagger } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { GEOFENCE_ICONS } from '@/features/geofences/icons';
import { ZoneThumb } from '@/features/geofences/ZoneThumb';
import { formatPlate } from '@/lib/format';
import { zoneSizeLabel } from '@/lib/zones';
import { syncPortalAccount } from '@/services/api/gpscontrolAdapter';
import { useGeofenceMutations, useGeofences, useSelectedVehicle } from '@/services/queries';
import { useSession } from '@/store/session';
import { toast, useUiStore } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

export default function Geofences() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vehicle, vehicles } = useSelectedVehicle();
  const selectVehicle = useUiStore((s) => s.selectVehicle);
  const vehicleName = vehicle ? (vehicle.alias ?? formatPlate(vehicle.plate)) : 'tu vehículo';
  const { data, isLoading, isError, refetch } = useGeofences(
    vehicle?.features.geofences ? vehicle.id : undefined,
  );
  const { update } = useGeofenceMutations(vehicle?.id);
  const permissions = useSession((s) => s.session?.user.permissions);
  const allowed = (code: string) => !permissions || permissions.includes(code);
  const canCreate = allowed('zones.create');
  const canEdit = allowed('zones.edit');
  useEffect(() => {
    if (!permissions) void syncPortalAccount();
  }, [permissions]);

  if (vehicle && !vehicle.features.geofences) {
    return (
      <Screen back dialog title="Geocercas">
        <LockedFeature feature="geofences" plate={vehicle.plate} />
      </Screen>
    );
  }

  return (
    <Screen
      back
      dialog
      title="Geocercas"
      subtitle="Zonas del vehículo. Te avisamos si entra o sale."
      right={
        canCreate ? (
          <Button
            label="Nueva"
            size="md"
            icon={<Plus size={18} color={colors.onPrimary} />}
            onPress={() => router.push('/geofence-editor')}
          />
        ) : undefined
      }
    >
      {/* Cada geocerca es de un vehículo: con varios, se elige de cuál ver y crear zonas. */}
      {(vehicles?.length ?? 0) > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space.sm, paddingBottom: space.md }}
        >
          {vehicles!.map((v) => (
            <Chip
              key={v.id}
              label={v.alias ?? formatPlate(v.plate)}
              selected={v.id === vehicle?.id}
              onPress={() => selectVehicle(v.id)}
            />
          ))}
        </ScrollView>
      )}
      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isLoading ? (
        <SkeletonList rows={3} />
      ) : !data?.length ? (
        <EmptyState
          kind="zone"
          title="Aún no tienes geocercas"
          body="Dibuja una zona alrededor de un lugar del vehículo. Es distinta de las zonas seguras de la familia."
          actionLabel={canCreate ? 'Crear geocerca' : undefined}
          onAction={canCreate ? () => router.push('/geofence-editor') : undefined}
        />
      ) : (
        <View style={{ gap: space.sm }}>
          {!canCreate && (
            <AppText variant="body" color="textMuted">
              Puedes ver las geocercas. Tu usuario no tiene permiso para crearlas ni modificarlas. Lo
              habilita el administrador de la empresa.
            </AppText>
          )}
          {data.map((g, i) => {
            const Icon = GEOFENCE_ICONS[g.icon].icon;
            const set = (patch: { notifyIn?: boolean; notifyOut?: boolean }) =>
              update.mutate({ id: g.id, patch }, { onSuccess: () => toast('Cambios guardados') });
            return (
              <Stagger key={g.id} index={i}>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <PressableScale
                    onPress={
                      canEdit
                        ? () => router.push({ pathname: '/geofence-editor', params: { id: g.id } })
                        : undefined
                    }
                    accessibilityLabel={`Editar ${g.name}, ${zoneSizeLabel(g).toLowerCase()}`}
                    style={styles.head}
                  >
                    <ZoneThumb zone={g} icon={Icon} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="headline">{g.name}</AppText>
                      <AppText variant="caption" color="textMuted">
                        {zoneSizeLabel(g)}
                      </AppText>
                      <AppText variant="caption" color="textMuted" numberOfLines={1}>
                        {`Para ${vehicleName}`}
                      </AppText>
                    </View>
                    <ChevronRight size={20} color={colors.textMuted} />
                  </PressableScale>
                  <View style={[styles.toggles, { borderColor: colors.border }]}>
                    <View style={styles.toggleRow}>
                      <AppText variant="label">Avisar al llegar</AppText>
                      <Toggle
                        label={`Avisar al llegar a ${g.name}`}
                        value={g.notifyIn}
                        disabled={!canEdit}
                        onChange={(notifyIn) => set({ notifyIn })}
                      />
                    </View>
                    <View style={styles.toggleRow}>
                      <AppText variant="label">Avisar al salir</AppText>
                      <Toggle
                        label={`Avisar al salir de ${g.name}`}
                        value={g.notifyOut}
                        disabled={!canEdit}
                        onChange={(notifyOut) => set({ notifyOut })}
                      />
                    </View>
                  </View>
                </View>
              </Stagger>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  toggles: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
  },
});
