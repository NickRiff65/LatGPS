import type {
  AccountDeletionRequest,
  ArrivalWatch,
  ArrivalWatchInput,
  AlertChannels,
  AlertItem,
  AlertRule,
  CheckIn,
  EmergencyContact,
  EngineCommand,
  EngineCutState,
  EnginePinStatus,
  FamilyAlert,
  FamilyControls,
  FamilyMember,
  FamilyInvite,
  FamilyInviteInput,
  InvitePreview,
  JoinFamilyInput,
  MemberPatch,
  PlaceResult,
  PositionReport,
  ProfilePatch,
  Geofence,
  GeoPoint,
  MemberPosition,
  Position,
  OnTheWay,
  Reminder,
  MaintenanceItem,
  Odometer,
  RouteMode,
  RouteResult,
  SafeZone,
  Session,
  ShareLink,
  SosEvent,
  SosTriggerInput,
  Trip,
  User,
  Vehicle,
  Country,
} from './types';

export type Unsubscribe = () => void;

export interface RealtimeOptions {
  /** Intervalo de polling cuando no hay WebSocket. Se ajusta según primer plano y movimiento. */
  intervalMs: number;
}

/** Foto elegida en el teléfono o el navegador (de expo-image-picker). */
export type PhotoFile = { uri: string; mimeType?: string; fileName?: string };

export type VehiclePatch = Partial<
  Pick<Vehicle, 'alias' | 'type' | 'body' | 'color' | 'marker' | 'photoUrl'>
>;

/**
 * Contrato único entre la app y el backend. Hay dos adaptadores:
 * - `mock`: datos simulados en la zona del Biobío (por defecto)
 * - `http`: REST + WebSocket del backend real (ver README → Endpoints)
 */
export interface ApiClient {
  auth: {
    login(email: string, password: string): Promise<Session>;
    requestPasswordReset(email: string): Promise<void>;
    me(): Promise<Session['user']>;
    logout(): Promise<void>;
  };
  vehicles: {
    list(): Promise<Vehicle[]>;
    update(id: string, patch: VehiclePatch): Promise<Vehicle>;
    lastPosition(id: string): Promise<Position>;
    /** Sube la foto del vehículo (la elige el cliente) y devuelve el vehículo con su `photoUrl`. */
    uploadPhoto(id: string, photo: PhotoFile): Promise<Vehicle>;
    removePhoto(id: string): Promise<Vehicle>;
    /** Kilómetros totales según el GPS. */
    odometer(id: string): Promise<Odometer>;
  };
  realtime: {
    subscribe(
      vehicleIds: string[],
      onPosition: (p: Position) => void,
      opts: RealtimeOptions,
    ): Unsubscribe;
  };
  trips: {
    /** Días (YYYY-MM-DD) con actividad dentro del rango. */
    activityDays(vehicleId: string, from: string, to: string): Promise<string[]>;
    list(vehicleId: string, date: string): Promise<Trip[]>;
  };
  alerts: {
    feed(): Promise<AlertItem[]>;
    markRead(ids: string[]): Promise<void>;
    rules(vehicleId: string): Promise<AlertRule[]>;
    saveRule(rule: AlertRule): Promise<AlertRule>;
    channels(): Promise<AlertChannels>;
    saveChannels(channels: AlertChannels): Promise<AlertChannels>;
  };
  geofences: {
    list(vehicleId: string): Promise<Geofence[]>;
    create(input: Omit<Geofence, 'id'>): Promise<Geofence>;
    update(id: string, patch: Partial<Omit<Geofence, 'id' | 'vehicleId'>>): Promise<Geofence>;
    remove(id: string): Promise<void>;
  };
  engine: {
    state(vehicleId: string): Promise<EngineCutState>;
    /** Con la clave activada, `pin` es obligatorio: si no coincide, 422 con el mensaje para el usuario. */
    send(vehicleId: string, action: 'block' | 'unblock', pin?: string): Promise<EngineCommand>;
    pinStatus(): Promise<EnginePinStatus>;
    /** Crear la clave, o cambiarla (entonces pide `currentPin`). */
    setPin(input: { pin: string; currentPin?: string }): Promise<EnginePinStatus>;
    /** Desactivar la clave con la actual, o con la contraseña de la cuenta si se olvidó. */
    removePin(input: { currentPin?: string; password?: string }): Promise<EnginePinStatus>;
    command(id: string): Promise<EngineCommand>;
    history(vehicleId: string): Promise<EngineCommand[]>;
  };
  share: {
    createLink(vehicleId: string, minutes: number): Promise<ShareLink>;
  };
  places: {
    /** Direcciones y lugares que coinciden con el texto, en el país de la cuenta (máximo 5). */
    search(query: string, country: Country): Promise<PlaceResult[]>;
  };
  routes: {
    /**
     * Ruta para llegar de `from` a `to`: la línea, el tiempo, la distancia y los pasos en español.
     * En producción el servidor consulta Google Directions o Mapbox con su clave (nunca va en la app).
     */
    directions(from: GeoPoint, to: GeoPoint, mode?: RouteMode): Promise<RouteResult>;
  };
  sos: {
    /**
     * El backend avisa a los contactos de emergencia (SMS/WhatsApp) y, si `notifyFamily`, a toda la familia
     * con una notificación urgente (canal "sos" en Android; en iOS, alerta crítica si Apple aprueba el permiso). Devuelve el evento.
     */
    trigger(input: SosTriggerInput): Promise<SosEvent>;
    /**
     * Mientras el SOS sigue activo, la app reenvía la ubicación del teléfono cada 30 s. La respuesta trae
     * quiénes ya lo vieron y si se derivó a la central de monitoreo (nadie respondió en 2 minutos).
     */
    ping(id: string, phone?: GeoPoint): Promise<SosEvent>;
    /** "Estoy bien": avisa a los contactos que la alerta se canceló. */
    cancel(id: string): Promise<SosEvent>;
    history(): Promise<SosEvent[]>;
  };
  family: {
    members(): Promise<FamilyMember[]>;
    updateControls(memberId: string, controls: FamilyControls): Promise<FamilyMember>;
    /** Dar o quitar el rol de administrador (máx. 2 en total: el titular y un adulto). */
    setAdmin(memberId: string, admin: boolean): Promise<FamilyMember>;
    /** Quitar a alguien de la familia: deja de compartir su ubicación y pierde el acceso. */
    removeMember(memberId: string): Promise<void>;
    /** Editar nombre, teléfono y la ficha (salud, colegio, notas) de un integrante. */
    updateMember(memberId: string, patch: MemberPatch): Promise<FamilyMember>;
    /** Última ubicación de cada integrante (sus teléfonos la reportan; ver README → Familia). */
    positions(): Promise<MemberPosition[]>;
    safeZones(): Promise<SafeZone[]>;
    createZone(input: Omit<SafeZone, 'id'>): Promise<SafeZone>;
    updateZone(id: string, patch: Partial<Omit<SafeZone, 'id'>>): Promise<SafeZone>;
    removeZone(id: string): Promise<void>;
    /** Alertas de la familia, la más nueva primero. Las de SOS activas van arriba del mapa. */
    alerts(): Promise<FamilyAlert[]>;
    /** "Lo estoy viendo": marca la alerta como atendida y avisa al resto de la familia. */
    handleAlert(id: string): Promise<FamilyAlert>;
    /** Marca la bandeja familiar. Sin ids, marca toda la casilla. */
    markAlertsRead(ids?: string[]): Promise<void>;
    /** "Avísame si no llega" activas y recientes (un integrante ve solo las suyas). */
    arrivalWatches(): Promise<ArrivalWatch[]>;
    /** Esperar la llegada de alguien (administrador) o avisar "Voy a…" (integrante, sin memberId). */
    createArrivalWatch(input: ArrivalWatchInput): Promise<ArrivalWatch>;
    cancelArrivalWatch(id: string): Promise<void>;
    /**
     * "Voy en camino": avisa al integrante que vas a buscarlo y a qué hora llegas. Uno activo por
     * integrante (el nuevo reemplaza al anterior). El backend le manda un push y otro si la hora cambia.
     */
    startOnTheWay(memberId: string, eta: string): Promise<OnTheWay>;
    /** Nueva hora de llegada (la app la manda si cambió 2 minutos o más). */
    updateOnTheWay(id: string, eta: string): Promise<OnTheWay>;
    /** Llegaste (`arrived`) o terminaste la ruta antes (`cancelled`). */
    endOnTheWay(id: string, status: 'arrived' | 'cancelled'): Promise<void>;
    /** Envía "¿Estás bien?" al teléfono del integrante. */
    requestCheckIn(memberId: string): Promise<CheckIn>;
    checkIn(id: string): Promise<CheckIn>;

    /* Invitaciones (administrador) */
    createInvite(input: FamilyInviteInput): Promise<FamilyInvite>;
    invites(): Promise<FamilyInvite[]>;
    cancelInvite(id: string): Promise<void>;

    /* Unirse (sin sesión): ver la invitación y aceptarla. Aceptar crea la cuenta del integrante. */
    previewInvite(code: string): Promise<InvitePreview>;
    joinFamily(input: JoinFamilyInput): Promise<Session>;

    /* Modo integrante */
    /** El teléfono del integrante envía su ubicación (primer plano y, en development build, segundo plano). */
    reportPosition(report: PositionReport): Promise<void>;
    /** Pausar o reanudar el envío (si el administrador lo permite). */
    setSharingPaused(paused: boolean): Promise<void>;
    /** "¿Estás bien?" que le hicieron al integrante y aún no responde. */
    myCheckIns(): Promise<CheckIn[]>;
    /** Quién viene a buscar al integrante ("Voy en camino" activos). */
    myOnTheWay(): Promise<OnTheWay[]>;
    answerCheckIn(id: string, status: 'ok' | 'help'): Promise<CheckIn>;
    /** Ficha del propio integrante (controles que le aplicó el administrador). */
    me(): Promise<FamilyMember>;
  };
  account: {
    /** Datos del titular que puede editar (nombre, celular y su ficha). Devuelve el perfil actualizado. */
    updateProfile(patch: ProfilePatch): Promise<User>;
    /** Pide eliminar la cuenta y sus datos. El backend confirma por correo y cierra la sesión. */
    requestDeletion(): Promise<AccountDeletionRequest>;
    /**
     * Registra que aceptó esta versión de los Términos y la Política de privacidad (y, si administra,
     * que solo rastrea vehículos propios o autorizados y personas que lo saben). Devuelve el perfil.
     */
    acceptTerms(version: string): Promise<User>;
    contacts(): Promise<EmergencyContact[]>;
    saveContacts(contacts: EmergencyContact[]): Promise<EmergencyContact[]>;
    reminders(): Promise<Reminder[]>;
    saveReminder(reminder: Reminder): Promise<Reminder>;
    removeReminder(id: string): Promise<void>;
    /** Mantenciones por kilometraje de todos los vehículos de la cuenta. */
    maintenance(): Promise<MaintenanceItem[]>;
    saveMaintenance(item: MaintenanceItem): Promise<MaintenanceItem>;
    removeMaintenance(id: string): Promise<void>;
  };
  push: {
    registerToken(token: string, platform: 'ios' | 'android'): Promise<void>;
  };
}

export type ApiErrorCode = 'unauthorized' | 'network' | 'not_found' | 'rejected' | 'unknown';

export class ApiError extends Error {
  constructor(
    message: string,
    public code: ApiErrorCode = 'unknown',
  ) {
    super(message);
  }
}
