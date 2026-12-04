import type BottomSheet from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { Layers, Minus, Navigation, Plus, Signpost, WifiOff } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import MapView, { Circle, Marker, Polygon } from 'react-native-maps';
import Animated, {
  Extrapolation,
  FadeInDown,
  FadeOutUp,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/primitives';
import { VehicleIcon } from '@/components/VehicleIcon';
import { useIsDesktop } from '@/components/WebFrame';
import {
  FAMILY_STRIP_H,
  FamilyEmergencyBanner,
  FamilyStrip,
  MapFilterBar,
  MemberCard,
} from '@/features/family/MapFamily';
import { MemberShape } from '@/features/family/MemberShape';
import { useMyLocation } from '@/features/family/useMyLocation';
import { DESKTOP_PANEL_W, DesktopPanel, PanelToggle, useSlide } from '@/features/map/DesktopPanel';
import {
  LayerPicker,
  MapHeader,
  MapSearchPill,
  SEARCH_PILL_H,
  VehicleCarousel,
} from '@/features/map/MapOverlays';
import { SelectedOverlay } from '@/features/map/SelectedOverlay';
import { useInterpolatedPosition, type Pose } from '@/features/map/useInterpolatedPosition';
import { useLayerSwitch } from '@/features/map/useLayerSwitch';
import { VehicleShape } from '@/features/map/VehicleShape';
import { SHEET_PEEK, VehicleSheet } from '@/features/map/VehicleSheet';
import { activeEmergencies, isMemberOffline } from '@/lib/family';
import { isPolygon } from '@/lib/zones';
import { shortStateLabel, vehicleState } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { useNow, useOnline } from '@/lib/hooks';
import { bodyOf } from '@/lib/vehicles';
import type { Position, Vehicle } from '@/services/api';
import {
  keys,
  useEngineState,
  useFamilyAlerts,
  useFamilyEnabled,
  useFamilyMembers,
  useFamilyPositions,
  useHandleFamilyAlert,
  useLivePositions,
  usePosition,
  useGeofences,
  useSafeZones,
  useSelectedVehicle,
} from '@/services/queries';
import { useSession } from '@/store/session';
import { toast, useUiStore } from '@/store/ui';
import { motion, radius, shadow, space, useTheme } from '@/theme';
import { APPLE_MAPS, MAP_PROVIDER } from '@/features/map/provider';

/** Clave que cambia con el zoom (en cuartos de nivel): obliga a recrear las figuras al cambiar de escala. */
const zoomKey = (zoom: number) => Math.round(zoom * 4);

const BIOBIO = { latitude: -36.81, longitude: -73.07, latitudeDelta: 0.12, longitudeDelta: 0.12 };
/**
 * El vehículo se mueve en pantalla a ~8 fps: cada figura es un overlay nativo que se recrea al moverse.
 * En Apple Maps (iPhone en Expo Go) no: borra y vuelve a crear cada polígono en cada cambio y, a ese ritmo, no alcanza a
 * dibujarlos (salían manchas negras). Ahí se mueve una vez por lectura del GPS (sin cuadros intermedios).
 */
const VEHICLE_FRAME_MS = APPLE_MAPS ? Number.POSITIVE_INFINITY : 125;
/** Zoom al abrir y al cambiar de vehículo. */
const FOCUS_ZOOM = 15;
/** Al tocar otro vehículo, la cámara vuela hacia él en 600 ms. */
const SELECT_FLY_MS = 600;
/** Debajo de esta velocidad el vehículo está detenido: se mantiene su última orientación. */
const STOPPED_KMH = 2;

/**
 * DIAGNÓSTICO del cierre en iOS: en Expo Go la app se cerraba al abrir el mapa con los vehículos
 * detallados (vista superior, hasta 20 figuras y halo animado por vehículo).
 * - Expo Go: mapa liviano. Los vehículos se ven, pero siempre con el marcador minimalista (pocas
 *   figuras, sin animación); sin etiqueta flotante y con el mapa estándar.
 * - Development build: todo activo, con el marcador que elija cada vehículo.
 * - EXPO_PUBLIC_MAP_SAFE=1: sin vehículos, por si el cierre vuelve.
 */
const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const NO_VEHICLES = process.env.EXPO_PUBLIC_MAP_SAFE === '1';
const LITE_MAP = IN_EXPO_GO || NO_VEHICLES;
/** Etiqueta flotante y flecha de borde. */
const SHOW_SELECTED_OVERLAY = !LITE_MAP;
/** Mapa apagado (mutedStandard, sin POIs) en Apple Maps. */
const MUTED_MAP = !LITE_MAP;
/** Vehículos dibujados con figuras del mapa. La familia (figuras más simples) se muestra siempre. */
const SHOW_VEHICLES = !NO_VEHICLES;
/** En Expo Go solo el marcador minimalista: los detallados son los que cerraban la app. */
const FORCE_MINIMAL = IN_EXPO_GO;
/** Al tocar a un integrante, la cámara se acerca a él. */
const MEMBER_ZOOM = 16;
/** Alto aproximado de la tarjeta del integrante (para que no tape a la persona en el mapa). */
const MEMBER_CARD_H = 150;
/** Escritorio: margen de los paneles y ancho de la columna del detalle. */
const DESKTOP_GAP = 16;
const DESKTOP_DETAIL_W = 400;

function LiveVehicle({
  v,
  selected,
  metersPerPx,
  zoom,
  mapScheme,
  onPose,
  onPress,
}: {
  v: Vehicle;
  selected: boolean;
  metersPerPx: number;
  zoom: number;
  mapScheme: 'light' | 'dark';
  /** Solo el seleccionado: informa su posición interpolada para la etiqueta flotante. */
  onPose?: (pose: Pose) => void;
  onPress: () => void;
}) {
  const { data: p } = usePosition(v.id);
  const { data: engine } = useEngineState(v.features.engineCut ? v.id : undefined);
  const state = vehicleState(p, undefined, engine?.blocked);
  // Detenido: el GPS puede reportar un rumbo cualquiera, así que se mantiene la última orientación en marcha.
  const [heading, setHeading] = useState(p?.heading ?? 0);
  if (p && p.speedKmh >= STOPPED_KMH && p.heading !== heading) setHeading(p.heading);
  const pose = useInterpolatedPosition(
    p ? { latitude: p.lat, longitude: p.lng, heading } : undefined,
    state === 'moving' ? 5000 : 800,
    VEHICLE_FRAME_MS,
  );
  useEffect(() => {
    if (pose) onPose?.(pose);
  }, [pose, onPose]);
  if (!pose) return null;
  return (
    <VehicleShape
      // Android (Google Maps, nueva arquitectura) no siempre aplica el cambio de forma de una figura ya
      // creada: al cambiar el zoom se vuelven a crear (solo al terminar el gesto, no en cada cuadro).
      key={zoomKey(zoom)}
      coordinate={pose}
      heading={pose.heading}
      state={state}
      selected={selected}
      metersPerPx={metersPerPx}
      zoom={zoom}
      mapScheme={mapScheme}
      body={bodyOf(v)}
      color={v.color}
      marker={FORCE_MINIMAL ? 'minimal' : v.marker}
      onPress={onPress}
    />
  );
}

export default function LiveMapScreen() {
  const { colors, mapStyle, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const map = useRef<MapView>(null);
  // Google Maps en Android se cae (NullPointerException nativo, no un error atrapable) si se le piden los
  // bordes antes de cargar: solo se consultan después de onMapReady.
  const mapReady = useRef(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const sheet = useRef<BottomSheet>(null);
  const online = useOnline();
  const qc = useQueryClient();
  const now = useNow(15_000);

  const desktop = useIsDesktop();
  const { vehicle, vehicles, isLoading, refetch } = useSelectedVehicle();
  const selectVehicle = useUiStore((s) => s.selectVehicle);
  const mapLayer = useUiStore((s) => s.mapLayer);
  const setMapLayer = useUiStore((s) => s.setMapLayer);
  const traffic = useUiStore((s) => s.traffic);
  const toggleTraffic = useUiStore((s) => s.toggleTraffic);
  const focusPoint = useUiStore((s) => s.focusPoint);

  useLivePositions(vehicles?.map((v) => v.id) ?? []);
  const { data: position, refetch: refetchPos, isRefetching } = usePosition(vehicle?.id);
  const { data: engine } = useEngineState(vehicle?.features.engineCut ? vehicle.id : undefined);
  const state = vehicleState(position, undefined, engine?.blocked);

  const [carouselOpen, setCarouselOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  // Escritorio: la lista (izquierda) y el detalle (derecha) se pueden ocultar con su pestaña.
  const [listOpen, setListOpen] = useState(true);
  const [detailOpen, setDetailOpen] = useState(true);
  const leftSlide = useSlide(listOpen, -(DESKTOP_PANEL_W + DESKTOP_GAP));
  const rightSlide = useSlide(detailOpen, DESKTOP_DETAIL_W + DESKTOP_GAP);

  // Familia en el mismo mapa.
  // Sin familia en el plan, el mapa es solo de vehículos y no se muestra el filtro.
  const familyOn = useFamilyEnabled();
  const storedFilter = useUiStore((s) => s.mapFilter);
  const mapFilter = familyOn ? storedFilter : 'vehicles';
  const setMapFilter = useUiStore((s) => s.setMapFilter);
  const selectedMemberId = useUiStore((s) => s.selectedMemberId);
  const selectMember = useUiStore((s) => s.selectMember);
  const { data: members } = useFamilyMembers();
  const { data: memberPositions } = useFamilyPositions();
  const { data: zones } = useSafeZones();
  const { data: geofences } = useGeofences(vehicle?.features.geofences ? vehicle.id : undefined);
  const { data: familyAlerts } = useFamilyAlerts();
  const handleAlert = useHandleFamilyAlert();
  const emergencies = activeEmergencies(familyAlerts);
  const emergency = emergencies[0];
  const sosMembers = new Set(emergencies.map((a) => a.memberId));
  const showVehicles = SHOW_VEHICLES && mapFilter !== 'family';
  const showFamily = mapFilter !== 'vehicles';
  const selectedMember = showFamily ? members?.find((m) => m.id === selectedMemberId) : undefined;
  const positionOf = (id: string) => memberPositions?.find((p) => p.memberId === id);

  const [showsMe, setShowsMe] = useState(false);
  // Quien administra la familia también aparece en el mapa ("Tú"), no solo los integrantes.
  const deviceMe = useMyLocation(showFamily, showsMe);
  const userName = useSession((s) => s.session?.user.name);
  // Quien coadministra también es integrante: su ubicación es la que comparte con la familia.
  const myMemberId = useSession((s) => s.session?.user.memberId);
  const selfPos = myMemberId ? memberPositions?.find((p) => p.memberId === myMemberId) : undefined;
  const me = showFamily && selfPos ? selfPos : deviceMe;
  const [mapSize, setMapSize] = useState({ width: window.width, height: window.height });
  // Con la hoja expandida del todo, el header flotante y los botones se ocultan: no queda texto sobre una franja de mapa.
  const [sheetFull, setSheetFull] = useState(false);
  // Altura de la hoja en vivo: los controles sobre el mapa se desvanecen y suben mientras la hoja sube a
  // completa, en el hilo de UI y al ritmo del dedo (antes desaparecían medio segundo después de llegar).
  const sheetIndex = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  const chromeStyle = useAnimatedStyle(() => {
    const t = interpolate(sheetIndex.value, [1.2, 1.85], [0, 1], Extrapolation.CLAMP);
    return { opacity: 1 - t, transform: [{ translateY: reduceMotion ? 0 : -24 * t }] };
  });
  // Zoom real de la cámara y la latitud del centro: de ahí sale el tamaño en pantalla de los marcadores (que se
  // dibujan en metros). Antes se calculaba con la región visible y el alto del mapa, y en Android alguno de los
  // dos llegaba mal tras mover la cámara: los marcadores quedaban gigantes.
  const [view, setView] = useState(() => ({
    // Zoom tipo web-mercator: 360° de longitud caben en 256 puntos a zoom 0.
    zoom: Math.log2((360 * (window.width / 256)) / BIOBIO.longitudeDelta),
    lat: BIOBIO.latitude,
  }));
  // Metros por punto de pantalla a ese zoom (teselas de 256 puntos).
  const metersPerPx = (156_543.033_92 * Math.cos((view.lat * Math.PI) / 180)) / 2 ** view.zoom;
  // Con otra pestaña abierta el mapa queda oculto y Android puede informar un tamaño o una región
  // falsos (los marcadores, que se dibujan en metros según el zoom, volvían gigantes). Mientras no se
  // ve, se ignoran; al volver se relee la región real del mapa.
  const mapVisible = useRef(true);
  /**
   * Lee del mapa la región que de verdad muestra. Es la fuente del tamaño de los marcadores: en Android el
   * aviso de fin de movimiento a veces no llega tras un vuelo de cámara (o llega con el mapa tapado) y los
   * marcadores quedaban gigantes al cambiar de persona o vehículo.
   */
  const syncRegion = useCallback(() => {
    if (!mapReady.current || !mapVisible.current) return;
    const apply = (zoom: number, lat: number) => {
      if (!Number.isFinite(zoom) || zoom <= 0) return;
      setView((prev) =>
        Math.abs(prev.zoom - zoom) < 0.005 && Math.abs(prev.lat - lat) < 0.001
          ? prev
          : { zoom, lat },
      );
    };
    map.current
      ?.getCamera?.()
      .then((c) => {
        if (typeof c.zoom === 'number') return apply(c.zoom, c.center.latitude);
        // Apple Maps no entrega zoom (solo altitud): se deduce de los bordes visibles.
        return map.current?.getMapBoundaries?.().then(({ northEast: ne, southWest: sw }) => {
          const lngDelta = Math.abs(ne.longitude - sw.longitude);
          if (lngDelta > 0)
            apply(
              Math.log2((360 * (window.width / 256)) / lngDelta),
              (ne.latitude + sw.latitude) / 2,
            );
        });
      })
      .catch(() => undefined);
  }, [window.width]);
  useFocusEffect(
    useCallback(() => {
      mapVisible.current = true;
      syncRegion();
      return () => {
        mapVisible.current = false;
      };
    }, [syncRegion]),
  );
  const zoom = view.zoom;
  // Satélite e híbrido son oscuros: el círculo de contraste va oscuro también.
  const mapScheme = mapLayer !== 'standard' || scheme === 'dark' ? 'dark' : 'light';
  const centeredFor = useRef<string | undefined>(undefined);
  const selectedPose = useRef<Pose | undefined>(undefined);

  const fly = useCallback(
    (
      latitude: number,
      longitude: number,
      zoomTo = FOCUS_ZOOM,
      duration: number = motion.camera.duration,
    ) => {
      map.current?.animateCamera({ center: { latitude, longitude }, zoom: zoomTo }, { duration });
      // Al terminar el vuelo, el tamaño de los marcadores se ajusta al zoom real (no solo al aviso del mapa).
      setTimeout(syncRegion, duration + 120);
    },
    [syncRegion],
  );

  // Al abrir y al cambiar de vehículo, la cámara vuela hacia él con zoom 15.
  useEffect(() => {
    if (!vehicle || !position || centeredFor.current === vehicle.id) return;
    centeredFor.current = vehicle.id;
    fly(position.lat, position.lng);
  }, [vehicle, position, fly]);

  // Desde una alerta: centrar en el punto del evento.
  useEffect(() => {
    if (focusPoint) fly(focusPoint.lat, focusPoint.lng, 16);
  }, [focusPoint, fly]);

  // Desde "Mi familia" (Ver en el mapa): volar al integrante en cuanto se conozca su ubicación.
  const flownToMember = useRef<string | undefined>(undefined);
  const selectedMemberPos = memberPositions?.find((p) => p.memberId === selectedMemberId);
  useEffect(() => {
    if (!selectedMemberId) flownToMember.current = undefined;
    if (!selectedMemberPos || flownToMember.current === selectedMemberId) return;
    flownToMember.current = selectedMemberId;
    fly(selectedMemberPos.lat, selectedMemberPos.lng, MEMBER_ZOOM, SELECT_FLY_MS);
  }, [selectedMemberId, selectedMemberPos, fly]);

  const centerOnMe = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;
    setShowsMe(true);
    const me = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    fly(me.coords.latitude, me.coords.longitude);
  };

  const flyToMe = (lat: number, lng: number) => {
    haptics.tap();
    selectMember(undefined);
    fly(lat, lng, MEMBER_ZOOM, SELECT_FLY_MS);
  };

  const centerOnVehicle = useCallback(() => {
    const p =
      selectedPose.current ?? (position && { latitude: position.lat, longitude: position.lng });
    if (p) fly(p.latitude, p.longitude);
  }, [position, fly]);

  // Cambio de capa sin destello blanco (ver useLayerSwitch).
  const layerSwitch = useLayerSwitch(
    map,
    mapLayer,
    setMapLayer,
    mapLayer === 'standard' ? colors.bg : '#1D1D1B',
  );

  // "Ver todos": encuadra vehículos y familia (según el filtro) dejando libre el header (arriba) y la hoja (abajo).
  const showAll = () => {
    const vehicleCoords = (showVehicles ? (vehicles ?? []) : [])
      .map((v) => qc.getQueryData<Position>(keys.position(v.id)))
      .filter((p): p is Position => !!p)
      .map((p) => ({ latitude: p.lat, longitude: p.lng }));
    const memberCoords = (showFamily ? (memberPositions ?? []) : []).map((p) => ({
      latitude: p.lat,
      longitude: p.lng,
    }));
    const myCoords = me ? [{ latitude: me.lat, longitude: me.lng }] : [];
    const coords = [...vehicleCoords, ...memberCoords, ...myCoords];
    if (coords.length)
      map.current?.fitToCoordinates(coords, {
        edgePadding: { top: 140, bottom: 320, left: 60, right: 60 },
        animated: true,
      });
    setTimeout(syncRegion, 900);
    setCarouselOpen(false);
  };

  const onSelectedPose = useCallback((p: Pose) => {
    selectedPose.current = p;
  }, []);
  const getSelectedCoordinate = useCallback(() => selectedPose.current, []);

  // Desde el panel de escritorio: seleccionar el vehículo y volar hacia él.
  const selectVehicleAndFly = (id: string) => {
    haptics.tap();
    selectMember(undefined);
    selectVehicle(id);
    centeredFor.current = id;
    const p = qc.getQueryData<Position>(keys.position(id));
    if (p) fly(p.lat, p.lng, Math.max(zoom, FOCUS_ZOOM), SELECT_FLY_MS);
  };

  // Otro integrante: el vuelo lo hace el efecto de arriba. El mismo: se vuelve a centrar.
  const focusMember = (id: string) => {
    haptics.tap();
    const p = positionOf(id);
    if (id !== selectedMemberId) selectMember(id);
    else if (p) fly(p.lat, p.lng, MEMBER_ZOOM, SELECT_FLY_MS);
  };

  const headerTop = insets.top + space.sm;
  // Debajo del header: filtro (o aviso de SOS de la familia) y luego el aviso sin conexión.
  const belowHeader = headerTop + 60;
  const showFilter = familyOn && !carouselOpen && !emergency;
  // Teléfono: barra "¿A dónde vas?" bajo los filtros, como en Google Maps y Mapas de Apple.
  const showSearch = !desktop && !carouselOpen && !emergency;
  const searchTop = belowHeader + (showFilter ? 50 : 0);
  const fabTop =
    headerTop + (carouselOpen ? 140 : emergency ? 196 : 108) + (showSearch ? SEARCH_PILL_H + 4 : 0);
  // Fila de la familia sobre la hoja: tocar a alguien lo encuentra en el mapa (en escritorio está el panel).
  const showStrip = showFamily && !desktop && !carouselOpen && !!members?.length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <MapView
        ref={map}
        onMapReady={() => {
          mapReady.current = true;
          setMapLoaded(true);
          // Al abrir, la cámara suele volar al vehículo justo mientras el mapa termina de cargar (antes de poder
          // leer el zoom): se relee varias veces en los primeros segundos.
          syncRegion();
          for (const ms of [500, 1200, 2500]) setTimeout(syncRegion, ms);
        }}
        style={StyleSheet.absoluteFill}
        provider={MAP_PROVIDER}
        initialRegion={BIOBIO}
        customMapStyle={mapLayer === 'standard' ? mapStyle : undefined}
        userInterfaceStyle={scheme}
        // Estándar apagado en Apple Maps (en Android lo da el estilo JSON): el vehículo resalta más que el mapa.
        mapType={MUTED_MAP && mapLayer === 'standard' && APPLE_MAPS ? 'mutedStandard' : mapLayer}
        showsPointsOfInterests={MUTED_MAP ? false : undefined}
        showsTraffic={traffic}
        showsUserLocation={showsMe}
        showsMyLocationButton={false}
        showsCompass={false}
        toolbarEnabled={false}
        // Con la fila de la familia y la tarjeta abierta, el centro del mapa sube: la persona queda a la vista.
        mapPadding={{
          top: insets.top + 56,
          right: 0,
          bottom:
            SHEET_PEEK +
            (showStrip ? FAMILY_STRIP_H : 0) +
            (selectedMember && !desktop ? MEMBER_CARD_H : 0),
          left: 0,
        }}
        onPress={() => {
          setLayersOpen(false);
          setCarouselOpen(false);
          selectMember(undefined);
        }}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (mapVisible.current && width > 100 && height > 100) setMapSize({ width, height });
        }}
        // El tamaño del vehículo en metros depende del zoom: se recalcula al terminar el gesto, no en cada cuadro.
        onRegionChangeComplete={syncRegion}
        onMapLoaded={layerSwitch.onMapLoaded}
        accessibilityLabel="Mapa con la ubicación de tus vehículos y tu familia"
      >
        {showVehicles &&
          geofences?.map((g) =>
            isPolygon(g) ? (
              <Polygon
                key={`geo-${g.id}`}
                coordinates={g.points.map(([latitude, longitude]) => ({ latitude, longitude }))}
                fillColor="rgba(202,24,26,0.12)"
                strokeColor={colors.primary}
                strokeWidth={2}
                zIndex={2}
              />
            ) : (
              <Circle
                key={`geo-${g.id}`}
                center={{ latitude: g.center[0], longitude: g.center[1] }}
                radius={g.radiusM}
                fillColor="rgba(202,24,26,0.12)"
                strokeColor={colors.primary}
                strokeWidth={2}
                zIndex={2}
              />
            ),
          )}
        {mapFilter === 'family' &&
          zones?.map((z) => {
            const fill = scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(29,29,27,0.05)';
            const stroke = scheme === 'dark' ? 'rgba(255,255,255,0.35)' : 'rgba(29,29,27,0.3)';
            // Zonas dibujadas punto por punto: polígono. Las antiguas: círculo.
            return isPolygon(z) ? (
              <Polygon
                key={z.id}
                coordinates={z.points.map(([latitude, longitude]) => ({ latitude, longitude }))}
                fillColor={fill}
                strokeColor={stroke}
                strokeWidth={1}
                zIndex={2}
              />
            ) : (
              <Circle
                key={z.id}
                center={{ latitude: z.center[0], longitude: z.center[1] }}
                radius={z.radiusM}
                fillColor={fill}
                strokeColor={stroke}
                strokeWidth={1}
                zIndex={2}
              />
            );
          })}
        {showFamily &&
          members?.map((m) => {
            const p = positionOf(m.id);
            if (!p) return null;
            return (
              <MemberShape
                key={`${m.id}:${zoomKey(zoom)}`}
                coordinate={{ latitude: p.lat, longitude: p.lng }}
                color={m.color}
                selected={m.id === selectedMemberId}
                sos={sosMembers.has(m.id)}
                accuracyM={p.accuracyM}
                offline={isMemberOffline(p, now) || p.paused}
                metersPerPx={metersPerPx}
                onPress={() => focusMember(m.id)}
              />
            );
          })}
        {me && (
          <MemberShape
            key={`me:${zoomKey(zoom)}`}
            coordinate={{ latitude: me.lat, longitude: me.lng }}
            color={colors.primary}
            accuracyM={me.accuracyM}
            metersPerPx={metersPerPx}
            onPress={() => flyToMe(me.lat, me.lng)}
          />
        )}
        {showVehicles &&
          vehicles?.map((v) => {
            const selected = v.id === vehicle?.id;
            return (
              <LiveVehicle
                key={v.id}
                v={v}
                selected={selected}
                metersPerPx={metersPerPx}
                zoom={zoom}
                mapScheme={mapScheme}
                onPose={selected ? onSelectedPose : undefined}
                onPress={() => {
                  if (!selected) {
                    haptics.tap();
                    selectVehicle(v.id);
                    centeredFor.current = v.id;
                    const p = qc.getQueryData<Position>(keys.position(v.id));
                    if (p) fly(p.lat, p.lng, Math.max(zoom, FOCUS_ZOOM), SELECT_FLY_MS);
                  }
                  sheet.current?.snapToIndex(1);
                }}
              />
            );
          })}
        {focusPoint && (
          <Marker
            coordinate={{ latitude: focusPoint.lat, longitude: focusPoint.lng }}
            pinColor={colors.warning}
            accessibilityLabel="Punto de la alerta"
          />
        )}
      </MapView>

      {layerSwitch.veil && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: layerSwitch.veil.color },
            layerSwitch.veilStyle,
          ]}
        >
          {layerSwitch.veil.uri && (
            <Image
              source={{ uri: layerSwitch.veil.uri }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              onLoad={layerSwitch.onVeilShown}
            />
          )}
        </Animated.View>
      )}

      {SHOW_SELECTED_OVERLAY && vehicle && (
        <SelectedOverlay
          map={map}
          getCoordinate={getSelectedCoordinate}
          plate={vehicle.plate}
          state={state}
          status={shortStateLabel(position, state, now, vehicle.type === 'portable')}
          area={{ top: headerTop + 56, bottom: mapSize.height - SHEET_PEEK, width: mapSize.width }}
          hidden={!mapLoaded || sheetFull || carouselOpen || !showVehicles}
          onCenter={centerOnVehicle}
        />
      )}

      {desktop && (
        <Animated.View style={[styles.desktopPanel, { width: DESKTOP_PANEL_W }, leftSlide]}>
          <PanelToggle
            edge="right"
            open={listOpen}
            label="la lista"
            onPress={() => setListOpen((o) => !o)}
          />
          <DesktopPanel
            vehicles={vehicles ?? []}
            members={members ?? []}
            positions={memberPositions ?? []}
            zones={zones ?? []}
            showVehicles={showVehicles}
            showFamily={showFamily}
            selectedVehicleId={vehicle?.id}
            selectedMemberId={selectedMember?.id}
            sosMembers={sosMembers}
            now={now}
            onSelectVehicle={selectVehicleAndFly}
            onSelectMember={focusMember}
            me={me && { name: userName ?? 'Tú', lat: me.lat, lng: me.lng }}
            onSelectMe={() => me && flyToMe(me.lat, me.lng)}
          />
        </Animated.View>
      )}

      {/* Controles sobre el mapa. En escritorio van en la franja entre el panel izquierdo y la columna del detalle. */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          // Con un panel oculto, los controles ocupan ese espacio (dejando libre su pestaña).
          desktop && {
            left: listOpen ? DESKTOP_PANEL_W + DESKTOP_GAP * 2 : DESKTOP_GAP * 3,
            right: detailOpen ? DESKTOP_DETAIL_W + DESKTOP_GAP * 2 : DESKTOP_GAP * 3,
          },
          !desktop && chromeStyle,
        ]}
        // Con la hoja completa los controles siguen montados (solo invisibles y sin toques): borrarlos y volver
        // a crearlos al bajar la hoja dejaba la interfaz sin aparecer en Android.
        pointerEvents={sheetFull ? 'none' : 'box-none'}
      >
        <MapHeader
          vehicle={vehicle}
          multiple={(vehicles?.length ?? 0) > 1}
          open={carouselOpen}
          onToggle={() => setCarouselOpen((o) => !o)}
          top={headerTop}
        />

        {showFilter && (
          <MapFilterBar
            value={mapFilter}
            onChange={(f) => {
              haptics.tap();
              setMapFilter(f);
            }}
            top={belowHeader}
          />
        )}

        {showSearch && (
          <MapSearchPill
            top={searchTop}
            onPress={() => router.push('/route')}
          />
        )}

        {emergency && (
          <FamilyEmergencyBanner
            alert={emergency}
            member={members?.find((m) => m.id === emergency.memberId)}
            top={belowHeader}
            now={now}
            onLocate={() => {
              if (mapFilter === 'vehicles') setMapFilter('all');
              focusMember(emergency.memberId);
            }}
            onHandle={() =>
              handleAlert.mutate(emergency.id, {
                onSuccess: () => toast('Avisamos a la familia que lo estás viendo'),
              })
            }
          />
        )}

        {showStrip && (
          <FamilyStrip
            members={(members ?? []).filter((m) => m.id !== myMemberId)}
            positions={memberPositions ?? []}
            selectedId={selectedMember?.id}
            sosMembers={sosMembers}
            now={now}
            bottom={SHEET_PEEK + space.sm}
            onSelect={focusMember}
          />
        )}

        {selectedMember && (
          <MemberCard
            member={selectedMember}
            position={positionOf(selectedMember.id)}
            zones={zones ?? []}
            vehicles={vehicles ?? []}
            sos={sosMembers.has(selectedMember.id)}
            bottom={
              desktop
                ? space.lg
                : SHEET_PEEK + space.sm + (showStrip ? FAMILY_STRIP_H + space.xs : 0)
            }
            now={now}
            onClose={() => selectMember(undefined)}
          />
        )}

        {carouselOpen && vehicles && (
          <VehicleCarousel
            vehicles={vehicles}
            selectedId={vehicle?.id}
            top={headerTop + 56}
            onShowAll={showAll}
            onClose={() => setCarouselOpen(false)}
            onSelect={(id) => {
              haptics.tap();
              selectVehicle(id);
              setCarouselOpen(false);
            }}
          />
        )}

        {!online && (
          <Animated.View
            entering={FadeInDown}
            exiting={FadeOutUp}
            style={[
              styles.offline,
              {
                top:
                  belowHeader +
                  (emergency ? 136 : showFilter ? 44 : 0) +
                  (showSearch ? SEARCH_PILL_H + 4 : 0),
                backgroundColor: colors.text,
              },
              shadow.soft,
            ]}
            accessibilityRole="alert"
          >
            <WifiOff size={18} color={colors.bg} />
            <AppText variant="label" style={{ color: colors.bg, flex: 1 }}>
              Sin conexión. Mostramos la última ubicación conocida.
            </AppText>
          </Animated.View>
        )}

        <View style={[styles.fabs, { top: fabTop }]}>
          <IconButton
            label={
              vehicle ? `Centrar en ${vehicle.alias ?? 'el vehículo'}` : 'Centrar en el vehículo'
            }
            renderIcon={(c) => (
              <VehicleIcon
                body={vehicle ? bodyOf(vehicle) : undefined}
                size={30}
                color={c}
                bg="transparent"
                mono
              />
            )}
            onPress={centerOnVehicle}
          />
          <IconButton
            label="Centrar en mi ubicación"
            renderIcon={(c) => <Navigation size={20} color={c} fill={c} />}
            onPress={() => void centerOnMe()}
          />
          {/* En el teléfono lo reemplaza la barra "¿A dónde vas?". */}
          {desktop && (
            <IconButton
              icon={Signpost}
              label="Ir a un lugar: ruta guiada paso a paso"
              onPress={() => router.push('/route')}
            />
          )}
          <IconButton
            icon={Layers}
            label="Capas del mapa y tráfico"
            active={layersOpen}
            onPress={() => setLayersOpen((o) => !o)}
          />
          {/* Escritorio: zoom con botones (los del mapa web quedan bajo el panel izquierdo). */}
          {desktop && (
            <>
              <IconButton
                icon={Plus}
                label="Acercar el mapa"
                onPress={() => {
                  map.current?.animateCamera({ zoom: Math.min(19, zoom + 1) }, { duration: 250 });
                  setTimeout(syncRegion, 370);
                }}
              />
              <IconButton
                icon={Minus}
                label="Alejar el mapa"
                onPress={() => {
                  map.current?.animateCamera({ zoom: Math.max(3, zoom - 1) }, { duration: 250 });
                  setTimeout(syncRegion, 370);
                }}
              />
            </>
          )}
        </View>

        {layersOpen && (
          <LayerPicker
            value={mapLayer}
            onChange={(l) => void layerSwitch.change(l)}
            onClose={() => setLayersOpen(false)}
            traffic={traffic}
            onToggleTraffic={toggleTraffic}
            focus={position}
            right={space.lg + 56}
            top={fabTop + 56}
          />
        )}
      </Animated.View>

      {/* Escritorio: el detalle va en una columna fija a la derecha, abierto completo. */}
      <Animated.View
        style={
          desktop
            ? [styles.desktopDetail, { width: DESKTOP_DETAIL_W }, rightSlide]
            : StyleSheet.absoluteFill
        }
        pointerEvents="box-none"
      >
        {desktop && (
          <PanelToggle
            edge="left"
            open={detailOpen}
            label="el detalle del vehículo"
            onPress={() => setDetailOpen((o) => !o)}
          />
        )}
        <VehicleSheet
          ref={sheet}
          vehicle={vehicle}
          position={position}
          state={state}
          loading={isLoading && !vehicle}
          refreshing={isRefetching}
          docked={desktop}
          onIndexChange={(i) => setSheetFull(!desktop && i === 2)}
          animatedIndex={sheetIndex}
          onRefresh={() => {
            void refetch();
            void refetchPos();
          }}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  desktopPanel: { position: 'absolute', left: DESKTOP_GAP, top: DESKTOP_GAP, bottom: DESKTOP_GAP },
  desktopDetail: { position: 'absolute', right: DESKTOP_GAP, top: DESKTOP_GAP, bottom: 0 },
  fabs: { position: 'absolute', right: space.lg, gap: space.sm },
  offline: {
    position: 'absolute',
    left: space.lg,
    right: space.lg + 56,
    borderRadius: radius.md,
    padding: space.md,
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
  },
});
