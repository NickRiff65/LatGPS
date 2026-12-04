import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import {
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  Car,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  History,
  Map as MapIcon,
  Navigation,
  RotateCw,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { createElement, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import MapView, { Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/feedback';
import { IconButton } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Toggle } from '@/components/Toggle';
import { MemberAvatar } from '@/features/family/MapFamily';
import { MemberShape } from '@/features/family/MemberShape';
import { useMyLocation } from '@/features/family/useMyLocation';
import { useInterpolatedPosition } from '@/features/map/useInterpolatedPosition';
import { VehicleShape } from '@/features/map/VehicleShape';
import { startBackgroundNav, stopBackgroundNav } from '@/features/route/backgroundNav';
import { OnTheWayNotifier } from '@/features/route/onTheWay';
import { speakGuide, stopGuide } from '@/features/route/voice';
import { useNavLocation } from '@/features/route/useNavLocation';
import { GEOFENCE_ICONS } from '@/features/geofences/icons';
import { PlaceSearch } from '@/features/geofences/PlaceSearch';
import { formatPlate, formatTime, vehicleState } from '@/lib/format';
import { distanceM, toCoord } from '@/lib/geo';
import { haptics } from '@/lib/haptics';
import { useNow } from '@/lib/hooks';
import { navApps, openDirections } from '@/lib/links';
import {
  formatRouteDistance,
  formatRouteDuration,
  OFF_ROUTE_M,
  pathAhead,
  pointAlong,
  routeProgress,
  shouldReroute,
  spokenInstruction,
} from '@/lib/route';
import {
  api,
  API_MODE,
  ApiError,
  type LatLng,
  type PlaceResult,
  type RouteStep,
} from '@/services/api';
import {
  useFamilyMembers,
  useFamilyPositions,
  useLivePositions,
  usePosition,
  useSafeZones,
  useVehicles,
} from '@/services/queries';
import { toast, useUiStore } from '@/store/ui';
import { palette, radius, shadow, space, touch, useTheme } from '@/theme';
import { APPLE_MAPS, MAP_PROVIDER } from '@/features/map/provider';
import { useNavActivity } from '@/widgets';

type Target = { kind: 'member' | 'vehicle'; id: string } | { kind: 'place'; point: LatLng };

/** "vehicle:<id>": la ruta sale de ese vehículo y sigue su GPS, no el del teléfono. */
function parseOriginVehicle(from?: string) {
  if (!from?.startsWith('vehicle:')) return undefined;
  const id = from.slice('vehicle:'.length);
  return id || undefined;
}

/** "member:<id>", "vehicle:<id>" o "place:<lat>,<lng>" (un lugar elegido en el buscador). */
function parseTarget(to?: string): Target | undefined {
  const [kind, rest = ''] = (to ?? '').split(':');
  if (kind === 'member' || kind === 'vehicle') return { kind, id: rest };
  if (kind === 'place') {
    const [lat, lng] = rest.split(',').map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { kind, point: [lat, lng] };
  }
  return undefined;
}

/** Ícono de la maniobra. */
function iconFor(step?: Pick<RouteStep, 'maneuver' | 'modifier'>): LucideIcon {
  if (!step) return Navigation;
  if (step.maneuver === 'arrive') return Flag;
  if (step.maneuver === 'depart') return Navigation;
  if (step.maneuver.includes('roundabout') || step.maneuver.includes('rotary')) return RotateCw;
  switch (step.modifier) {
    case 'uturn':
      return Undo2;
    case 'right':
    case 'sharp right':
      return CornerUpRight;
    case 'left':
    case 'sharp left':
      return CornerUpLeft;
    case 'slight right':
      return ArrowUpRight;
    case 'slight left':
      return ArrowUpLeft;
    default:
      return ArrowUp;
  }
}

function ManeuverIcon({
  step,
  arrived,
  size,
  color,
}: {
  step?: Pick<RouteStep, 'maneuver' | 'modifier'>;
  arrived?: boolean;
  size: number;
  color: string;
}) {
  return createElement(arrived ? Flag : iconFor(step), { size, color });
}

/** Una cifra de la barra de navegación (llegada, restante, distancia), grande y con su etiqueta. */
function NavFigure({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <AppText variant="title" tabular numberOfLines={1}>
        {value}
      </AppText>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </View>
  );
}

/**
 * Tu velocidad en un círculo y, al lado, la señal del límite de la vía (si se conoce). Sobre el límite,
 * el círculo se pone rojo, como en Waze.
 */
function SpeedBadge({ speedKmh, limitKmh }: { speedKmh?: number; limitKmh?: number }) {
  const { colors } = useTheme();
  if (speedKmh === undefined && limitKmh === undefined) return null;
  const v = speedKmh !== undefined ? Math.round(speedKmh) : undefined;
  const over = v !== undefined && limitKmh !== undefined && v > limitKmh + 3;
  return (
    <View
      style={styles.speedRow}
      accessible
      accessibilityLabel={`${v !== undefined ? `Vas a ${v} kilómetros por hora` : ''}${limitKmh ? `. Límite ${limitKmh}` : ''}${over ? '. Sobre el límite' : ''}`}
    >
      {v !== undefined && (
        <View
          style={[
            styles.speed,
            shadow.soft,
            { backgroundColor: over ? colors.danger : colors.surface, borderColor: colors.border },
          ]}
        >
          <AppText
            variant="title"
            tabular
            style={{ color: over ? colors.onPrimary : colors.text, lineHeight: 26 }}
          >
            {v}
          </AppText>
          <AppText
            variant="caption"
            style={{ color: over ? colors.onPrimary : colors.textMuted, marginTop: -2 }}
          >
            km/h
          </AppText>
        </View>
      )}
      {limitKmh !== undefined && (
        <View
          style={[
            styles.limit,
            shadow.soft,
            { borderColor: SIGN_RED, backgroundColor: palette.neutral[0] },
          ]}
        >
          <AppText variant="headline" tabular style={{ color: palette.neutral[900] }}>
            {limitKmh}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** Rojo de la señal de tránsito (no el de la marca: es un objeto real del camino). */
const SIGN_RED = '#D0021B';

const NAV_LABEL = { google: 'Google Maps', waze: 'Waze', apple: 'Apple Maps' } as const;

/** Avisa de nuevo por voz al acercarse a la maniobra. */
const SPEAK_AGAIN_M = 150;
/** Velocidad del recorrido de demostración (modo simulado): ~43 km/h. */
const DEMO_SPEED_MPS = 12;
/** Zoom de la cámara mientras sigue tu posición. */
const FOLLOW_ZOOM = 17.5;
/** Cada cuánto llega una lectura del GPS al navegar (useNavLocation): lo que dura el deslizamiento. */
const GPS_STEP_MS = 1000;
/** Inclinación del mapa al navegar en el teléfono (como Google Maps y Mapas de Apple). */
const NAV_PITCH = 50;
/** Tu flecha va más abajo del centro (esta fracción del alto): se ve más camino por delante. */
const ARROW_BELOW_CENTER = 0.22;
/** Tarjeta de la indicación: oscura en día y noche, como en Mapas de Apple. */
const NAV_BG = palette.neutral[900];
const NAV_BG_2 = palette.neutral[800];
const NAV_FG = palette.neutral[0];
const NAV_FG_MUTED = palette.neutral[300];
/** Si el GPS no responde en este tiempo, la cuenta de prueba usa la ubicación simulada. */
const GPS_WAIT_MS = 6000;
const KEEP_AWAKE_TAG = 'latgps-route';
/** Ancho máximo de las tarjetas (en escritorio no ocupan toda la pantalla). */
const MAX_W = 560;

/** Punto a `m` metros en la dirección `heading` (para dejar tu flecha en la parte baja de la pantalla). */
function ahead([lat, lng]: LatLng, heading: number, m: number): LatLng {
  const rad = (heading * Math.PI) / 180;
  return [
    lat + (m * Math.cos(rad)) / 111_320,
    lng + (m * Math.sin(rad)) / (111_320 * Math.cos((lat * Math.PI) / 180)),
  ];
}

/**
 * Modo simulado: como tu ubicación es fija, "manejamos" por la ruta para ver el seguimiento en vivo.
 * Cada ruta nueva (se recalcula desde donde vas) parte desde su inicio.
 */
function useDemoDrive(path: LatLng[] | undefined, active: boolean) {
  const [drive, setDrive] = useState({ path, m: 0 });
  if (drive.path !== path) setDrive({ path, m: 0 });
  useEffect(() => {
    if (!active || !path || path.length < 2) return;
    const id = setInterval(
      () => setDrive((d) => (d.path === path ? { path, m: d.m + DEMO_SPEED_MPS } : d)),
      1000,
    );
    return () => clearInterval(id);
  }, [active, path]);
  return active && path && path.length > 1 ? pointAlong(path, drive.m) : undefined;
}

/** Cada destino nuevo (p. ej. otro lugar elegido en el buscador) parte de cero. */
export default function RouteScreen() {
  const { to, from } = useLocalSearchParams<{ to?: string; from?: string }>();
  return <RouteView key={`${from ?? ''}|${to ?? 'buscar'}`} />;
}

/**
 * Cómo llegar, dentro de la app: a un integrante, a un vehículo o a un lugar que buscas. Primero la vista
 * previa (ruta completa, tiempo, distancia, hora de llegada y "Iniciar ruta"); al iniciar, el seguimiento
 * con el GPS del teléfono: la cámara te sigue a tu ritmo, la próxima indicación va arriba en grande y la
 * voz la lee. La ruta se recalcula si te sales de ella o si el destino se mueve más de 100 m.
 */
function RouteView() {
  const { to, name, from } = useLocalSearchParams<{ to?: string; name?: string; from?: string }>();
  const target = parseTarget(to);
  const originVehicleId = parseOriginVehicle(from);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, mapStyle, scheme } = useTheme();
  const map = useRef<MapView>(null);
  const now = useNow(30_000);
  const [navigating, setNavigating] = useState(false);
  // Mientras navegas, la pantalla no se apaga.
  useEffect(() => {
    if (!navigating) return;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
  }, [navigating]);

  /* Destino en vivo */
  const { data: members } = useFamilyMembers();
  const { data: positions } = useFamilyPositions();
  const { data: vehicles } = useVehicles();
  const { data: zones } = useSafeZones();
  const vehicleId = target?.kind === 'vehicle' ? target.id : undefined;
  useLivePositions([originVehicleId, vehicleId].filter((id): id is string => !!id));
  const { data: vehiclePos } = usePosition(vehicleId);
  const { data: originPos } = usePosition(originVehicleId);
  const originVehicle = originVehicleId
    ? vehicles?.find((item) => item.id === originVehicleId)
    : undefined;
  const originVehiclePoint: LatLng | undefined = originPos
    ? [originPos.lat, originPos.lng]
    : undefined;
  const member = target?.kind === 'member' ? members?.find((m) => m.id === target.id) : undefined;
  const memberPos = member ? positions?.find((p) => p.memberId === member.id) : undefined;
  const vehicle = vehicleId ? vehicles?.find((v) => v.id === vehicleId) : undefined;
  const destPoint = member ? memberPos : vehicle ? vehiclePos : undefined;
  const dest: LatLng | undefined =
    target?.kind === 'place' ? target.point : destPoint && [destPoint.lat, destPoint.lng];
  const destName =
    target?.kind === 'place'
      ? name || 'tu destino'
      : (member?.name ?? (vehicle ? (vehicle.alias ?? formatPlate(vehicle.plate)) : ''));

  /* Origen: el GPS del teléfono, en todos los modos (también con la cuenta de prueba). */
  const { fix, permission } = useNavLocation();
  // Sin GPS (permiso negado o sin señal en unos segundos), la cuenta de prueba usa la ubicación simulada.
  const [gpsLate, setGpsLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGpsLate(true), GPS_WAIT_MS);
    return () => clearTimeout(t);
  }, []);
  const mockMe = useMyLocation(API_MODE === 'mock');
  const simulated =
    !originVehicleId && !fix && API_MODE === 'mock' && (permission === 'denied' || gpsLate);
  // Con un vehículo elegido, la ruta sale de su GPS del portal y se mueve con él.
  const me: LatLng | undefined = originVehicleId
    ? originVehiclePoint
    : (fix?.point ?? (simulated && mockMe ? [mockMe.lat, mockMe.lng] : undefined));

  /* Ruta: se pide de nuevo solo si te sales de ella o si el destino se mueve más de 100 m. */
  const [anchor, setAnchor] = useState<{ from: LatLng; to: LatLng }>();
  const route = useQuery({
    queryKey: ['route', anchor?.from, anchor?.to],
    queryFn: () =>
      api.routes.directions(
        { lat: anchor!.from[0], lng: anchor!.from[1] },
        { lat: anchor!.to[0], lng: anchor!.to[1] },
        'driving',
      ),
    enabled: !!anchor,
    staleTime: Infinity,
    retry: 1,
    placeholderData: keepPreviousData,
  });
  // Rutas posibles: la más rápida y hasta 2 alternativas. Al recalcular, vuelve a la más rápida.
  const allRoutes = route.data ? [route.data, ...(route.data.alternatives ?? [])] : [];
  const [choice, setChoice] = useState({ data: route.data, idx: 0 });
  if (choice.data !== route.data) setChoice({ data: route.data, idx: 0 });
  const routeIdx = Math.min(choice.idx, Math.max(0, allRoutes.length - 1));
  const r = allRoutes[routeIdx];

  // Sin GPS en la cuenta de prueba, al iniciar "manejamos" solos por la ruta para ver el seguimiento.
  const demo = useDemoDrive(r?.path, navigating && simulated);
  const origin: LatLng | undefined = demo?.point ?? me;

  const progress = r && origin ? routeProgress(r, origin) : undefined;
  // Con poca precisión del GPS (p. ej. bajo techo) no lo damos por fuera de la ruta.
  const offRouteM =
    !originVehicleId && (fix?.accuracyM ?? 0) > OFF_ROUTE_M ? 0 : (progress?.offM ?? 0);
  if (origin && dest && !route.isFetching && shouldReroute(anchor, origin, dest, offRouteM))
    setAnchor({ from: origin, to: dest });
  // Tu flecha: el rumbo del GPS si vas en movimiento; si no, el de la ruta donde estás.
  const heading =
    demo?.heading ??
    (originVehicleId ? originPos?.heading : fix?.heading) ??
    (r && r.path.length > 1 ? pointAlong(r.path, progress?.along ?? 0).heading : 0);

  const stepIdx = progress?.stepIdx ?? 0;
  const next = r?.steps[stepIdx];
  const after = r?.steps[stepIdx + 1];
  const toNextM = progress?.toNextM ?? 0;
  // Lo que queda baja con el avance. Si la ruta sale de un vehículo, también en la vista previa.
  const liveLine = navigating || !!originVehicleId;
  const leftM = liveLine && progress ? progress.remainingM : r?.distanceM;
  const leftS = liveLine && progress ? progress.remainingS : r?.durationS;
  // Llegaste: a 30 m del destino, o al final de la ruta (el destino puede quedar lejos de la calle,
  // dentro de una casa o un edificio, y la ruta termina en el punto de la calle más cercano).
  const arrived =
    !!origin &&
    !!dest &&
    (distanceM(origin, dest) < 30 || (navigating && !!progress && progress.remainingM < 20));
  const speedKmh = demo
    ? DEMO_SPEED_MPS * 3.6
    : originVehicleId
      ? originPos?.speedKmh
      : fix?.speedKmh;
  const speedLimit = r?.steps[Math.max(0, stepIdx - 1)]?.speedLimitKmh;

  /* Voz (solo con la ruta iniciada): lee la próxima indicación cuando cambia, y otra vez al acercarse. */
  const [voice, setVoice] = useState(true);
  const guideVoiceLabel = useUiStore((s) => s.guideVoice?.label ?? 'Automática');
  const spoken = useRef<{ text?: string; near?: boolean }>({});
  const nextText = arrived ? `Llegaste donde ${destName}` : next?.instruction;

  // Live Activity (iPhone): próxima maniobra y llegada en la pantalla bloqueada y la Dynamic Island.
  useNavActivity(
    navigating && r && nextText && leftS !== undefined && leftM !== undefined
      ? {
          instruction: nextText,
          stepDistance: arrived ? 'Llegaste' : formatRouteDistance(toNextM),
          destination: destName,
          eta: formatTime(now + leftS * 1000),
          remaining: `${formatRouteDuration(leftS)} · ${formatRouteDistance(leftM)}`,
          progress: r.distanceM > 0 ? Math.min(1, 1 - leftM / r.distanceM) : 0,
        }
      : undefined,
    navigating,
  );
  useEffect(() => {
    if (!navigating || !voice || !nextText || !next) return;
    const near = toNextM < SPEAK_AGAIN_M;
    const prev = spoken.current;
    if (prev.text === nextText && (prev.near || !near)) return;
    // Si la primera vez ya estaba cerca, no se repite al acercarse (diría casi lo mismo dos veces).
    spoken.current = { text: nextText, near: near || toNextM < SPEAK_AGAIN_M * 2 };
    speakGuide(arrived ? nextText : spokenInstruction(next, toNextM));
  }, [navigating, voice, nextText, next, toNextM, arrived]);
  useEffect(() => () => stopGuide(), []);
  const toggleVoice = () => {
    haptics.tap();
    if (voice) stopGuide();
    else spoken.current = {};
    setVoice(!voice);
  };

  /* Mapa */
  // Alto medido del mapa (0 = aún sin medir: en web, mientras está la animación de inicio).
  const [measuredH, setMeasuredH] = useState(0);
  const mapH = measuredH || 700;
  const [latDelta, setLatDelta] = useState(0.05);
  const metersPerPx = (latDelta * 111_320) / mapH;
  /** Siguiendo tu posición (al iniciar) o viendo toda la ruta. */
  const [follow, setFollow] = useState(false);

  const fit = () => {
    const pts = r?.path ?? (origin && dest ? [origin, dest] : []);
    if (!pts.length) return;
    const step = Math.max(1, Math.floor(pts.length / 60));
    map.current?.fitToCoordinates(
      pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map(toCoord),
      { edgePadding: { top: 120, right: 48, bottom: 300, left: 48 }, animated: true },
    );
  };
  const fitted = useRef(false);
  useEffect(() => {
    // Vista previa: encuadra una vez, cuando ya hay ruta y el mapa tiene tamaño.
    if (!r || !measuredH || fitted.current) return;
    const t = setTimeout(() => {
      fitted.current = true;
      fit();
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, measuredH]);

  // Siguiendo: la cámara va contigo, con tu flecha en la parte baja (se ve más camino por delante).
  const oLat = origin?.[0];
  const oLng = origin?.[1];
  useEffect(() => {
    if (!follow || oLat === undefined || oLng === undefined) return;
    const mPerPx = (156_543 * Math.cos((oLat * Math.PI) / 180)) / 2 ** FOLLOW_ZOOM;
    // El centro va por delante de ti para dejar tu flecha abajo. "Por delante" es tu rumbo cuando el mapa
    // gira contigo (teléfono); en web el mapa no gira (norte arriba), así que es hacia el norte.
    const up = Platform.OS === 'web' ? 0 : heading;
    const [lat, lng] = ahead([oLat, oLng], up, mapH * ARROW_BELOW_CENTER * mPerPx);
    map.current?.animateCamera(
      {
        center: { latitude: lat, longitude: lng },
        zoom: FOLLOW_ZOOM,
        altitude: 400,
        // En el teléfono el mapa gira con tu rumbo y se inclina; en web queda con el norte arriba.
        ...(Platform.OS === 'web' ? {} : { heading, pitch: NAV_PITCH }),
      },
      { duration: 900 },
    );
  }, [follow, oLat, oLng, heading, mapH]);

  /* "Voy en camino": al ir a buscar a un integrante, su teléfono ve quién viene y a qué hora llega. */
  const [notify, setNotify] = useState(true);
  const [notifier] = useState(() => new OnTheWayNotifier());
  const notifying = navigating && !!member && notify;
  const etaMs = leftS !== undefined ? Math.round(leftS) * 1000 : undefined;
  useEffect(() => {
    if (notifying && etaMs !== undefined) notifier.update(Date.now() + etaMs);
  }, [notifying, etaMs, notifier]);
  useEffect(() => {
    if (notifying && arrived) notifier.end('arrived');
  }, [notifying, arrived, notifier]);
  useEffect(() => () => notifier.end('cancelled'), [notifier]);

  // Con la pantalla bloqueada o con otra app abierta la guía sigue (development build o tienda, con el
  // permiso de ubicación "Siempre"). Se apaga al llegar, al terminar o al salir de esta pantalla.
  useEffect(() => {
    if (!navigating || arrived) return;
    let alive = true;
    void startBackgroundNav(destName).then((res) => {
      if (alive && res === 'denied')
        toast(
          'Sin el permiso de ubicación "Siempre", la guía sigue solo con LATGPS abierta.',
          'info',
        );
    });
    return () => {
      alive = false;
      void stopBackgroundNav();
    };
  }, [navigating, arrived, destName]);

  /** Inicio del viaje (para la tarjeta de llegada). */
  const [trip, setTrip] = useState<{ at: number; m: number }>();
  const start = () => {
    const etaS =
      r?.durationS ??
      (origin && dest ? Math.max(30, Math.round(distanceM(origin, dest) / 8)) : undefined);
    setTrip({ at: Date.now(), m: r?.distanceM ?? (origin && dest ? distanceM(origin, dest) : 0) });
    haptics.medium();
    spoken.current = {};
    setNavigating(true);
    setFollow(true);
    if (member && notify && etaS) notifier.start(member.id, Date.now() + etaS * 1000);
  };
  const stop = () => {
    haptics.tap();
    stopGuide();
    setTrip(undefined);
    notifier.end('cancelled');
    setNavigating(false);
    setFollow(false);
    setShowSteps(false);
    fit();
  };
  const overview = () => {
    haptics.tap();
    setFollow(false);
    fit();
  };

  const [showSteps, setShowSteps] = useState(false);
  // Al navegar solo se dibuja lo que falta (el tramo recorrido desaparece).
  const alongM = liveLine ? Math.round(progress?.along ?? 0) : 0;
  const coords = r
    ? pathAhead(r.path, alongM).map(toCoord)
    : origin && dest
      ? [toCoord(origin), toCoord(dest)]
      : [];
  /** Alto de la barra de abajo al navegar, para poner los botones del mapa justo encima. */
  const [sheetH, setSheetH] = useState(120);
  // Tu flecha se desliza entre una lectura del GPS y la siguiente (llegan cada ~1 s), como en Google
  // Maps; a 20 cuadros por segundo para no recalcular las figuras del mapa de más. En iPhone (Apple Maps)
  // sin cuadros intermedios: recrea cada polígono en cada cambio y a ese ritmo los dibujaba negros.
  const smooth = useInterpolatedPosition(
    (navigating || originVehicleId) && origin
      ? { latitude: origin[0], longitude: origin[1], heading }
      : undefined,
    originVehicleId ? 5_000 : GPS_STEP_MS,
    APPLE_MAPS ? Number.POSITIVE_INFINITY : 50,
  );
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  /** Elegir (o cambiar) el destino: un lugar del buscador. */
  const recentPlaces = useUiStore((s) => s.recentPlaces);
  const addRecentPlace = useUiStore((s) => s.addRecentPlace);
  const pickPlace = (p: PlaceResult) => {
    haptics.tap();
    addRecentPlace({ name: p.name, address: p.address, lat: p.lat, lng: p.lng });
    router.setParams({ to: `place:${p.lat},${p.lng}`, name: p.name, from: '' });
  };
  const picking = !to;
  /** Destinos rápidos: tus zonas seguras (Casa, Colegio…). La familia y los vehículos van aparte. */
  const quickPlaces: {
    key: string;
    to: string;
    name: string;
    icon: LucideIcon;
    color?: string;
  }[] = (zones ?? []).map((z) => ({
    key: `z${z.id}`,
    to: `place:${z.center[0]},${z.center[1]}`,
    name: z.name,
    icon: GEOFENCE_ICONS[z.icon].icon,
  }));
  const familyTargets = (members ?? []).filter((m) => positions?.some((p) => p.memberId === m.id));
  const goTo = (nextTo: string, nextName: string) => {
    haptics.tap();
    router.setParams({ to: nextTo, name: nextName, from: '' });
  };

  if (
    !picking &&
    (!target || (target.kind !== 'place' && members && vehicles && !member && !vehicle))
  ) {
    return (
      <View
        style={[styles.fill, { backgroundColor: colors.bg, paddingTop: insets.top + space.xl }]}
      >
        <EmptyState
          kind="search"
          title="No encontramos el destino"
          body="Vuelve al mapa y elige a quién quieres llegar."
          actionLabel="Volver"
          onAction={back}
        />
      </View>
    );
  }

  const eta = leftS !== undefined ? formatTime(now + leftS * 1000) : undefined;
  const summary =
    leftS !== undefined && leftM !== undefined
      ? `${formatRouteDuration(leftS)}, ${formatRouteDistance(leftM)}, llegas a las ${eta}`
      : undefined;
  const error =
    !originVehicleId && permission === 'denied' && API_MODE !== 'mock'
      ? 'Activa la ubicación del teléfono para calcular la ruta desde donde estás.'
      : route.error
        ? route.error instanceof ApiError
          ? route.error.message
          : 'No pudimos calcular la ruta. Inténtalo de nuevo.'
        : !dest && (members || vehicles)
          ? `Todavía no tenemos la ubicación de ${destName}.`
          : undefined;

  /** Tiempo · distancia · hora de llegada (vista previa y barra de abajo al navegar). */
  const stats = leftS !== undefined && leftM !== undefined && (
    <View style={styles.statsRow}>
      <AppText variant="title" tabular color="successText">
        {formatRouteDuration(leftS)}
      </AppText>
      <AppText variant="body" color="textMuted" tabular>
        {formatRouteDistance(leftM)} · llegas {eta}
      </AppText>
    </View>
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        onLayout={(e) => setMeasuredH(e.nativeEvent.layout.height)}
        provider={MAP_PROVIDER}
        customMapStyle={mapStyle}
        userInterfaceStyle={scheme}
        initialRegion={{
          latitude: dest?.[0] ?? origin?.[0] ?? -36.8268,
          longitude: dest?.[1] ?? origin?.[1] ?? -73.05,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
        toolbarEnabled={false}
        showsCompass={false}
        onRegionChangeComplete={(reg) => setLatDelta(reg.latitudeDelta)}
        // Si mueves el mapa con el dedo, deja de seguirte hasta que toques "Recentrar".
        onPanDrag={() => {
          if (navigating && follow) setFollow(false);
        }}
        zoomControlEnabled={!navigating}
        showsBuildings
        showsPointsOfInterests={!navigating}
        accessibilityLabel={`Mapa con la ruta hacia ${destName}`}
      >
        {!navigating &&
          allRoutes.map((alt, i) =>
            i === routeIdx ? null : (
              <Polyline
                key={`alt${i}`}
                coordinates={alt.path.map(toCoord)}
                strokeColor={colors.textMuted}
                strokeWidth={6}
                lineCap="round"
                lineJoin="round"
                zIndex={5}
                tappable
                onPress={() => {
                  haptics.tap();
                  setChoice({ data: route.data, idx: i });
                }}
              />
            ),
          )}
        {coords.length > 1 && (
          <>
            {/* Borde y línea: dos líneas opacas (nada transparente en las figuras del mapa). */}
            <Polyline
              coordinates={coords}
              strokeColor={colors.surface}
              strokeWidth={11}
              lineCap="round"
              lineJoin="round"
              zIndex={10}
            />
            <Polyline
              coordinates={coords}
              strokeColor={colors.route}
              strokeWidth={7}
              lineCap="round"
              lineJoin="round"
              zIndex={11}
            />
          </>
        )}
        {target?.kind === 'place' && (
          <MemberShape
            coordinate={toCoord(target.point)}
            color={colors.text}
            selected
            metersPerPx={metersPerPx}
          />
        )}
        {destPoint && member && (
          <MemberShape
            coordinate={toCoord([destPoint.lat, destPoint.lng])}
            color={member.color}
            selected
            metersPerPx={metersPerPx}
          />
        )}
        {vehiclePos && vehicle && (
          <VehicleShape
            coordinate={toCoord([vehiclePos.lat, vehiclePos.lng])}
            heading={vehiclePos.heading}
            state={vehicleState(vehiclePos)}
            selected
            metersPerPx={metersPerPx}
            color={vehicle.color}
            marker="minimal"
          />
        )}
        {/* El vehículo elegido se desliza con su GPS. Tú: flecha al navegar, punto en la vista previa. */}
        {originVehicleId && originPos && origin ? (
          <VehicleShape
            coordinate={smooth ?? toCoord(origin)}
            heading={smooth?.heading ?? heading}
            state={vehicleState(originPos)}
            selected
            metersPerPx={metersPerPx}
            color={originVehicle?.color ?? colors.primary}
            marker="minimal"
          />
        ) : (
          origin &&
          (navigating ? (
            <VehicleShape
              coordinate={smooth ?? toCoord(origin)}
              heading={smooth?.heading ?? heading}
              state="moving"
              selected
              metersPerPx={metersPerPx}
              color={colors.primary}
              marker="minimal"
            />
          ) : (
            <MemberShape
              coordinate={toCoord(origin)}
              color={colors.primary}
              metersPerPx={metersPerPx}
            />
          ))
        )}
      </MapView>

      {navigating ? (
        /* ---------- Seguimiento: manda el mapa (como Google Maps y Mapas de Apple) ---------- */
        <>
          {/* Arriba: la próxima indicación, compacta, y "Luego" pegado debajo. */}
          <View style={[styles.topWrap, { top: insets.top + space.sm }]}>
            <View style={styles.navTop}>
              <View
                style={[styles.navCard, shadow.soft, { backgroundColor: NAV_BG }]}
                accessible
                accessibilityLiveRegion="polite"
                accessibilityLabel={
                  error ??
                  (nextText
                    ? arrived
                      ? nextText
                      : spokenInstruction(next!, toNextM)
                    : 'Calculando la ruta')
                }
              >
                <ManeuverIcon step={next} arrived={arrived} size={44} color={NAV_FG} />
                <View style={{ flex: 1 }}>
                  {!arrived && !error && next && stepIdx > 0 && (
                    <AppText variant="display" tabular style={{ color: NAV_FG }}>
                      {formatRouteDistance(toNextM)}
                    </AppText>
                  )}
                  <AppText variant="headline" numberOfLines={2} style={{ color: NAV_FG }}>
                    {error ?? nextText ?? 'Calculando la ruta…'}
                  </AppText>
                </View>
              </View>
              {!arrived && !error && after && stepIdx > 0 && (
                <View
                  style={[styles.navChip, { backgroundColor: NAV_BG_2 }]}
                  accessible
                  accessibilityLabel={`Luego: ${after.instruction}`}
                >
                  <AppText variant="label" style={{ color: NAV_FG_MUTED }}>
                    Luego
                  </AppText>
                  <ManeuverIcon step={after} size={20} color={NAV_FG} />
                </View>
              )}
            </View>
          </View>

          {/* A la derecha, sobre la barra (como Mapas de Apple): ver toda la ruta y silenciar la voz.
              "Recentrar" aparece a la izquierda si moviste el mapa. */}
          <View pointerEvents="box-none" style={[styles.mapButtons, { bottom: sheetH + space.md }]}>
            <View style={styles.leftCol} pointerEvents="box-none">
              {!arrived && <SpeedBadge speedKmh={speedKmh} limitKmh={speedLimit} />}
              {!follow && (
                <PressableScale
                  onPress={() => {
                    haptics.tap();
                    setFollow(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Recentrar: volver a seguir mi posición"
                  style={[styles.recenter, shadow.soft, { backgroundColor: colors.surface }]}
                >
                  <Navigation size={18} color={colors.primary} fill={colors.primary} />
                  <AppText variant="label">Recentrar</AppText>
                </PressableScale>
              )}
            </View>
            <View style={styles.sideButtons}>
              {follow && <IconButton icon={MapIcon} label="Ver toda la ruta" onPress={overview} />}
              <IconButton
                icon={voice ? Volume2 : VolumeX}
                label={voice ? 'Silenciar la voz' : 'Activar la voz'}
                active={!voice}
                onPress={toggleVoice}
              />
            </View>
          </View>

          {arrived && (
            <View
              onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}
              style={[
                styles.sheet,
                shadow.soft,
                {
                  backgroundColor: colors.surface,
                  paddingBottom: insets.bottom + space.md,
                  zIndex: 5,
                },
              ]}
              accessibilityViewIsModal
            >
              <View style={[styles.sheetInner, { gap: space.md }]}>
                <View style={styles.arrivedHead} accessible accessibilityRole="header">
                  <View style={[styles.arrivedIcon, { backgroundColor: colors.successSoft }]}>
                    <Flag size={24} color={colors.successText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="title" numberOfLines={2}>
                      Llegaste a {destName}
                    </AppText>
                    {trip && (
                      <AppText color="textMuted" tabular>
                        {`Viaje de ${formatRouteDuration(Math.max(60, (now - trip.at) / 1000))} · ${formatRouteDistance(trip.m)}`}
                      </AppText>
                    )}
                  </View>
                </View>
                {notifying && (
                  <AppText variant="caption" color="textMuted">
                    Le avisamos a {member!.name} que llegaste.
                  </AppText>
                )}
                <Button label="Terminar" onPress={stop} />
              </View>
            </View>
          )}

          {/* Abajo: llegada · restante · distancia. Al tocar o arrastrar la manilla se despliegan los
              pasos, la voz y "Finalizar". */}
          <View
            onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}
            style={[
              styles.sheet,
              shadow.soft,
              { backgroundColor: colors.surface, paddingBottom: insets.bottom + space.sm },
              // Al llegar, la reemplaza la tarjeta "Llegaste".
              arrived && { display: 'none' },
            ]}
          >
            <View style={styles.sheetInner}>
              <PressableScale
                onPress={() => {
                  haptics.tap();
                  setShowSteps(!showSteps);
                }}
                scaleTo={0.99}
                accessibilityRole="button"
                accessibilityState={{ expanded: showSteps }}
                accessibilityLabel={
                  (summary ?? 'Calculando la ruta') +
                  (notifying && !arrived ? `. ${member!.name} ve tu hora de llegada` : '') +
                  (showSteps ? '. Ocultar opciones' : '. Ver pasos y opciones')
                }
                style={styles.sheetHead}
              >
                <View style={[styles.grabber, { backgroundColor: colors.border }]} />
                <View style={styles.trio}>
                  <NavFigure value={eta ?? '–'} label="llegada" />
                  <NavFigure
                    value={
                      leftS === undefined
                        ? '–'
                        : leftS < 60
                          ? '< 1 min'
                          : formatRouteDuration(leftS)
                    }
                    label="restante"
                  />
                  <NavFigure
                    value={leftM !== undefined ? formatRouteDistance(leftM) : '–'}
                    label="distancia"
                  />
                </View>
                {notifying && !arrived && (
                  <View style={styles.notifyRow}>
                    <Users size={12} color={colors.primaryText} />
                    <AppText variant="caption" color="primaryText" numberOfLines={1}>
                      {member!.name} ve tu llegada
                    </AppText>
                  </View>
                )}
              </PressableScale>

              {showSteps && (
                <View style={{ gap: space.sm }}>
                  <View style={[styles.destRow, { backgroundColor: colors.surfaceAlt }]}>
                    <Flag size={18} color={colors.primary} />
                    <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                      {destName}
                    </AppText>
                  </View>
                  {r && (
                    <ScrollView style={styles.steps} accessibilityLabel="Pasos de la ruta">
                      {r.steps.map((st, i) => (
                        <View
                          key={i}
                          style={[styles.stepRow, { borderBottomColor: colors.border }]}
                          accessible
                          accessibilityLabel={`${st.instruction}${st.distanceM ? `, luego ${formatRouteDistance(st.distanceM)}` : ''}`}
                        >
                          <ManeuverIcon
                            step={st}
                            size={20}
                            color={i === stepIdx ? colors.primary : colors.textMuted}
                          />
                          <View style={{ flex: 1 }}>
                            <AppText variant="body" color={i < stepIdx ? 'textMuted' : 'text'}>
                              {st.instruction}
                            </AppText>
                            {st.distanceM > 0 && (
                              <AppText variant="caption" color="textMuted" tabular>
                                {formatRouteDistance(st.distanceM)}
                              </AppText>
                            )}
                          </View>
                        </View>
                      ))}
                    </ScrollView>
                  )}
                  <PressableScale
                    onPress={() => router.push('/nav-voice')}
                    scaleTo={0.985}
                    accessibilityRole="button"
                    accessibilityLabel={`Opciones de la voz: ${guideVoiceLabel}`}
                    style={styles.voiceRow}
                  >
                    {voice ? (
                      <Volume2 size={18} color={colors.textMuted} />
                    ) : (
                      <VolumeX size={18} color={colors.textMuted} />
                    )}
                    <AppText variant="label" style={{ flex: 1 }} numberOfLines={1}>
                      Opciones de la voz
                    </AppText>
                    <AppText
                      variant="caption"
                      color="textMuted"
                      numberOfLines={1}
                      style={styles.voiceValue}
                    >
                      {guideVoiceLabel}
                    </AppText>
                    <ChevronRight size={18} color={colors.textMuted} />
                  </PressableScale>
                  <Button
                    label="Finalizar"
                    icon={<X size={20} color={colors.onPrimary} />}
                    onPress={stop}
                  />
                </View>
              )}
            </View>
          </View>
        </>
      ) : (
        /* ---------- Vista previa ---------- */
        <>
          <View style={[styles.topWrap, { top: insets.top + space.sm }]}>
            <View style={styles.searchRow}>
              <PressableScale
                onPress={back}
                accessibilityRole="button"
                accessibilityLabel="Volver"
                style={[styles.round, shadow.soft, { backgroundColor: colors.surface }]}
              >
                <ChevronLeft size={24} color={colors.text} />
              </PressableScale>
              <View style={{ flex: 1 }}>
                <PlaceSearch
                  onSelect={pickPlace}
                  placeholder={picking ? '¿A dónde vas?' : 'Ir a otro lugar'}
                  hint="Traza la ruta hasta ese lugar"
                  autoFocus={picking}
                />
              </View>
            </View>
          </View>

          <View style={[styles.bottomWrap, { paddingBottom: insets.bottom + space.md }]}>
            <View style={[styles.card, shadow.soft, { backgroundColor: colors.surface }]}>
              {picking ? (
                <ScrollView
                  style={{ maxHeight: 320 }}
                  contentContainerStyle={{ gap: space.md }}
                  keyboardShouldPersistTaps="handled"
                >
                  <View>
                    <AppText variant="headline">¿A dónde vas?</AppText>
                    <AppText variant="body" color="textMuted">
                      La ruta sale desde donde estás ahora. Busca una dirección arriba.
                    </AppText>
                  </View>
                  {familyTargets.length > 0 && (
                    <View style={{ gap: space.xs }} accessibilityRole="list">
                      <AppText variant="caption" color="textMuted">
                        IR DONDE UN FAMILIAR
                      </AppText>
                      {familyTargets.map((m) => (
                        <PressableScale
                          key={m.id}
                          onPress={() => goTo(`member:${m.id}`, m.name)}
                          scaleTo={0.985}
                          accessibilityRole="button"
                          accessibilityLabel={`Ir donde ${m.name} desde tu ubicación`}
                          style={styles.recentRow}
                        >
                          <MemberAvatar member={m} size={28} />
                          <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                            {m.name}
                          </AppText>
                        </PressableScale>
                      ))}
                    </View>
                  )}
                  {(vehicles?.length ?? 0) > 0 && (
                    <View style={{ gap: space.xs }} accessibilityRole="list">
                      <AppText variant="caption" color="textMuted">
                        IR A UN VEHÍCULO
                      </AppText>
                      {vehicles?.map((v) => {
                        const label = v.alias ?? formatPlate(v.plate);
                        return (
                          <PressableScale
                            key={v.id}
                            onPress={() => goTo(`vehicle:${v.id}`, label)}
                            scaleTo={0.985}
                            accessibilityRole="button"
                            accessibilityLabel={`Ir a ${label} desde tu ubicación`}
                            style={styles.recentRow}
                          >
                            <Car size={18} color={colors.textMuted} />
                            <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                              {label}
                            </AppText>
                          </PressableScale>
                        );
                      })}
                    </View>
                  )}
                  {recentPlaces.length > 0 && (
                    <View style={{ gap: space.xs }} accessibilityRole="list">
                      <AppText variant="caption" color="textMuted">
                        RECIENTES
                      </AppText>
                      {recentPlaces.map((p) => (
                        <PressableScale
                          key={`${p.lat},${p.lng},${p.name}`}
                          onPress={() => pickPlace({ id: p.name, address: p.address ?? '', ...p })}
                          scaleTo={0.985}
                          accessibilityRole="button"
                          accessibilityLabel={`Ir a ${p.name}${p.address ? `, ${p.address}` : ''}`}
                          style={styles.recentRow}
                        >
                          <History size={18} color={colors.textMuted} />
                          <View style={{ flex: 1 }}>
                            <AppText variant="label" numberOfLines={1}>
                              {p.name}
                            </AppText>
                            {!!p.address && (
                              <AppText variant="caption" color="textMuted" numberOfLines={1}>
                                {p.address}
                              </AppText>
                            )}
                          </View>
                        </PressableScale>
                      ))}
                    </View>
                  )}
                  {quickPlaces.length > 0 && (
                    <View style={styles.quickRow} accessibilityRole="list">
                      {quickPlaces.map((q) => (
                        <PressableScale
                          key={q.key}
                          onPress={() => goTo(q.to, q.name)}
                          accessibilityRole="button"
                          accessibilityLabel={`Ir a ${q.name}`}
                          style={[styles.quick, { backgroundColor: colors.surfaceAlt }]}
                        >
                          {createElement(q.icon, { size: 16, color: q.color ?? colors.text })}
                          <AppText variant="label" numberOfLines={1}>
                            {q.name}
                          </AppText>
                        </PressableScale>
                      ))}
                    </View>
                  )}
                </ScrollView>
              ) : (
                <View
                  accessible
                  accessibilityLabel={
                    summary
                      ? `Hacia ${destName}: ${summary}`
                      : `Calculando la ruta hacia ${destName}`
                  }
                >
                  <AppText variant="caption" color="textMuted" numberOfLines={1}>
                    Hacia {destName}
                  </AppText>
                  {error ? (
                    <AppText variant="body" accessibilityLiveRegion="polite">
                      {error}
                    </AppText>
                  ) : (
                      (stats ?? (
                      <AppText variant="title">
                        {origin
                          ? 'Calculando…'
                          : originVehicleId
                            ? 'Buscando el vehículo…'
                            : 'Buscando tu ubicación…'}
                      </AppText>
                    ))
                  )}
                  {origin && !originVehicle && (
                    <AppText variant="caption" color="textMuted">
                      Desde tu ubicación.
                    </AppText>
                  )}
                  {originVehicle && (
                    <AppText variant="caption" color="textMuted">
                      Desde {originVehicle.alias ?? formatPlate(originVehicle.plate)}. La línea sigue
                      su GPS.
                    </AppText>
                  )}
                  {simulated && (
                    <AppText variant="caption" color="textMuted">
                      Ubicación simulada: activa la ubicación del teléfono para que la ruta te siga.
                    </AppText>
                  )}
                </View>
              )}
              {!picking && !error && allRoutes.length > 1 && (
                <View style={{ gap: space.xs }} accessibilityRole="radiogroup">
                  {allRoutes.map((alt, i) => {
                    const on = i === routeIdx;
                    return (
                      <PressableScale
                        key={i}
                        onPress={() => {
                          haptics.tap();
                          setChoice({ data: route.data, idx: i });
                        }}
                        scaleTo={0.985}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={`${formatRouteDuration(alt.durationS)}, ${formatRouteDistance(alt.distanceM)}${alt.via ? `, por ${alt.via}` : ''}${i === 0 ? ', la más rápida' : ''}`}
                        style={[
                          styles.routeOpt,
                          {
                            borderColor: on ? colors.primary : colors.border,
                            backgroundColor: on ? colors.primarySoft : colors.surface,
                          },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <AppText variant="label" tabular>
                            {formatRouteDuration(alt.durationS)} ·{' '}
                            {formatRouteDistance(alt.distanceM)}
                          </AppText>
                          {!!alt.via && (
                            <AppText variant="caption" color="textMuted" numberOfLines={1}>
                              por {alt.via}
                            </AppText>
                          )}
                        </View>
                        {i === 0 ? (
                          <AppText variant="caption" color="successText">
                            Más rápida
                          </AppText>
                        ) : (
                          Math.round((alt.durationS - allRoutes[0].durationS) / 60) > 0 && (
                            <AppText variant="caption" color="textMuted" tabular>
                              {`+${Math.round((alt.durationS - allRoutes[0].durationS) / 60)} min`}
                            </AppText>
                          )
                        )}
                      </PressableScale>
                    );
                  })}
                </View>
              )}
              {member && !error && (
                <View style={styles.notifyToggle}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="label">Avisarle a {member.name} que voy en camino</AppText>
                    <AppText variant="caption" color="textMuted">
                      Verá tu hora de llegada en su teléfono.
                    </AppText>
                  </View>
                  <Toggle
                    value={notify}
                    onChange={setNotify}
                    label={`Avisarle a ${member.name} que voy en camino`}
                  />
                </View>
              )}
              {!picking && (
                <PressableScale
                  onPress={() => router.push('/nav-voice')}
                  scaleTo={0.985}
                  accessibilityRole="button"
                  accessibilityLabel={`Voz de la guía: ${guideVoiceLabel}. Cambiar`}
                  style={styles.voiceRow}
                >
                  <Volume2 size={18} color={colors.textMuted} />
                  <AppText variant="label" style={{ flex: 1 }} numberOfLines={1}>
                    Voz de la guía
                  </AppText>
                  <AppText
                    variant="caption"
                    color="textMuted"
                    numberOfLines={1}
                    style={styles.voiceValue}
                  >
                    {guideVoiceLabel}
                  </AppText>
                  <ChevronRight size={18} color={colors.textMuted} />
                </PressableScale>
              )}
              {!picking && (
                <Button
                  label="Ir"
                  icon={<Navigation size={20} color={colors.onPrimary} />}
                  onPress={start}
                  disabled={!origin || !dest || !!error}
                  accessibilityHint="Te guía paso a paso con voz, siguiendo tu posición, y avisa a quien vas a buscar"
                />
              )}
              {/* En el auto: Waze, Google Maps y Apple Maps ya se ven en CarPlay y Android Auto. */}
              {!picking && dest && (
                <View style={styles.carRow}>
                  <Car size={16} color={colors.textMuted} />
                  <AppText variant="caption" color="textMuted">
                    En el auto, abre en
                  </AppText>
                  {navApps().map((app) => (
                    <PressableScale
                      key={app}
                      onPress={() => {
                        haptics.tap();
                        void openDirections(app, dest[0], dest[1]);
                      }}
                      accessibilityRole="link"
                      accessibilityLabel={`Abrir la ruta en ${NAV_LABEL[app]}`}
                      accessibilityHint="Sale de LATGPS; se ve en la pantalla del auto con CarPlay o Android Auto"
                      style={styles.carLink}
                    >
                      <AppText variant="label" color="primaryText">
                        {NAV_LABEL[app]}
                      </AppText>
                    </PressableScale>
                  ))}
                </View>
              )}
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  searchRow: {
    flexDirection: 'row',
    gap: space.sm,
    width: '100%',
    maxWidth: MAX_W,
    alignItems: 'flex-start',
  },
  topWrap: {
    position: 'absolute',
    left: space.md,
    right: space.md,
    alignItems: 'center',
    zIndex: 6,
  },
  bottomWrap: {
    position: 'absolute',
    left: space.md,
    right: space.md,
    bottom: 0,
    alignItems: 'center',
    zIndex: 6,
  },
  card: {
    width: '100%',
    maxWidth: MAX_W,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
  },
  statsRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
  navBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  round: {
    width: touch.min + 4,
    height: touch.min + 4,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touch.min },
  voiceValue: { maxWidth: '50%' },
  notifyRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  notifyToggle: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  quick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: touch.min,
    maxWidth: '100%',
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
  },
  carRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.sm },
  carLink: {
    minHeight: touch.min,
    minWidth: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xs,
  },
  navTop: { width: '100%', maxWidth: MAX_W, alignItems: 'flex-start' },
  navCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
  },
  navChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginLeft: space.lg,
    paddingVertical: space.xs,
    paddingHorizontal: space.md,
    borderBottomLeftRadius: radius.md,
    borderBottomRightRadius: radius.md,
  },
  mapButtons: {
    position: 'absolute',
    left: space.md,
    right: space.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  recenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: touch.min + 4,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: space.md,
    paddingHorizontal: space.lg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  sheetInner: { width: '100%', maxWidth: MAX_W, alignSelf: 'center', gap: space.sm },
  sheetHead: { alignItems: 'center', gap: space.sm, paddingBottom: space.xs },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch.min },
  grabber: { width: 40, height: 5, borderRadius: 3 },
  trio: { flexDirection: 'row', alignSelf: 'stretch' },
  sideButtons: { gap: space.sm, alignItems: 'flex-end' },
  leftCol: { gap: space.sm, alignItems: 'flex-start' },
  speedRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  speed: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  limit: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrivedHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  arrivedIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  destRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
  },
  navStats: { flex: 1, alignItems: 'center' },
  navRound: { alignSelf: 'center' },
  steps: { maxHeight: 260 },
  stepRow: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'flex-start',
  },
});
