/** Un auto en el widget. */
export type WidgetCar = {
  /** Alias o patente formateada ("Auto de la familia"). */
  name: string;
  /** Patente formateada ("AB·CD·12"). */
  plate: string;
  state: 'moving' | 'stopped' | 'offline' | 'alert' | 'none';
  /** "En movimiento · 62 km/h", "Detenido · 2 h", "Sin señal · hace 3 h". */
  label: string;
  /** Última dirección conocida. */
  address: string;
  /** Hora del último reporte ("14:32"). */
  time: string;
  /** Imagen del mini mapa con el auto al centro (`file://` en la carpeta del widget), si hay. */
  map?: string;
};

/**
 * Datos del widget "Mi vehículo" (los manda la app con `updateSnapshot`): todos los autos (sin remolques ni
 * GPS portátiles) y cuál se muestra. Tocar el widget pasa al siguiente sin abrir la app.
 */
export type VehicleWidgetProps = {
  cars: WidgetCar[];
  index: number;
};

/** Datos de la Live Activity de navegación (pantalla bloqueada y Dynamic Island). */
export type NavActivityProps = {
  /** Próxima maniobra: "Gira a la derecha en Av. Paicaví". */
  instruction: string;
  /** Distancia a la maniobra: "300 m". */
  stepDistance: string;
  /** Destino: "Casa". */
  destination: string;
  /** Llegada estimada: "14:52". */
  eta: string;
  /** Lo que falta: "12 min · 6,4 km". */
  remaining: string;
  /** 0–1 del viaje recorrido. */
  progress: number;
};
