import type {
  AutoManeuver,
  Distance,
  MapTemplate,
  RoutingManeuver,
  TravelEstimates,
  TripPoint,
} from '@iternio/react-native-auto-play';
import * as Location from 'expo-location';

import { carManeuverKind } from '@/lib/carManeuver';
import { distanceM } from '@/lib/geo';
import { pointAlong, routeProgress, shouldReroute, spokenInstruction } from '@/lib/route';
import { api, type LatLng, type RouteResult, type RouteStep } from '@/services/api';
import { palette } from '@/theme';
import { OnTheWayNotifier } from '@/features/route/onTheWay';
import { speakGuide, stopGuide } from '@/features/route/voice';
import { useCarNav } from './carNavStore';

/** A dónde vas: un punto fijo, o un integrante / vehículo que se mueve (se vuelve a consultar). */
export type CarTarget = {
  name: string;
  point: LatLng;
  /** Posición actual del destino, para los que se mueven. */
  refresh?: () => Promise<LatLng | undefined>;
  /** Integrante al que vas a buscar: se le avisa "Voy en camino" con la hora de llegada. */
  memberId?: string;
};

const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'America/Santiago';
/** Cada cuánto se consulta dónde está el destino (integrante o vehículo). */
const DEST_REFRESH_MS = 10_000;
/** Avisa de nuevo por voz al acercarse a la maniobra. */
const SPEAK_AGAIN_M = 150;
const ARRIVED_M = 30;
/** Simulación (pedida por Android Auto en pruebas, "auto drive"): ~43 km/h. */
const SIM_SPEED_MPS = 12;

/** Colores de la tarjeta de la maniobra: blanco sobre el rojo de la marca, de día y de noche. */
const CARD = { lightColor: palette.red[500], darkColor: palette.red[700] };
const SYMBOL = { lightColor: '#FFFFFF', darkColor: '#FFFFFF' };

const distance = (m: number): Distance =>
  m >= 1000
    ? { value: Math.round(m / 100) / 10, unit: 'kilometers' }
    : { value: Math.max(10, Math.round(m / 10) * 10), unit: 'meters' };

const estimates = (m: number, s: number): TravelEstimates => ({
  distanceRemaining: distance(m),
  timeRemaining: { timezone: TIMEZONE, seconds: Math.max(0, Math.round(s)) },
});

/**
 * Navegación en la pantalla del auto: la misma lógica que la ruta del teléfono (`src/app/route.tsx`),
 * sin React: GPS del teléfono → avance por la ruta → maniobras y tiempo de llegada para el auto, y la
 * voz. Solo una navegación a la vez.
 */
class CarNavigation {
  private template?: MapTemplate;
  private target?: CarTarget;
  private route?: RouteResult;
  private routeVersion = 0;
  private anchor?: { from: LatLng; to: LatLng };
  private fetching = false;
  private me?: LatLng;
  private gpsHeading?: number;
  private watch?: Location.LocationSubscription;
  private destTimer?: ReturnType<typeof setInterval>;
  private simTimer?: ReturnType<typeof setInterval>;
  private spoken: { text?: string; near?: boolean } = {};
  voice = true;

  get active() {
    return !!this.target;
  }

  /** Mapa raíz del auto (cambia en cada conexión). */
  attach(template: MapTemplate) {
    this.template = template;
  }

  /** Muestra tu posición en el mapa del auto aunque no haya ruta. */
  async showMyLocation() {
    if (!(await this.ensureGps())) return;
    const p = await Location.getLastKnownPositionAsync().catch(() => null);
    if (p && !this.me) this.setMe([p.coords.latitude, p.coords.longitude]);
  }

  async start(target: CarTarget) {
    this.stop();
    if (!(await this.ensureGps())) {
      this.alert('Activa la ubicación', 'Abre LATGPS en tu teléfono y permite la ubicación.');
      return;
    }
    this.target = target;
    this.spoken = {};
    useCarNav.setState({ dest: target.point, destName: target.name, navigating: true });
    this.template?.updateManeuvers({ type: 'loading', cardBackgroundColor: CARD });

    if (target.refresh) {
      this.destTimer = setInterval(() => {
        void target.refresh?.().then((p) => {
          if (!p || this.target !== target) return;
          target.point = p;
          useCarNav.setState({ dest: p });
          this.update();
        });
      }, DEST_REFRESH_MS);
    }
    if (!this.me) {
      const p = await Location.getLastKnownPositionAsync().catch(() => null);
      if (p) this.me = [p.coords.latitude, p.coords.longitude];
    }
    this.update();
  }

  private onTheWay = new OnTheWayNotifier();

  stop(arrived = false) {
    this.onTheWay.end(arrived ? 'arrived' : 'cancelled');
    if (this.destTimer) clearInterval(this.destTimer);
    if (this.simTimer) clearInterval(this.simTimer);
    this.destTimer = this.simTimer = undefined;
    if (this.target) this.template?.stopNavigation();
    this.target = this.route = this.anchor = undefined;
    stopGuide();
    useCarNav.setState({
      path: undefined,
      dest: undefined,
      destName: undefined,
      navigating: false,
    });
  }

  /** Al desconectar el auto: se suelta todo, también el GPS. */
  detach() {
    this.stop();
    this.watch?.remove();
    this.watch = undefined;
    this.template = undefined;
  }

  setVoice(on: boolean) {
    this.voice = on;
    if (on) this.spoken = {};
    else stopGuide();
  }

  /** Android Auto en modo de prueba ("auto drive"): recorre la ruta solo, sin moverte. */
  simulate() {
    if (!this.route || this.simTimer) return;
    let m = 0;
    let path = this.route.path;
    this.simTimer = setInterval(() => {
      if (!this.route) return;
      if (this.route.path !== path) {
        path = this.route.path;
        m = 0;
      }
      m += SIM_SPEED_MPS;
      const { point, heading } = pointAlong(path, m);
      this.gpsHeading = heading;
      this.setMe(point);
    }, 1000);
  }

  /* ---------- Interno ---------- */

  private async ensureGps() {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return false;
    if (!this.watch) {
      this.watch = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 3 },
        ({ coords }) => {
          if (this.simTimer) return;
          this.gpsHeading =
            (coords.speed ?? 0) > 1.4 && coords.heading != null && coords.heading >= 0
              ? coords.heading
              : undefined;
          this.setMe([coords.latitude, coords.longitude], coords.accuracy ?? undefined);
        },
      );
    }
    return true;
  }

  private accuracyM?: number;

  private setMe(p: LatLng, accuracyM?: number) {
    this.me = p;
    this.accuracyM = accuracyM;
    this.update();
  }

  /** Cada nueva posición (tuya o del destino): ruta, avance, tarjetas del auto y voz. */
  private update() {
    const { me, target } = this;
    const route = this.route;
    const progress = route && me ? routeProgress(route, me) : undefined;
    const heading =
      this.gpsHeading ??
      (route && route.path.length > 1 ? pointAlong(route.path, progress?.along ?? 0).heading : 0);
    useCarNav.setState({ me, heading });
    if (!target || !me) return;

    // Igual que en el teléfono: recalcular si te saliste de la ruta o si el destino se movió.
    const offRouteM = (this.accuracyM ?? 0) > 40 ? 0 : (progress?.offM ?? 0);
    if (!this.fetching && shouldReroute(this.anchor, me, target.point, offRouteM)) {
      void this.fetchRoute(me, target);
    }
    if (!route || !progress) return;

    if (distanceM(me, target.point) < ARRIVED_M || progress.remainingM < 20) {
      this.arrive(target);
      return;
    }

    const next = route.steps[progress.stepIdx];
    const after = route.steps[progress.stepIdx + 1];
    if (!next) return;
    const maneuvers = [
      this.maneuver(next, progress.stepIdx, progress.toNextM, progress.remainingS),
    ];
    if (after)
      maneuvers.push(this.maneuver(after, progress.stepIdx + 1, after.distanceM, after.durationS));
    this.template?.updateManeuvers(maneuvers as AutoManeuver);
    this.template?.updateTravelEstimates([
      this.tripPoint(target, progress.remainingM, progress.remainingS),
    ]);
    this.speak(next, progress.toNextM);
    if (target.memberId) this.onTheWay.update(Date.now() + progress.remainingS * 1000);
  }

  private async fetchRoute(from: LatLng, target: CarTarget) {
    this.fetching = true;
    this.anchor = { from, to: target.point };
    try {
      const route = await api.routes.directions(
        { lat: from[0], lng: from[1] },
        { lat: target.point[0], lng: target.point[1] },
        'driving',
      );
      if (this.target !== target) return;
      const first = !this.route;
      this.route = route;
      this.routeVersion++;
      useCarNav.setState({ path: route.path });
      if (first) {
        if (target.memberId)
          this.onTheWay.start(target.memberId, Date.now() + route.durationS * 1000);
        await this.template?.startNavigation({
          id: `latgps-${Date.now()}`,
          routeChoice: {
            id: 'principal',
            summaryVariants: [target.name],
            additionalInformationVariants: [`Hacia ${target.name}`],
            selectionSummaryVariants: [target.name],
            steps: [this.tripPoint(target, route.distanceM, route.durationS)],
          },
        });
      }
    } catch {
      if (this.target === target)
        this.alert(
          'Sin ruta',
          'No pudimos calcular la ruta. Lo intentamos de nuevo en un momento.',
        );
      this.anchor = undefined;
    } finally {
      this.fetching = false;
    }
    this.update();
  }

  private maneuver(step: RouteStep, idx: number, toM: number, s: number): RoutingManeuver {
    const kind = carManeuverKind(step);
    return {
      ...kind,
      type: 'routing',
      // Mismo id para el mismo paso de la misma ruta: CarPlay solo actualiza la distancia.
      id: `${this.routeVersion}-${idx}`,
      travelEstimates: estimates(toM, s),
      trafficSide: 0,
      roadName: step.road ? [step.road] : undefined,
      attributedInstructionVariants: [{ text: step.instruction }],
      symbolImage: { type: 'glyph', name: kind.glyph, color: SYMBOL },
      cardBackgroundColor: CARD,
    } as unknown as RoutingManeuver;
  }

  private tripPoint(target: CarTarget, m: number, s: number): TripPoint {
    return {
      latitude: target.point[0],
      longitude: target.point[1],
      name: target.name,
      travelEstimates: estimates(m, s),
    };
  }

  private speak(step: RouteStep, toM: number) {
    if (!this.voice) return;
    const near = toM < SPEAK_AGAIN_M;
    const prev = this.spoken;
    if (prev.text === step.instruction && (prev.near || !near)) return;
    this.spoken = { text: step.instruction, near: near || toM < SPEAK_AGAIN_M * 2 };
    speakGuide(spokenInstruction(step, toM));
  }

  private arrive(target: CarTarget) {
    const text = `Llegaste donde ${target.name}`;
    if (this.voice) speakGuide(text);
    this.alert('Llegaste', target.name);
    this.stop(true);
  }

  private alertId = 1;
  private alert(title: string, subtitle?: string) {
    this.template?.showAlert({
      id: this.alertId++,
      title: { text: title },
      subtitle: subtitle ? { text: subtitle } : undefined,
      primaryAction: { title: 'Cerrar', onPress: () => undefined },
      durationMs: 6000,
      priority: 'medium',
    });
  }
}

export const carNavigation = new CarNavigation();
