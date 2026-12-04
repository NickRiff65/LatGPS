import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { askChoice } from '@/lib/confirm';
import type { ChoiceOption } from '@/store/ui';

import { PressableScale } from '@/components/PressableScale';
import { VehicleAvatar } from '@/components/VehicleIcon';
import { haptics } from '@/lib/haptics';
import { bodyOf } from '@/lib/vehicles';
import { api, type Vehicle } from '@/services/api';
import { keys } from '@/services/queries';
import { toast } from '@/store/ui';
import { useTheme } from '@/theme';

const PICK_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.7,
};

/**
 * Avatar del vehículo que se puede tocar para subir su foto (galería o cámara). Con foto, también
 * permite cambiarla o quitarla. En web abre directamente el selector de archivos.
 */
export function VehiclePhotoButton({ vehicle, size = 52 }: { vehicle: Vehicle; size?: number }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const name = vehicle.alias ?? 'tu vehículo';

  const run = async (task: () => Promise<Vehicle>, ok: string) => {
    setBusy(true);
    try {
      await task();
      await qc.invalidateQueries({ queryKey: keys.vehicles });
      haptics.success();
      toast(ok);
    } catch {
      haptics.error();
      toast('No pudimos guardar la foto. Inténtalo de nuevo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const pick = async (source: 'library' | 'camera') => {
    if (source === 'camera') {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted)
        return toast('Activa el permiso de cámara en Ajustes para tomar la foto.', 'info');
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(PICK_OPTIONS)
        : await ImagePicker.launchImageLibraryAsync(PICK_OPTIONS);
    const asset = !result.canceled ? result.assets?.[0] : undefined;
    if (!asset) return;
    await run(
      () =>
        api.vehicles.uploadPhoto(vehicle.id, {
          uri: asset.uri,
          mimeType: asset.mimeType,
          fileName: asset.fileName ?? undefined,
        }),
      'Foto del vehículo actualizada',
    );
  };

  const onPress = () => {
    const web = Platform.OS === 'web';
    // En web, sin foto, lo único posible es elegir un archivo: se abre directo.
    if (web && !vehicle.photoUrl) return void pick('library');
    const options: ChoiceOption[] = [
      ...(web ? [] : [{ label: 'Tomar foto', onPress: () => void pick('camera') }]),
      {
        label: web
          ? 'Elegir otra foto'
          : vehicle.photoUrl
            ? 'Elegir otra de la galería'
            : 'Elegir de la galería',
        onPress: () => void pick('library'),
      },
      ...(vehicle.photoUrl
        ? [
            {
              label: 'Quitar foto',
              style: 'destructive' as const,
              onPress: () =>
                void run(() => api.vehicles.removePhoto(vehicle.id), 'Quitamos la foto'),
            },
          ]
        : []),
      { label: 'Cancelar', style: 'cancel' as const },
    ];
    askChoice(`Foto de ${name}`, 'Se muestra en el mapa y en tus vehículos.', options);
  };

  return (
    <PressableScale
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={
        vehicle.photoUrl ? `Cambiar la foto de ${name}` : `Subir una foto de ${name}`
      }
      accessibilityState={{ busy }}
      hitSlop={8}
    >
      <VehicleAvatar
        body={bodyOf(vehicle)}
        color={vehicle.color}
        size={size}
        photoUrl={vehicle.photoUrl}
      />
      <View style={[styles.badge, { backgroundColor: colors.text, borderColor: colors.surface }]}>
        {busy ? (
          <ActivityIndicator size="small" color={colors.bg} />
        ) : (
          <Camera size={13} color={colors.bg} />
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
