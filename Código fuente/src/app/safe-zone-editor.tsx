import { useLocalSearchParams, useRouter } from 'expo-router';
import { Trash2, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { confirmAction } from '@/lib/confirm';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip, IconButton, SectionTitle } from '@/components/primitives';
import { DesktopDialog } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { TimeField } from '@/components/TimeField';
import { Toggle } from '@/components/Toggle';
import { useIsDesktop } from '@/components/WebFrame';
import { GEOFENCE_ICONS } from '@/features/geofences/icons';
import { ZoneShapeEditor } from '@/features/geofences/ZoneShapeEditor';
import { DAY_LABELS, daysLabel, WEEKDAYS } from '@/lib/arrivals';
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
  useFamilyMembers,
  useFamilyPositions,
  useSafeZones,
  useZoneMutations,
} from '@/services/queries';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

/** "Sofía y Martina". */
const names = (list: string[]) =>
  list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;

/** Centro de Concepción, si todavía no hay ubicación de nadie. */
const FALLBACK: LatLng = [-36.8268, -73.05];

/**
 * Crear o editar una zona segura de la familia: se dibuja su contorno punto por punto en el mapa,
 * se elige el ícono y a quién aplica (toda la familia o algunos integrantes).
 */
/** Al editar, espera a que lleguen las zonas: el formulario parte con los datos de la zona (y sus puntos). */
export default function SafeZoneEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data: zones } = useSafeZones();
  if (id && !zones) return null;
  return <SafeZoneForm key={id ?? 'new'} />;
}

function SafeZoneForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const desktop = useIsDesktop();
  const { colors } = useTheme();
  const { data: zones } = useSafeZones();
  const { data: members } = useFamilyMembers();
  const { data: positions } = useFamilyPositions();
  const { create, update, remove } = useZoneMutations();
  const existing = zones?.find((z) => z.id === id);
  const locked = existing?.isOwn === false;

  const first = positions?.[0];
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState<GeofenceIcon>(existing?.icon ?? 'home');
  // Las zonas antiguas (círculo) se abren como 8 puntos para ajustarlas.
  const [points, setPoints] = useState<LatLng[]>(
    existing?.points ?? (existing ? circleToPoints(existing.center, existing.radiusM) : []),
  );
  const initialCenter: LatLng = existing?.center ?? (first ? [first.lat, first.lng] : FALLBACK);
  const ready = points.length >= MIN_ZONE_POINTS && !selfIntersects(points);
  /** Vacío = toda la familia. */
  const [memberIds, setMemberIds] = useState<string[]>(existing?.memberIds ?? []);
  // Hora de llegada esperada (opcional): si a esa hora no está en la zona, aviso "aún no llega".
  const [arriveOn, setArriveOn] = useState(!!existing?.arriveBy);
  const [arriveTime, setArriveTime] = useState(existing?.arriveBy?.time ?? '08:15');
  const [arriveDays, setArriveDays] = useState<number[]>(existing?.arriveBy?.days ?? WEEKDAYS);
  const [nameError, setNameError] = useState<string>();
  const [active, setActive] = useState(existing?.isActive !== false);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/safe-zones'));

  const toggleMember = (mid: string) =>
    setMemberIds((list) => (list.includes(mid) ? list.filter((x) => x !== mid) : [...list, mid]));

  const submit = () => {
    if (locked) return;
    if (!ready) return;
    if (!name.trim()) {
      haptics.error();
      return setNameError('Ponle un nombre, por ejemplo "Casa" o "Colegio".');
    }
    const center = zoneCenter(points);
    const body = {
      name: name.trim(),
      icon,
      center,
      radiusM: zoneRadiusM(points, center),
      points,
      memberIds,
      isActive: active,
      arriveBy: arriveOn && arriveDays.length ? { time: arriveTime, days: arriveDays } : undefined,
    };
    const done = {
      onSuccess: () => {
        toast(existing ? 'Zona actualizada' : 'Zona creada');
        close();
      },
      onError: (err: unknown) =>
        toast(
          err instanceof ApiError ? err.message : 'No pudimos guardar la zona. Inténtalo de nuevo.',
          'error',
        ),
    };
    if (existing) update.mutate({ id: existing.id, patch: body }, done);
    else create.mutate(body, done);
  };

  const confirmRemove = () => {
    if (!existing) return;
    const go = () =>
      remove.mutate(existing.id, { onSuccess: () => (toast('Zona eliminada'), close()) });
    confirmAction({
      title: `¿Eliminar ${existing.name}?`,
      message: 'Dejarán de llegar los avisos de llegada y salida de esta zona.',
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: go,
    });
  };

  const content = (
    <>
      <ZoneShapeEditor
        points={points}
        onChange={setPoints}
        initialCenter={initialCenter}
        overlay={
          <View style={[styles.close, { top: desktop ? space.md : insets.top + space.sm }]}>
            <IconButton icon={X} label="Cerrar" size={44} onPress={close} />
          </View>
        }
      />

      <ScrollView
        contentContainerStyle={{
          padding: space.lg,
          paddingBottom: (desktop ? 0 : insets.bottom) + space.xxl,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <AppText variant="title">{existing ? 'Editar zona segura' : 'Nueva zona segura'}</AppText>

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
          placeholder="Ej.: Casa de los abuelos"
        />
        <View style={styles.chips}>
          {(Object.keys(GEOFENCE_ICONS) as GeofenceIcon[]).map((k) => (
            <Chip
              key={k}
              label={GEOFENCE_ICONS[k].label}
              icon={GEOFENCE_ICONS[k].icon}
              selected={icon === k}
              onPress={() => {
                setIcon(k);
                // Si el nombre era el de un ícono (o está vacío), lo cambia junto con el ícono.
                if (!name || Object.values(GEOFENCE_ICONS).some((v) => v.label === name))
                  setName(k === 'pin' ? '' : GEOFENCE_ICONS[k].label);
              }}
            />
          ))}
        </View>

        <SectionTitle>A quién aplica</SectionTitle>
        <View style={styles.chips}>
          <Chip
            label="Toda la familia"
            selected={memberIds.length === 0}
            onPress={() => setMemberIds([])}
          />
          {(members ?? []).map((m) => (
            <Chip
              key={m.id}
              label={m.name}
              selected={memberIds.includes(m.id)}
              onPress={() => toggleMember(m.id)}
            />
          ))}
        </View>
        <AppText variant="caption" color="textMuted" style={{ marginTop: space.sm }}>
          Al guardarla queda vigilando entradas y salidas. No hace falta armar otra alerta.
        </AppText>

        <SectionTitle>Estado</SectionTitle>
        <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.boxRow}>
            <View style={{ flex: 1 }}>
              <AppText variant="label">Zona activa</AppText>
              <AppText variant="caption" color="textMuted">
                Si la apagas, dejan de llegar los avisos de esta zona.
              </AppText>
            </View>
            <Toggle label="Zona activa" value={active} onChange={setActive} disabled={locked} />
          </View>
        </View>

        <SectionTitle>Hora de llegada</SectionTitle>
        <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.boxRow}>
            <View style={{ flex: 1 }}>
              <AppText variant="label">Avisarme si no llega a tiempo</AppText>
              <AppText variant="caption" color="textMuted">
                Por ejemplo, al colegio a las 8:15 de lunes a viernes.
              </AppText>
            </View>
            <Toggle label="Avisarme si no llega a tiempo" value={arriveOn} onChange={setArriveOn} />
          </View>
          {arriveOn && (
            <View style={{ gap: space.md, paddingBottom: space.md }}>
              <TimeField label="Debe estar a las" value={arriveTime} onChange={setArriveTime} />
              <View style={styles.chips} accessibilityLabel="Días">
                {DAY_LABELS.map((d, i) => (
                  <Chip
                    key={i}
                    label={d}
                    selected={arriveDays.includes(i)}
                    onPress={() =>
                      setArriveDays((list) =>
                        list.includes(i) ? list.filter((x) => x !== i) : [...list, i].sort(),
                      )
                    }
                  />
                ))}
              </View>
              <AppText variant="caption" color={arriveDays.length ? 'textMuted' : 'warningText'}>
                {arriveDays.length
                  ? `Si a las ${arriveTime} (${daysLabel(arriveDays)}) ${
                      memberIds.length
                        ? names(
                            memberIds.map((mid) => members?.find((m) => m.id === mid)?.name ?? ''),
                          )
                        : 'alguien de la familia'
                    } ${memberIds.length > 1 ? 'no están' : 'no está'} en la zona, te avisamos.`
                  : 'Elige al menos un día.'}
              </AppText>
            </View>
          )}
        </View>

        {locked ? (
          <AppText variant="body" color="textMuted" style={{ marginTop: space.xl }}>
            {`Esta zona la creó ${existing?.ownerName ?? 'otra persona'}. Solo ella puede editarla o eliminarla.`}
          </AppText>
        ) : (
          <Button
            label={existing ? 'Guardar cambios' : 'Crear zona segura'}
            onPress={submit}
            loading={create.isPending || update.isPending}
            disabled={!ready}
            style={{ marginTop: space.xl }}
          />
        )}
        {existing && !locked && (
          <Button
            label="Eliminar zona"
            variant="ghost"
            icon={<Trash2 size={18} color={colors.primaryText} />}
            onPress={confirmRemove}
            loading={remove.isPending}
            style={{ marginTop: space.sm }}
          />
        )}
      </ScrollView>
    </>
  );

  const wrap = (children: ReactNode) =>
    desktop ? (
      <DesktopDialog onClose={close} maxWidth={640}>
        {children}
      </DesktopDialog>
    ) : (
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {children}
      </KeyboardAvoidingView>
    );

  return wrap(content);
}

const styles = StyleSheet.create({
  close: { position: 'absolute', right: space.lg },
  box: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
  },
  boxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingVertical: space.sm,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
});
