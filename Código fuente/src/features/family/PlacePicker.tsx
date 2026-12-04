import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { AppText } from '@/components/AppText';
import { TextField } from '@/components/TextField';
import { PlaceSearch } from '@/features/geofences/PlaceSearch';
import { PLACE_RADIUS_M } from '@/lib/arrivals';
import { haptics } from '@/lib/haptics';
import type { LatLng } from '@/services/api';
import { radius, space, useTheme } from '@/theme';
import { MAP_PROVIDER } from '@/features/map/provider';

export type PickedPlace = { name: string; lat: number; lng: number };

/**
 * Elegir un lugar por única vez para "Avísame cuando llegue": buscar la dirección o tocar el mapa. El punto se
 * ve con el círculo de llegada (150 m) y se le puede poner nombre ("Casa de la Antonia").
 */
export function PlacePicker({
  value,
  onChange,
  initialCenter,
}: {
  value?: PickedPlace;
  onChange: (p: PickedPlace) => void;
  /** Dónde abrir el mapa si aún no hay lugar (la ubicación de la persona o de la familia). */
  initialCenter: LatLng;
}) {
  const { colors, mapStyle, scheme } = useTheme();
  const map = useRef<MapView>(null);

  const fly = (lat: number, lng: number) =>
    map.current?.animateCamera(
      { center: { latitude: lat, longitude: lng }, zoom: 16 },
      { duration: 600 },
    );

  return (
    <View style={{ gap: space.sm }}>
      <View style={[styles.mapBox, { borderColor: colors.border }]}>
        <MapView
          ref={map}
          style={StyleSheet.absoluteFill}
          provider={MAP_PROVIDER}
          customMapStyle={mapStyle}
          userInterfaceStyle={scheme}
          initialRegion={{
            latitude: value?.lat ?? initialCenter[0],
            longitude: value?.lng ?? initialCenter[1],
            latitudeDelta: 0.012,
            longitudeDelta: 0.012,
          }}
          onPress={(e) => {
            haptics.tap();
            const { latitude, longitude } = e.nativeEvent.coordinate;
            onChange({
              name: value?.name || 'Lugar marcado en el mapa',
              lat: latitude,
              lng: longitude,
            });
          }}
          accessibilityLabel="Mapa. Toca para marcar el lugar a donde va"
        >
          {value && (
            <>
              <Circle
                center={{ latitude: value.lat, longitude: value.lng }}
                radius={PLACE_RADIUS_M}
                strokeColor={colors.primary}
                strokeWidth={2}
                fillColor={scheme === 'dark' ? 'rgba(220,74,76,0.18)' : 'rgba(202,24,26,0.12)'}
              />
              <Marker
                coordinate={{ latitude: value.lat, longitude: value.lng }}
                pinColor={colors.primary}
                draggable
                onDragEnd={(e) =>
                  onChange({
                    ...value,
                    lat: e.nativeEvent.coordinate.latitude,
                    lng: e.nativeEvent.coordinate.longitude,
                  })
                }
                accessibilityLabel={`Lugar elegido: ${value.name}`}
              />
            </>
          )}
        </MapView>
        <View style={styles.search} pointerEvents="box-none">
          <PlaceSearch
            onSelect={(p) => {
              onChange({ name: p.name, lat: p.lat, lng: p.lng });
              fly(p.lat, p.lng);
            }}
          />
        </View>
        {!value && (
          <View style={[styles.hint, { backgroundColor: colors.glass }]} pointerEvents="none">
            <AppText variant="caption" center>
              Busca la dirección o toca el mapa
            </AppText>
          </View>
        )}
      </View>
      {value && (
        <TextField
          label="Nombre del lugar"
          value={value.name}
          onChangeText={(t) => onChange({ ...value, name: t })}
          maxLength={40}
          placeholder="Ej.: Casa de la Antonia"
        />
      )}
      <AppText variant="caption" color="textMuted">
        {value
          ? `Cuenta como llegada a ${PLACE_RADIUS_M} m del punto. Es por esta vez: no queda guardado como zona.`
          : 'Una casa, un cumpleaños, el gimnasio. Es por esta vez: no queda guardado como zona.'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  mapBox: {
    height: 300,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  search: { position: 'absolute', top: space.sm, left: space.sm, right: space.sm },
  hint: {
    position: 'absolute',
    bottom: space.sm,
    alignSelf: 'center',
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
});
