/** Modelo de datos de la app. Es el contrato que debe cumplir el backend (ver README). */

/**
 * Planes de latgps.com: Basic y Lite (vehículos), Seguimiento Activo (GPS portátil) y Antirrobo (sistema de
 * seguridad, próximamente). Todos incluyen la familia.
 */
export type Plan = 'basic' | 'lite' | 'seguimiento_activo' | 'antirrobo';
export type Country = 'CL' | 'PE' | 'CO' | 'EC';
export type LatLng = [number, number];

export interface User {
  id: string;
  name: string;
  email: string;
  country: Country;
  plan: Plan;
  planExpiresAt: string;
  /** Celular del titular (solo dígitos, del país de `country`). Sale primero en "a quién llamar" de las fichas. */
  phone?: string;
  /**
   * `admin` (por defecto): quien contrata y administra vehículos y familia.
   * `member`: integrante que se unió con una invitación; solo comparte su ubicación y usa el SOS.
   */
  role?: 'admin' | 'member';
  /** Integrante de la familia que corresponde a esta cuenta (solo `member`). */
  memberId?: string;
  /** Nombre de quien administra la familia ("Camila"), para los textos del integrante. */
  familyAdminName?: string;
  /**
   * Versión de los Términos y la Política de privacidad que aceptó (p. ej. "2026-11-17").
   * Si no es la vigente (`TERMS_VERSION` en `src/lib/legal.ts`), la app pide aceptarla antes de seguir.
   */
  termsVersion?: string;
  /** Empresa activa en GPSCONTROL (modo gpscontrol). */
  companyId?: number;
  /** Nombre de la empresa activa. */
  companyName?: string;
  /** Empresas a las que pertenece esta cuenta. Cambiar de empresa es un toque explícito. */
  companies?: { id: number; name: string }[];
  /** Permisos de esta cuenta en el portal (`zones.view`, `zones.create`…). Si no vienen, no se bloquea nada. */
  permissions?: string[];
  /**
   * La empresa tiene el plan familiar. Sin eso, la cuenta es de flota: vehículos, sin integrantes
   * en el mapa. Lo dice el portal (parentesco o `familyPlanEnabled`), no el plan de demo.
   */
  familyPlan?: boolean;
  /** Celular de quien administra la familia (solo `member`), para su ficha de emergencia. */
  familyAdminPhone?: string;
  /** Ficha de emergencia del propio titular (salud, trabajo, notas). Datos sensibles. */
  profile?: MemberProfile;
}

/* ---------- Invitaciones y modo integrante ---------- */

export interface FamilyInviteInput {
  name: string;
  relation: FamilyRelation;
  minor: boolean;
}

export interface FamilyInvite extends FamilyInviteInput {
  id: string;
  /** Código de 6 caracteres que se escribe al unirse. */
  code: string;
  /** Enlace para compartir (abre la app en "Unirse a una familia"). */
  url: string;
  createdAt: string;
  expiresAt: string;
  status: 'pending' | 'accepted' | 'expired' | 'cancelled';
}

/** Lo que ve quien recibe la invitación antes de aceptar. */
export interface InvitePreview {
  code: string;
  adminName: string;
  name: string;
  relation: FamilyRelation;
  minor: boolean;
  /** Integrantes que van a poder ver su ubicación. */
  viewers: string[];
}

export interface JoinFamilyInput {
  code: string;
  /** El integrante (o su apoderado, si es menor) aceptó compartir su ubicación con la familia. */
  consent: true;
  /** Menores: nombre del adulto responsable que autoriza. */
  guardianName?: string;
}

/** Ubicación que envía el teléfono del integrante. */
export interface PositionReport {
  lat: number;
  lng: number;
  accuracyM: number;
  speedKmh: number;
  batteryPct?: number;
  charging?: boolean;
  timestamp: string;
}

export interface Session {
  token: string;
  /** Para pedir un token nuevo cuando vence (GPSCONTROL: 1 hora). */
  refreshToken?: string;
  user: User;
}

export type VehicleType = 'car' | 'motorcycle' | 'truck' | 'portable';
/** Carrocerías (las 24 vistas superiores de "marcadores_detallados_30"). */
export type VehicleBody =
  | 'sedan'
  | 'hatchback'
  | 'city_car'
  | 'wagon'
  | 'sports'
  | 'convertible'
  | 'taxi'
  | 'suv'
  | 'suv_large'
  | 'offroad'
  | 'minivan'
  | 'pickup'
  | 'pickup_double'
  | 'pickup_canopy'
  | 'van'
  | 'school_bus'
  | 'minibus'
  | 'bus'
  | 'truck'
  | 'tractor'
  | 'motorcycle'
  | 'scooter'
  | 'quad'
  | 'trailer';
/** Marcador del mapa: punto minimalista (por defecto), el vehículo visto desde arriba o una de las flechas / isotipo LATGPS. */
export type VehicleMarkerStyle =
  | 'minimal'
  | 'vehicle'
  | 'flecha_navegacion'
  | 'flecha_halo'
  | 'punto_cono'
  | 'isotipo_circulo'
  | 'isotipo_solo'
  | 'chevron_negro';

export interface VehicleFeatures {
  engineCut: boolean;
  historyDays: 15 | 30 | 90;
  geofences: boolean;
  sos: boolean;
}

export interface Vehicle {
  id: string;
  plate: string;
  alias?: string;
  type: VehicleType;
  /** Carrocería, para el ícono y el marcador del mapa. Si falta, se deduce de `type` (ver lib/vehicles). */
  body?: VehicleBody;
  /** Color de la carrocería ("#RRGGBB"): pinta el avatar y el marcador del mapa. */
  color?: string;
  /** Marcador en el mapa: el vehículo visto desde arriba (por defecto) o el isotipo LATGPS. */
  marker?: VehicleMarkerStyle;
  photoUrl?: string;
  features: VehicleFeatures;
}

export interface Position {
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  heading: number;
  timestamp: string;
  ignition: boolean;
  address?: string;
  deviceBattery?: number;
  gsmSignal?: 0 | 1 | 2 | 3 | 4;
  gpsFix: boolean;
}

export type TripEventType =
  | 'ignition_on'
  | 'ignition_off'
  | 'overspeed'
  | 'geofence_in'
  | 'geofence_out'
  | 'movement_engine_off'
  | 'power_cut'
  | 'low_battery';

export interface TripEvent {
  type: TripEventType;
  timestamp: string;
  lat: number;
  lng: number;
  /** Exceso de velocidad: máxima del tramo (km/h), mismo cálculo que `Trip.maxSpeed`. */
  value?: number;
  /** Exceso de velocidad: límite configurado al momento del evento (km/h). */
  limit?: number;
}

export interface Trip {
  id: string;
  start: string;
  end: string;
  distanceKm: number;
  maxSpeed: number;
  path: LatLng[];
  /** Extensión al modelo base: hora (epoch ms) y velocidad de cada punto de `path`, para el playback. */
  pathTimes: number[];
  pathSpeeds: number[];
  startAddress?: string;
  endAddress?: string;
  events: TripEvent[];
}

export type AlertType = TripEventType | 'curfew';

export interface AlertRule {
  vehicleId: string;
  type: AlertType;
  enabled: boolean;
  threshold?: number;
  schedule?: { from: string; to: string };
  channels: ('push' | 'whatsapp' | 'email')[];
}

export interface AlertItem {
  id: string;
  vehicleId: string;
  type: AlertType;
  timestamp: string;
  lat: number;
  lng: number;
  address?: string;
  value?: number;
  /** Exceso de velocidad: límite configurado al momento de la alerta (km/h). */
  limit?: number;
  /** Nombre de la geocerca en alertas de entrada/salida. */
  geofenceName?: string;
  read: boolean;
}

export interface AlertChannels {
  push: boolean;
  whatsapp: { enabled: boolean; country: Country; number: string };
  email: { enabled: boolean; address: string };
}

export interface Geofence {
  id: string;
  vehicleId: string;
  name: string;
  icon: GeofenceIcon;
  /** Centro (con polígono: el promedio de los puntos). */
  center: LatLng;
  /** Radio del círculo (con polígono: el que lo contiene, solo de respaldo). */
  radiusM: number;
  /** Contorno dibujado punto por punto (3 a 30). Si viene, manda sobre el círculo. */
  points?: LatLng[];
  notifyIn: boolean;
  notifyOut: boolean;
}

export type GeofenceIcon = 'home' | 'work' | 'school' | 'pin';

/** Clave opcional del corta corriente. El servidor guarda solo un hash y cuenta los intentos fallidos. */
export interface EnginePinStatus {
  enabled: boolean;
  /** Bloqueada por intentos fallidos hasta esta hora. */
  lockedUntil?: string;
}

export interface EngineCutState {
  vehicleId: string;
  blocked: boolean;
  updatedAt: string;
}

/** scheduled: el equipo lo aplicará cuando el vehículo baje de 20 km/h. */
export type CommandStatus = 'sending' | 'scheduled' | 'confirmed' | 'failed';

export interface EngineCommand {
  id: string;
  vehicleId: string;
  action: 'block' | 'unblock';
  status: CommandStatus;
  requestedAt: string;
  confirmedAt?: string;
  error?: string;
}

export type GeoPoint = { lat: number; lng: number };

export interface SosEvent {
  id: string;
  /** Vehículo seleccionado al activar el SOS. Falta si se activó sin vehículo (p. ej. desde el teléfono de un abuelo). */
  vehicleId?: string;
  /** Ubicación del vehículo seleccionado. */
  vehicle?: GeoPoint;
  /** Ubicación del teléfono, si hubo permiso. Se actualiza mientras el SOS sigue activo. */
  phone?: GeoPoint;
  /** Nombres de los contactos de emergencia avisados. */
  notified: string[];
  /** Integrantes de la familia avisados con push (alerta crítica). */
  familyNotified: string[];
  /** Quiénes ya vieron la alerta ("Diego vio tu SOS"). */
  acknowledgedBy: { name: string; at: string }[];
  /** Veces que se reenvió la ubicación en vivo desde que se activó. */
  locationUpdates: number;
  /** Nadie respondió a tiempo: se derivó a la central de monitoreo LATGPS. */
  escalated: boolean;
  status: 'sent' | 'cancelled';
  createdAt: string;
  cancelledAt?: string;
  /** Texto del SOS familiar (mensaje o quién lo envió). */
  note?: string;
}

export interface SosTriggerInput {
  vehicleId?: string;
  vehicle?: GeoPoint;
  phone?: GeoPoint;
  /** Avisar también a toda la familia (por defecto sí). */
  notifyFamily: boolean;
  /** Precisión del teléfono, en metros. La pide el SOS familiar del portal. */
  accuracyM?: number;
  /** Texto del aviso. Sin él, el portal recibe "Necesito ayuda". */
  message?: string;
}

/* ---------- Familia ---------- */

export type FamilyRelation =
  | 'hijo'
  | 'hija'
  | 'pareja'
  | 'madre'
  | 'padre'
  | 'abuelo'
  | 'abuela'
  | 'hermano'
  | 'hermana'
  | 'otro';

/** Cómo se mueve el integrante, según el teléfono (actividad del sistema). */
export type MemberActivity = 'still' | 'walking' | 'vehicle';

/** Controles que define el administrador de la familia para cada integrante. */
export interface FamilyControls {
  /** Avisar al llegar o salir de las zonas seguras (casa, colegio, trabajo). */
  safeZoneAlerts: boolean;
  /** Avisar con batería del teléfono bajo el 20 %. */
  lowBatteryAlert: boolean;
  /** Avisar si el teléfono se apaga o deja de enviar su ubicación. */
  phoneOffAlert: boolean;
  /** Avisar si está fuera de casa en este horario (toque de queda). */
  curfew: { enabled: boolean; from: string; to: string };
  /** Avisar si el teléfono no se mueve en N horas durante el día (pensado para adultos mayores). */
  inactivity: { enabled: boolean; hours: number };
  /** El integrante no puede pausar el envío de su ubicación (menores). */
  lockSharing: boolean;
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: FamilyRelation;
  /** Color del punto en el mapa ("#RRGGBB"). */
  color: string;
  /** Administra la familia: ve a todos y cambia sus controles. */
  admin: boolean;
  minor: boolean;
  country: Country;
  phone?: string;
  /** Foto del portal. Si el path viene corto (`/api/v1/media/...`), se completa con el dominio. */
  photoUrl?: string;
  controls: FamilyControls;
  /** Ficha con datos importantes (salud, colegio, notas). Datos sensibles: solo la ven los administradores. */
  profile?: MemberProfile;
}

export type BloodType = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

/** Lo que conviene tener a mano en una emergencia (y lo que el SOS puede mostrar a la familia). */
export interface MemberProfile {
  /** "YYYY-MM-DD". La edad se calcula. */
  birthDate?: string;
  bloodType?: BloodType;
  allergies?: string;
  /** Enfermedades o condiciones (asma, diabetes, epilepsia…). */
  conditions?: string;
  medications?: string;
  /** Fonasa, Isapre… */
  healthInsurance?: string;
  /** Médico, centro de salud o teléfono de contacto médico. */
  doctor?: string;
  /** Colegio, curso o lugar de trabajo. */
  school?: string;
  notes?: string;
}

/** Lo que el administrador puede editar de un integrante. */
export type MemberPatch = Partial<
  Pick<FamilyMember, 'name' | 'relation' | 'color' | 'phone' | 'country' | 'minor' | 'profile'>
>;

/** Datos del titular que se pueden editar desde la app. */
export type ProfilePatch = Partial<Pick<User, 'phone' | 'name' | 'profile'>>;

export interface MemberPosition {
  memberId: string;
  lat: number;
  lng: number;
  /** Precisión del GPS del teléfono, en metros. */
  accuracyM: number;
  timestamp: string;
  /** Último porcentaje que mandó el teléfono. Si no hay, el portal aún no lo recibió. El 0 es válido. */
  batteryPct?: number;
  charging: boolean;
  activity: MemberActivity;
  speedKmh: number;
  address?: string;
  /** Zona segura en la que está ahora, si hay una. */
  zoneId?: string;
  /** Vehículo LATGPS en el que va, si el backend lo detecta (misma ruta y velocidad). */
  vehicleId?: string;
  /** El integrante pausó el envío de su ubicación. */
  paused: boolean;
}

export interface SafeZone {
  id: string;
  name: string;
  icon: GeofenceIcon;
  /** Centro (con polígono: el promedio de los puntos). */
  center: LatLng;
  /** Radio del círculo (con polígono: el que lo contiene, solo de respaldo). */
  radiusM: number;
  /** Contorno dibujado punto por punto (3 a 30). Si viene, manda sobre el círculo. */
  points?: LatLng[];
  /** Integrantes a los que aplica. Vacío = toda la familia. */
  memberIds: string[];
  /** Hora de llegada esperada: si a esa hora no está en la zona, aviso "aún no llega". */
  arriveBy?: ZoneSchedule;
  /** En el portal: la creó esta persona. Si es false, no se puede editar ni borrar. */
  isOwn?: boolean;
  isActive?: boolean;
  ownerName?: string;
  ownerUserId?: string;
}

/** "08:15" de lunes a viernes. `days`: 0 = domingo … 6 = sábado. */
export interface ZoneSchedule {
  time: string;
  days: number[];
}

/** "Avísame si no llega": una llegada esperada por única vez a una zona segura. */
export interface ArrivalWatch {
  id: string;
  memberId: string;
  /** Destino: una zona segura guardada… */
  zoneId?: string;
  /** …o un lugar por única vez ("Casa de la Antonia"), buscado por dirección. */
  place?: ArrivalPlace;
  /** Nombre del destino (de la zona o del lugar). */
  zoneName: string;
  /** Opcional: hasta cuándo se espera (ISO). Sin ella, solo avisa cuando llega. */
  deadline?: string;
  /** Quién la pidió: el administrador, o el integrante desde su teléfono ("Voy a casa"). */
  createdBy: 'admin' | 'member';
  /** `expired`: sin hora límite, pasaron 12 horas sin llegar. */
  status: 'waiting' | 'arrived' | 'late' | 'cancelled' | 'expired';
  createdAt: string;
}

/**
 * "Voy en camino": quien administra va a buscar a un integrante con la ruta guiada, y el teléfono del
 * integrante ve quién viene y a qué hora llega (push "Diego va en camino, llega a las 20:40").
 */
export interface OnTheWay {
  id: string;
  /** A quién se va a buscar. */
  memberId: string;
  /** Quién va (nombre de quien maneja). */
  byName: string;
  /** Hora estimada de llegada (ISO). Se actualiza mientras va. */
  eta: string;
  status: 'active' | 'arrived' | 'cancelled';
  updatedAt: string;
}

export interface ArrivalPlace {
  name: string;
  lat: number;
  lng: number;
  /** Cuánto alrededor del punto cuenta como "llegó" (por defecto 150 m). */
  radiusM: number;
}

export interface ArrivalWatchInput {
  /** Sin `memberId`: es el propio integrante ("Voy a…"). */
  memberId?: string;
  /** Una zona guardada o un lugar (uno de los dos). */
  zoneId?: string;
  place?: ArrivalPlace;
  deadline?: string;
}

export type FamilyAlertType =
  | 'sos'
  | 'checkin_help'
  | 'checkin_ok'
  /** Pregunta «¿Estás bien?» en la bandeja de quien la recibe. */
  | 'checkin'
  /** Respuesta, solo en la bandeja de quien preguntó. */
  | 'checkin_reply'
  | 'zone_in'
  | 'zone_out'
  | 'low_battery'
  | 'phone_off'
  | 'inactivity'
  | 'curfew'
  /** No llegó a la hora esperada (horario de la zona o "Avísame si no llega"). */
  | 'late'
  /** Llegó a tiempo a una llegada esperada. */
  | 'arrived';

export interface FamilyAlert {
  id: string;
  memberId: string;
  type: FamilyAlertType;
  timestamp: string;
  lat: number;
  lng: number;
  zoneName?: string;
  value?: number;
  /** Llegadas esperadas: la hora a la que debía llegar (ISO). */
  expectedAt?: string;
  /** Sigue activa: un SOS queda fijo arriba del mapa hasta que alguien lo atiende. */
  active: boolean;
  /** Quién la atendió. */
  handledBy?: string;
  /** Texto que manda el portal, tal cual. Si viene, se muestra en vez del texto armado. */
  text?: string;
  /** Bandeja familiar: ya se marcó como leída. */
  read?: boolean;
  /** Consulta «¿Estás bien?» a la que responde este aviso. */
  checkInId?: string;
}

/** "¿Estás bien?": el administrador lo pide y el integrante responde con un toque. */
export interface CheckIn {
  id: string;
  memberId: string;
  status: 'pending' | 'ok' | 'help' | 'answered';
  requestedAt: string;
  answeredAt?: string;
  /** Pregunta. Si no viene, es «¿Estás bien?». */
  message?: string;
  /** Lo que respondió quien la recibió. */
  reply?: string;
  fromUserId?: string;
  toUserId?: string;
  fromName?: string;
}

/** Solicitud de eliminación de la cuenta y sus datos (derecho de supresión; requisito de Google Play). */
export interface AccountDeletionRequest {
  id: string;
  requestedAt: string;
  /** Fecha estimada en que se completa el borrado. */
  completesBy?: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  country: Country;
  phone: string;
  description?: string;
  ownerName?: string;
  ownerUserId?: string;
  /** En el portal: lo cargó esta persona. Si es false, no se puede borrar. */
  isOwn?: boolean;
}

export type ReminderKind = 'permiso_circulacion' | 'soap' | 'revision_tecnica' | 'licencia';

export interface Reminder {
  id: string;
  /** Vehículo del documento. Sin vehículo: la licencia de conducir, que es de la persona. */
  vehicleId?: string;
  kind: ReminderKind;
  dueDate: string;
  /** El primer aviso (el más anticipado), en días antes del vencimiento. */
  notifyDaysBefore: number;
  /** Todos los avisos, en días antes (p. ej. 30, 15, 7 y 1). Si no viene, solo `notifyDaysBefore`. */
  notifyDays?: number[];
}

/** Mantención que se repite cada cierta cantidad de kilómetros (contados por el GPS). */
export type MaintenanceKind = 'oil' | 'tires' | 'air_filter' | 'brakes' | 'service' | 'other';

export interface MaintenanceItem {
  id: string;
  vehicleId: string;
  kind: MaintenanceKind;
  /** Nombre propio (sobre todo para `other`); si no, el del tipo. */
  label?: string;
  /** Cada cuántos km se repite. */
  everyKm: number;
  /** Odómetro (km) de la última vez que se hizo. */
  lastDoneKm: number;
  lastDoneAt?: string;
  /** Avisar cuando falten estos km (por defecto 500). */
  notifyBeforeKm: number;
}

/** Kilómetros totales del vehículo según el GPS (más el ajuste que hizo el cliente con su tablero). */
export interface Odometer {
  vehicleId: string;
  km: number;
  updatedAt: string;
}

export interface ShareLink {
  url: string;
  expiresAt: string;
}

/** Resultado de buscar una dirección o lugar (para ubicar una zona en el mapa). */
export interface PlaceResult {
  id: string;
  /** "Av. Pedro de Valdivia 1250" o "Colegio Concepción". */
  name: string;
  /** Comuna, ciudad y región. */
  address: string;
  lat: number;
  lng: number;
}

/* ---------- Navegación dentro de la app ---------- */

export type RouteMode = 'driving' | 'walking';

/** Una indicación de la ruta, ya en español ("Gira a la derecha en Av. Paicaví"). */
export interface RouteStep {
  instruction: string;
  /** Metros de este tramo (desde esta maniobra hasta la siguiente). */
  distanceM: number;
  durationS: number;
  /** Dónde ocurre la maniobra. */
  location: LatLng;
  /** Tipo de maniobra (OSRM / Mapbox): `turn`, `roundabout`, `arrive`… para elegir el ícono. */
  maneuver: string;
  /** `left`, `slight right`, `uturn`… */
  modifier?: string;
  /** Calle o ruta por la que sigues ("Av. Paicaví", "Ruta 160"), para la pantalla del auto. */
  road?: string;
  /** Salida de la rotonda (1 = la primera). */
  exit?: number;
  /** Límite de velocidad de la vía en km/h, si se conoce (lo entrega el servidor de rutas). */
  speedLimitKmh?: number;
}

/** Ruta de un punto a otro: línea para dibujar, totales y pasos. */
export interface RouteResult {
  /** Puntos de la línea, de origen a destino. */
  path: LatLng[];
  distanceM: number;
  durationS: number;
  steps: RouteStep[];
  /** Vía principal del recorrido ("Av. Paicaví"), para distinguir las alternativas. */
  via?: string;
  /** Otras rutas posibles (la principal es la más rápida). Máximo 2. */
  alternatives?: RouteResult[];
}
