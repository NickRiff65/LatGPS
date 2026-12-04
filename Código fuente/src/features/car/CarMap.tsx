import type { RootComponentInitialProps } from '@iternio/react-native-auto-play';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Polyline, PROVIDER_GOOGLE } from 'react-native-maps';

import { MemberShape } from '@/features/family/MemberShape';
import { useInterpolatedPosition } from '@/features/map/useInterpolatedPosition';
import { VehicleShape } from '@/features/map/VehicleShape';
import { toCoord } from '@/lib/geo';
import { darkColors, darkMapStyle, lightColors, lightMapStyle } from '@/theme';
import { useCarNav } from './carNavStore';

/** Zoom de la cámara mientras sigue tu posición. */
const FOLLOW_ZOOM = 16;
/** Sin ruta: Concepción, hasta tener tu ubicación. */
const FALLBACK = { latitude: -36.8268, longitude: -73.05 };

/** Punto a `m` metros en la dirección `heading`: deja tu flecha en la parte baja de la pantalla. */
function ahead(lat: number, lng: number, heading: number, m: number) {
  const rad = (heading * Math.PI) / 180;
  return {
    latitude: lat + (m * Math.cos(rad)) / 111_320,
    longitude: lng + (m * Math.sin(rad)) / (111_320 * Math.cos((lat * Math.PI) / 180)),
  };
}

/**
 * Mapa de la pantalla del auto (dentro del `MapTemplate`): la ruta, tu flecha y el destino. Las
 * indicaciones, el tiempo y la distancia los dibuja el auto con sus propias tarjetas. Como el auto no
 * tiene el `ThemeProvider` de la app, los colores salen directo del tema según el modo día/noche del auto.
 */
export function CarMap({ colorScheme, window }: RootComponentInitialProps) {
  const { path, me, heading, dest, navigating } = useCarNav();
  const map = useRef<MapView>(null);
  const dark = colorScheme === 'dark';
  const colors = dark ? darkColors : lightColors;
  const [latDelta, setLatDelta] = useState(0.01);
  const metersPerPx = (latDelta * 111_320) / Math.max(1, window.height);
  const coords = useMemo(() => path?.map(toCoord) ?? [], [path]);
  // Tu flecha se desliza entre lecturas del GPS (cada ~1 s), a 20 cuadros por segundo.
  const smooth = useInterpolatedPosition(
    me ? { latitude: me[0], longitude: me[1], heading } : undefined,
    1000,
    50,
  );

  // Siguiendo: la cámara va contigo, girando con tu rumbo (como Waze).
  const lat = me?.[0];
  const lng = me?.[1];
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    const mPerPx = (156_543 * Math.cos((lat * Math.PI) / 180)) / 2 ** FOLLOW_ZOOM;
    map.current?.animateCamera(
      {
        center: navigating
          ? ahead(lat, lng, heading, window.height * 0.2 * mPerPx)
          : { latitude: lat, longitude: lng },
        zoom: FOLLOW_ZOOM,
        heading: navigating ? heading : 0,
        pitch: navigating ? 35 : 0,
      },
      { duration: 900 },
    );
  }, [lat, lng, heading, navigating, window.height]);

  return (
    <View style={styles.fill}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_GOOGLE}
        customMapStyle={dark ? darkMapStyle : lightMapStyle}
        initialRegion={{
          ...(me ? toCoord(me) : FALLBACK),
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        }}
        toolbarEnabled={false}
        showsCompass={false}
        showsPointsOfInterests={false}
        onRegionChangeComplete={(r) => setLatDelta(r.latitudeDelta)}
      >
        {coords.length > 1 && (
          <>
            {/* Borde y línea: dos líneas opacas (nada transparente en las figuras del mapa). */}
            <Polyline
              coordinates={coords}
              strokeColor={colors.surface}
              strokeWidth={14}
              zIndex={10}
            />
            <Polyline coordinates={coords} strokeColor={colors.route} strokeWidth={9} zIndex={11} />
          </>
        )}
        {dest && (
          <MemberShape
            coordinate={toCoord(dest)}
            color={colors.text}
            selected
            metersPerPx={metersPerPx}
          />
        )}
        {me && (
          <VehicleShape
            coordinate={smooth ?? toCoord(me)}
            heading={smooth?.heading ?? heading}
            state="moving"
            selected
            metersPerPx={metersPerPx}
            color={colors.primary}
            marker="minimal"
          />
        )}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
