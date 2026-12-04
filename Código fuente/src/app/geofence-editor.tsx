import { useLocalSearchParams, useRouter } from 'expo-router';
import { Car, LocateFixed, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { confirmAction } from '@/lib/confirm';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip, IconButton, SectionTitle } from '@/components/primitives';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { GEOFENCE_ICONS } from '@/features/geofences/icons';
import { ZoneShapeEditor } from '@/features/geofences/ZoneShapeEditor';
import { haptics } from '@/lib/haptics';
import {
  circleToPoints,
  MIN_ZONE_POINTS,
  selfIntersects,
  zoneCenter,
  zoneRadiusM,
} from '@/lib/zones';
import { ApiError, type GeofenceIcon, type LatLng } from '@/services/api';
import {
  useGeofenceMutations,
  useGeofences,
  usePosition,
  useSelectedVehicle,
} from '@/services/queries';
import { myLocation } from '@/lib/location';
import { useSession } from '@/store/session';
import { syncPortalAccount } from '@/services/api/gpscontrolAdapter';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

/** Crear o editar una geocerca dibujando su contorno punto por punto en el mapa. */
/** Al editar, espera a que lleguen las geocercas: el formulario parte con los datos de la zona (y sus puntos). */
export default function GeofenceEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { vehicle } = useSelectedVehicle();
  const { data: list } = useGeofences(vehicle?.id);
  if (id && !list) return null;
  return <GeofenceForm key={id ?? 'new'} />;
}

function GeofenceForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { vehicle } = useSelectedVehicle();
  const { data: position } = usePosition(vehicle?.id);
  const { data: list } = useGeofences(vehicle?.id);
  const { create, update, remove } = useGeofenceMutations(vehicle?.id);
  const permissions = useSession((s) => s.session?.user.permissions);
  const canChange = !permissions || permissions.includes(id ? 'zones.edit' : 'zones.create');
  useEffect(() => {
    if (!permissions) void syncPortalAccount();
  }, [permissions]);
  const existing = list?.find((g) => g.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState<GeofenceIcon>(existing?.icon ?? 'home');
  // Las geocercas antiguas (círculo) se abren como 8 puntos para ajustarlas.
  const [points, setPoints] = useState<LatLng[]>(
    existing?.points ?? (existing ? circleToPoints(existing.center, existing.radiusM) : []),
  );
  const initialCenter: LatLng =
    existing?.center ?? (position ? [position.lat, position.lng] : [-36.82, -73.06]);
  const [notifyIn, setNotifyIn] = useState(existing?.notifyIn ?? true);
  const [notifyOut, setNotifyOut] = useState(existing?.notifyOut ?? true);
  const [nameError, setNameError] = useState<string>();

  const ready = points.length >= MIN_ZONE_POINTS && !selfIntersects(points);

  const submit = () => {
    if (!canChange) {
      haptics.error();
      toast(
        'Tu usuario no tiene permiso para guardar geocercas. Lo habilita el administrador de la empresa.',
        'error',
      );
      return;
    }
    if (!vehicle || !ready) return;
    if (!name.trim()) {
      haptics.error();
      return setNameError('Ponle un nombre, por ejemplo "Casa".');
    }
    const center = zoneCenter(points);
    const body = {
      name: name.trim(),
      icon,
      center,
      radiusM: zoneRadiusM(points, center),
      points,
      notifyIn,
      notifyOut,
    };
    const done = {
      onSuccess: () => (toast(existing ? 'Geocerca actualizada' : 'Geocerca creada'), router.back()),
      onError: (err: unknown) =>
        toast(
          err instanceof ApiError ? err.message : 'No pudimos guardar la geocerca. Inténtalo de nuevo.',
          'error',
        ),
    };
    if (existing) update.mutate({ id: existing.id, patch: body }, done);
    else create.mutate({ ...body, vehicleId: vehicle.id }, done);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ZoneShapeEditor
        points={points}
        onChange={setPoints}
        initialCenter={initialCenter}
        spots={[
          ...(position
            ? [
                {
                  label: 'Ubicación del auto',
                  icon: Car,
                  get: async (): Promise<LatLng> => [position.lat, position.lng],
                },
              ]
            : []),
          { label: 'Mi ubicación', icon: LocateFixed, get: myLocation },
        ]}
        overlay={
          <View style={[styles.close, { top: insets.top + space.sm }]}>
            <IconButton icon={X} label="Cerrar" size={44} onPress={() => router.back()} />
          </View>
        }
      />

      <ScrollView
        contentContainerStyle={{ padding: space.lg, paddingBottom: insets.bottom + space.xxl }}
        keyboardShouldPersistTaps="handled"
      >
        <AppText variant="title">{existing ? 'Editar geocerca' : 'Nueva geocerca'}</AppText>

        <SectionTitle>Nombre e ícono</SectionTitle>
        <TextField
          label="Nombre de la zona"
          value={name}
          onChangeText={(t) => {
            setName(t);
            setNameError(undefined);
          }}
          error={nameError}
          maxLength={24}
        />
        <View style={styles.icons}>
          {(Object.keys(GEOFENCE_ICONS) as GeofenceIcon[]).map((k) => (
            <Chip
              key={k}
              label={GEOFENCE_ICONS[k].label}
              icon={GEOFENCE_ICONS[k].icon}
              selected={icon === k}
              onPress={() => {
                setIcon(k);
                if (!name || Object.values(GEOFENCE_ICONS).some((v) => v.label === name))
                  setName(k === 'pin' ? '' : GEOFENCE_ICONS[k].label);
              }}
            />
          ))}
        </View>

        <SectionTitle>Avisos</SectionTitle>
        <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.row}>
            <AppText variant="label">Cuando llegue</AppText>
            <Toggle label="Avisar al llegar" value={notifyIn} onChange={setNotifyIn} />
          </View>
          <View style={styles.row}>
            <AppText variant="label">Cuando salga</AppText>
            <Toggle label="Avisar al salir" value={notifyOut} onChange={setNotifyOut} />
          </View>
        </View>

        <Button
          label={existing ? 'Guardar cambios' : 'Crear geocerca'}
          onPress={submit}
          loading={create.isPending || update.isPending}
          disabled={!ready || !canChange}
          style={{ marginTop: space.xl }}
        />
        {existing && (
          <Button
            label="Eliminar zona"
            variant="ghost"
            icon={<Trash2 size={18} color={colors.primaryText} />}
            onPress={() =>
              confirmAction({
                title: `¿Eliminar ${existing.name}?`,
                message: 'Dejarás de recibir avisos de esta zona.',
                confirmLabel: 'Eliminar',
                destructive: true,
                onConfirm: () =>
                  remove.mutate(existing.id, {
                    onSuccess: () => (toast('Zona eliminada'), router.back()),
                  }),
              })
            }
            style={{ marginTop: space.sm }}
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  close: { position: 'absolute', right: space.lg },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
  box: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
  },
});
