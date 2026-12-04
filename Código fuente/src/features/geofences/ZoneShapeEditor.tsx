import { Eraser, Trash2, Undo2, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import MapView, { Circle, Marker, Polygon, Polyline } from 'react-native-maps';

import { AppText } from '@/components/AppText';
import { Chip } from '@/components/primitives';
import { useIsDesktop } from '@/components/WebFrame';
import { haptics } from '@/lib/haptics';
import {
  insertPoint,
  MAX_ZONE_POINTS,
  MIN_ZONE_POINTS,
  selfIntersects,
  zoneSizeLabel,
} from '@/lib/zones';
import type { LatLng, PlaceResult } from '@/services/api';

import { PlaceSearch } from './PlaceSearch';
import { radius, space, useTheme } from '@/theme';
import { MAP_PROVIDER } from '@/features/map/provider';

const toCoord = ([latitude, longitude]: LatLng) => ({ latitude, longitude });

/**
 * Dibuja una zona punto por punto: cada toque en el mapa agrega una esquina (se ubica entre las dos más
 * cercanas, así no se cruza). Tocar un punto lo selecciona: el siguiente toque en el mapa lo mueve ahí, o se
 * puede quitar. En el teléfono los puntos también se arrastran. Mínimo 3 puntos. Arriba, un buscador de
 * direcciones lleva el mapa al lugar (la casa, el colegio) para marcarlo desde ahí.
 */
/** Acceso rápido para llevar el mapa a un punto (devuelve undefined si no se pudo obtener). */
export type ZoneSpot = { label: string; icon: LucideIcon; get: () => Promise<LatLng | undefined> };

export function ZoneShapeEditor({
  points,
  onChange,
  initialCenter,
  height,
  overlay,
  spots,
}: {
  points: LatLng[];
  onChange: (points: LatLng[]) => void;
  /** Dónde abrir el mapa si todavía no hay puntos. */
  initialCenter: LatLng;
  /** Alto fijo; si no se indica, ocupa más de la mitad de la pantalla. */
  height?: number;
  /** Botones sobre el mapa (cerrar). */
  overlay?: ReactNode;
  /** Accesos rápidos para llevar el mapa a un lugar (ubicación del auto, la mía). */
  spots?: ZoneSpot[];
}) {
  const { colors, mapStyle, scheme } = useTheme();
  const map = useRef<MapView>(null);
  const [selected, setSelected] = useState<number>();
  const [history, setHistory] = useState<LatLng[][]>([]);
  const [place, setPlace] = useState<PlaceResult>();
  const window = useWindowDimensions();
  const desktop = useIsDesktop();
  // Mapa grande: es donde se trabaja. El formulario queda abajo y se alcanza con scroll.
  const mapH =
    height ??
    Math.round(
      Math.min(desktop ? 560 : 620, Math.max(360, window.height * (desktop ? 0.55 : 0.58))),
    );

  const goTo = (p: PlaceResult) => {
    setPlace(p);
    setSelected(undefined);
    map.current?.animateCamera(
      { center: { latitude: p.lat, longitude: p.lng }, zoom: 18 },
      { duration: 700 },
    );
  };

  const [busy, setBusy] = useState<string>();
  const jump = async (spot: ZoneSpot) => {
    setBusy(spot.label);
    try {
      const at = await spot.get();
      if (!at) return;
      haptics.tap();
      goTo({ id: spot.label, name: spot.label, address: '', lat: at[0], lng: at[1] });
    } finally {
      setBusy(undefined);
    }
  };

  // Al abrir: encuadra la zona existente, o centra en el lugar sugerido.
  useEffect(() => {
    const t = setTimeout(() => {
      if (points.length >= 2)
        map.current?.fitToCoordinates(points.map(toCoord), {
          edgePadding: { top: 70, right: 50, bottom: 70, left: 50 },
          animated: false,
        });
    }, 300);
    return () => clearTimeout(t);
    // Solo al abrir: después el usuario mueve el mapa a su gusto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commit = (next: LatLng[]) => {
    setHistory((h) => [...h.slice(-19), points]);
    onChange(next);
  };

  const onMapPress = (p: LatLng) => {
    if (selected !== undefined) {
      haptics.tap();
      commit(points.map((q, i) => (i === selected ? p : q)));
      setSelected(undefined);
      return;
    }
    if (points.length >= MAX_ZONE_POINTS) {
      haptics.error();
      return;
    }
    haptics.tap();
    commit(insertPoint(points, p));
  };

  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    haptics.tap();
    setHistory((h) => h.slice(0, -1));
    setSelected(undefined);
    onChange(prev);
  };

  const removeSelected = () => {
    if (selected === undefined) return;
    haptics.tap();
    commit(points.filter((_, i) => i !== selected));
    setSelected(undefined);
  };

  const clear = () => {
    haptics.tap();
    commit([]);
    setSelected(undefined);
  };

  const closed = points.length >= MIN_ZONE_POINTS;
  const crossed = closed && selfIntersects(points);
  const stroke = crossed ? colors.warning : colors.primary;
  const fill = crossed
    ? scheme === 'dark'
      ? 'rgba(245,158,11,0.2)'
      : 'rgba(245,158,11,0.15)'
    : scheme === 'dark'
      ? 'rgba(220,74,76,0.18)'
      : 'rgba(202,24,26,0.12)';

  const hint =
    selected !== undefined
      ? `Punto ${selected + 1} seleccionado: toca el mapa donde quieres moverlo`
      : points.length === 0
        ? 'Busca la dirección arriba y toca el mapa para marcar la primera esquina'
        : points.length < MIN_ZONE_POINTS
          ? `Marca ${MIN_ZONE_POINTS - points.length} esquina${MIN_ZONE_POINTS - points.length === 1 ? '' : 's'} más para cerrar la zona`
          : 'Toca para agregar esquinas · toca un punto para moverlo';

  return (
    <View>
      <View style={{ height: mapH }}>
        <MapView
          ref={map}
          style={StyleSheet.absoluteFill}
          provider={MAP_PROVIDER}
          customMapStyle={mapStyle}
          userInterfaceStyle={scheme}
          initialRegion={{
            latitude: initialCenter[0],
            longitude: initialCenter[1],
            // Cerca, a nivel de cuadra: las esquinas se marcan sobre las casas.
            latitudeDelta: 0.004,
            longitudeDelta: 0.004,
          }}
          onPress={(e) =>
            onMapPress([e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude])
          }
          accessibilityLabel="Mapa. Toca para marcar las esquinas de la zona"
        >
          {place && (
            // El lugar buscado: un punto oscuro de referencia, distinto de las esquinas.
            <Circle
              center={{ latitude: place.lat, longitude: place.lng }}
              radius={6}
              fillColor={colors.text}
              strokeColor={colors.surface}
              strokeWidth={2}
              zIndex={1}
            />
          )}
          {closed ? (
            <Polygon
              coordinates={points.map(toCoord)}
              strokeColor={stroke}
              strokeWidth={2}
              fillColor={fill}
            />
          ) : (
            points.length === 2 && (
              <Polyline coordinates={points.map(toCoord)} strokeColor={stroke} strokeWidth={2} />
            )
          )}
          {points.map((p, i) => (
            <Marker
              key={`${i}-${p[0]}-${p[1]}`}
              coordinate={toCoord(p)}
              pinColor={i === selected ? colors.text : colors.primary}
              draggable
              onPress={() => {
                haptics.tap();
                setSelected((s) => (s === i ? undefined : i));
              }}
              onDragEnd={(e) => {
                const c = e.nativeEvent.coordinate;
                commit(points.map((q, k) => (k === i ? [c.latitude, c.longitude] : q)));
                setSelected(undefined);
              }}
              accessibilityLabel={`Esquina ${i + 1} de la zona${i === selected ? ', seleccionada' : ''}. Toca para moverla`}
            />
          ))}
        </MapView>
        {overlay}
        <View style={styles.search} pointerEvents="box-none">
          <PlaceSearch onSelect={goTo} />
        </View>
        <View style={[styles.hint, { backgroundColor: colors.glass }]} pointerEvents="none">
          <AppText variant="caption" center accessibilityLiveRegion="polite">
            {hint}
          </AppText>
        </View>
      </View>

      <View style={styles.bar}>
        <AppText
          variant="caption"
          color={crossed ? 'warningText' : 'textMuted'}
          style={{ flex: 1 }}
          tabular
        >
          {crossed
            ? 'Los bordes se cruzan: mueve un punto'
            : closed
              ? `${points.length} puntos · ${zoneSizeLabel({ center: points[0], radiusM: 0, points })}`
              : `${points.length} de ${MIN_ZONE_POINTS} puntos`}
        </AppText>
        {selected !== undefined ? (
          <Chip label="Quitar punto" icon={Trash2} onPress={removeSelected} />
        ) : (
          <>
            {history.length > 0 && <Chip label="Deshacer" icon={Undo2} onPress={undo} />}
            {points.length > 0 && <Chip label="Borrar todo" icon={Eraser} onPress={clear} />}
          </>
        )}
      </View>
      {!!spots?.length && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.spots}
          keyboardShouldPersistTaps="handled"
        >
          {spots.map((sp) => (
            <Chip
              key={sp.label}
              label={busy === sp.label ? 'Buscando…' : sp.label}
              icon={sp.icon}
              onPress={() => void jump(sp)}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // A la derecha queda espacio para el botón de cerrar.
  search: { position: 'absolute', top: space.md, left: space.md, right: 72, maxWidth: 520 },
  spots: { gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.sm },
  hint: {
    position: 'absolute',
    bottom: space.md,
    left: space.lg,
    right: space.lg,
    alignItems: 'center',
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    minHeight: 44,
  },
});
