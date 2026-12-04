import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { VehiclePhotoButton } from '@/features/map/VehiclePhotoButton';
import { MarkerPreview, TopViewPreview } from '@/features/map/TopViewPreview';
import { formatPlate } from '@/lib/format';
import { BODIES, bodyOf, DEFAULT_VEHICLE_COLOR, isLightColor, MARKER_STYLES, VEHICLE_COLORS } from '@/lib/vehicles';
import type { VehicleBody, VehicleMarkerStyle, VehicleType } from '@/services/api';
import { useUpdateVehicle, useVehicles } from '@/services/queries';
import { toast } from '@/store/ui';
import { palette, radius, space, useTheme } from '@/theme';

/** El tipo de equipo (portátil o cableado) lo define LATGPS; la carrocería solo ajusta la categoría. */
function typeFor(current: VehicleType, body: VehicleBody): VehicleType {
  if (current === 'portable') return 'portable';
  if (body === 'motorcycle') return 'motorcycle';
  if (body === 'scooter' || body === 'quad') return 'motorcycle';
  if (/^(pickup|van|minivan|minibus|school_bus|bus|truck|tractor)/.test(body)) return 'truck';
  return 'car';
}

/** Edición de vehículo. La foto opcional queda preparada en el modelo (photoUrl) para cuando el backend acepte archivos. */
export default function EditVehicle() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data } = useVehicles();
  const v = data?.find((x) => x.id === id);
  const update = useUpdateVehicle();
  const [alias, setAlias] = useState(v?.alias ?? '');
  const [body, setBody] = useState<VehicleBody>((v && bodyOf(v)) ?? 'sedan');
  const [color, setColor] = useState(v?.color ?? DEFAULT_VEHICLE_COLOR);
  const [marker, setMarker] = useState<VehicleMarkerStyle>(v?.marker ?? 'minimal');

  if (!v) return <Screen back title="Vehículo" />;
  const dirty = alias.trim() !== (v.alias ?? '') || body !== bodyOf(v) || color !== (v.color ?? DEFAULT_VEHICLE_COLOR) || marker !== (v.marker ?? 'minimal');

  return (
    <Screen back sheet title={alias || formatPlate(v.plate)} subtitle={`Patente ${formatPlate(v.plate)}`}>
      <VehiclePhotoButton vehicle={{ ...v, body, color }} size={88} />

      <SectionTitle>Nombre</SectionTitle>
      <TextField label="Nombre del vehículo" value={alias} onChangeText={setAlias} maxLength={28} placeholder="Ej.: Auto de mamá" />

      <SectionTitle>Tipo de vehículo</SectionTitle>
      <View style={styles.grid}>
        {BODIES.map((b) => {
          const selected = b.key === body;
          return (
            <PressableScale
              key={b.key}
              onPress={() => setBody(b.key)}
              accessibilityRole="radio"
              accessibilityLabel={b.label}
              accessibilityState={{ selected }}
              style={[
                styles.bodyTile,
                { backgroundColor: colors.surface, borderColor: selected ? colors.primary : colors.border },
                selected && { borderWidth: 2 },
              ]}
            >
              <TopViewPreview body={b.key} color={color} size={52} />
              <AppText variant="caption" center numberOfLines={2} color={selected ? 'text' : 'textMuted'}>
                {b.label}
              </AppText>
            </PressableScale>
          );
        })}
      </View>

      <SectionTitle>Color</SectionTitle>
      <View style={styles.wrap}>
        {VEHICLE_COLORS.map((c) => {
          const selected = c.hex === color;
          return (
            <PressableScale
              key={c.hex}
              onPress={() => setColor(c.hex)}
              accessibilityRole="radio"
              accessibilityLabel={c.label}
              accessibilityState={{ selected }}
              // Borde de 1 px: el negro y el blanco no se pierden sobre el fondo.
              style={[styles.swatch, { backgroundColor: c.hex, borderColor: colors.border }, selected && { borderColor: colors.text, borderWidth: 2 }]}
            >
              {selected && <Check size={20} color={isLightColor(c.hex) ? palette.neutral[900] : '#fff'} />}
            </PressableScale>
          );
        })}
      </View>

      <SectionTitle>Marcador en el mapa</SectionTitle>
      <View style={styles.wrap}>
        {MARKER_STYLES.map((m) => {
          const selected = m.key === marker;
          return (
            <PressableScale
              key={m.key}
              onPress={() => setMarker(m.key)}
              accessibilityRole="radio"
              accessibilityLabel={`Marcador: ${m.label}`}
              accessibilityState={{ selected }}
              style={[
                styles.markerTile,
                { backgroundColor: colors.surface, borderColor: selected ? colors.primary : colors.border },
                selected && { borderWidth: 2 },
              ]}
            >
              <MarkerPreview style={m.key} body={body} color={color} size={48} />
              <AppText variant="caption" center numberOfLines={2} color={selected ? 'text' : 'textMuted'}>
                {m.label}
              </AppText>
            </PressableScale>
          );
        })}
      </View>

      <Button
        label="Guardar"
        loading={update.isPending}
        disabled={!dirty}
        style={{ marginTop: space.xxl }}
        onPress={() =>
          update.mutate(
            { id: v.id, patch: { alias: alias.trim() || undefined, type: typeFor(v.type, body), body, color, marker } },
            { onSuccess: () => (toast('Vehículo actualizado'), router.back()), onError: () => toast('No pudimos guardar.', 'error') },
          )
        }
      />
      <AppText variant="caption" color="textMuted" center style={{ marginTop: space.md }}>
        La patente y el plan los gestiona el equipo LATGPS.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  bodyTile: {
    width: '31.5%',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: space.md,
    paddingHorizontal: 4,
    minHeight: 104,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatch: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  markerTile: {
    width: '31.5%',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.md,
    paddingHorizontal: 4,
  },
});
