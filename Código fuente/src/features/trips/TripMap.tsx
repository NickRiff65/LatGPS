import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useReducedMotion } from 'react-native-reanimated';

import { VehicleShape } from '@/features/map/VehicleShape';
import { toCoord } from '@/lib/geo';
import { bodyOf } from '@/lib/vehicles';
import type { LatLng, Trip, Vehicle } from '@/services/api/types';
import { motion, useTheme } from '@/theme';
import type { PlaybackFrame } from './usePlayback';
import { MAP_PROVIDER } from '@/features/map/provider';

export type TripMapHandle = { fit: () => void };

/** Dibuja la ruta progresivamente (1.2 s, ease-out) cada vez que cambian los viajes mostrados. */
function useDrawnPath(path: LatLng[]) {
  const reduce = useReducedMotion();
  const [count, setCount] = useState(0);
  // Si cambia la ruta, el dibujo parte de cero (ajuste durante el render, sin efecto extra).
  const [drawnFor, setDrawnFor] = useState(path);
  if (drawnFor !== path) {
    setDrawnFor(path);
    setCount(0);
  }
  useEffect(() => {
    if (reduce) return;
    const start = Date.now();
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / motion.routeDraw.duration);
      const eased = 1 - (1 - t) ** 3;
      setCount(Math.max(2, Math.round(path.length * eased)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [path, reduce]);
  return reduce ? path : path.slice(0, count);
}

function Dot({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <View
      style={[
        styles.dot,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
      ]}
    />
  );
}

function TripLine({ trip, color }: { trip: Trip; color: string }) {
  const drawn = useDrawnPath(trip.path);
  return (
    <Polyline
      coordinates={drawn.map(toCoord)}
      strokeColor={color}
      strokeWidth={5}
      lineCap="round"
      lineJoin="round"
    />
  );
}

export const TripMap = forwardRef<
  TripMapHandle,
  { trips: Trip[]; frame?: PlaybackFrame; vehicle?: Vehicle; height: number }
>(function TripMap({ trips, frame, vehicle, height }, ref) {
  const { colors, mapStyle, scheme } = useTheme();
  const map = useRef<MapView>(null);
  const [latDelta, setLatDelta] = useState(0.15);

  const fit = () => {
    const coords = trips.flatMap((t) => t.path.filter((_, i) => i % 6 === 0)).map(toCoord);
    if (coords.length)
      map.current?.fitToCoordinates(coords, {
        edgePadding: { top: 48, right: 48, bottom: 48, left: 48 },
        animated: true,
      });
  };
  useImperativeHandle(ref, () => ({ fit }));
  useEffect(() => {
    const t = setTimeout(fit, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trips]);

  return (
    <MapView
      ref={map}
      style={{ height }}
      provider={MAP_PROVIDER}
      customMapStyle={mapStyle}
      userInterfaceStyle={scheme}
      initialRegion={{
        latitude: -36.8,
        longitude: -73.08,
        latitudeDelta: 0.15,
        longitudeDelta: 0.15,
      }}
      toolbarEnabled={false}
      showsCompass={false}
      onRegionChangeComplete={(r) => setLatDelta(r.latitudeDelta)}
      accessibilityLabel="Mapa del recorrido"
    >
      {trips.map((t) => (
        <TripLine key={t.id} trip={t} color={colors.route} />
      ))}
      {trips.map((t) => (
        <Marker
          key={`s${t.id}`}
          coordinate={toCoord(t.path[0])}
          anchor={{ x: 0.5, y: 0.5 }}
          tracksViewChanges={false}
          accessibilityLabel="Encendido de motor"
        >
          <Dot color={colors.success} />
        </Marker>
      ))}
      {trips.map((t) => (
        <Marker
          key={`e${t.id}`}
          coordinate={toCoord(t.path[t.path.length - 1])}
          anchor={{ x: 0.5, y: 0.5 }}
          tracksViewChanges={false}
          accessibilityLabel="Apagado de motor"
        >
          <Dot color={colors.danger} />
        </Marker>
      ))}
      {trips.flatMap((t) =>
        t.events
          .filter((e) => e.type === 'overspeed')
          .map((e) => (
            <Marker
              key={`o${t.id}${e.timestamp}`}
              coordinate={{ latitude: e.lat, longitude: e.lng }}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
              accessibilityLabel={`Exceso de velocidad, ${e.value} kilómetros por hora`}
            >
              <Dot color={colors.warning} size={16} />
            </Marker>
          )),
      )}
      {/* Figuras del mapa, no una vista dentro de un Marker: ver VehicleShape. */}
      {frame && (
        <VehicleShape
          coordinate={frame}
          heading={frame.heading}
          state="moving"
          metersPerPx={(latDelta * 111_320) / height}
          body={vehicle && bodyOf(vehicle)}
          color={vehicle?.color}
          marker={vehicle?.marker}
        />
      )}
    </MapView>
  );
});

const styles = StyleSheet.create({
  dot: { borderWidth: 3, borderColor: '#FFFFFF' },
});
