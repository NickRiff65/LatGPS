/**
 * Versión web de `react-native-maps` (que no funciona en navegador). Metro la usa en lugar del
 * paquete real solo al compilar para web (ver metro.config.js); iOS y Android no la tocan.
 *
 * Dibuja un mapa de teselas (OpenStreetMap, Esri satelital) con proyección web-mercator y
 * las mismas piezas que usa la app: MapView, Polygon, Polyline, Circle y Marker. Se puede arrastrar,
 * hacer zoom con la rueda o los botones, y tocar figuras. Es para revisar la app en el computador,
 * no para producción.
 */
import {
  Component,
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

type LatLng = { latitude: number; longitude: number };
type Region = LatLng & { latitudeDelta: number; longitudeDelta: number };
type Camera = { center: LatLng; zoom: number };
type Point = { x: number; y: number };
type Padding = { top: number; right: number; bottom: number; left: number };
type PressEvent = { nativeEvent: { coordinate: LatLng } };

export type MapStyleElement = Record<string, unknown>;
export const PROVIDER_DEFAULT = undefined;
export const PROVIDER_GOOGLE = 'google';

const TILE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;

/* ---------- Proyección web-mercator ---------- */

const worldPx = (zoom: number) => TILE * 2 ** zoom;
function toWorld(lat: number, lng: number, zoom: number): Point {
  const w = worldPx(zoom);
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * w, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * w };
}
function fromWorld(x: number, y: number, zoom: number): LatLng {
  const w = worldPx(zoom);
  const n = Math.PI - (2 * Math.PI * y) / w;
  return { latitude: (180 / Math.PI) * Math.atan(Math.sinh(n)), longitude: (x / w) * 360 - 180 };
}
const zoomForDelta = (lngDelta: number, width: number) => Math.log2((360 * (width / TILE)) / lngDelta);

/* ---------- Contexto para las figuras ---------- */

type Projection = {
  project: (c: LatLng) => Point;
  metersPerPx: (lat: number) => number;
};
const MapContext = createContext<Projection | null>(null);
const useProjection = () => useContext(MapContext);

const fullSvg: CSSProperties = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' };
const hitStyle = (tappable: boolean): CSSProperties => (tappable ? { pointerEvents: 'visiblePainted', cursor: 'pointer' } : { pointerEvents: 'none' });

type ShapeProps = {
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  tappable?: boolean;
  onPress?: () => void;
  zIndex?: number;
};

const layer = (zIndex = 0): CSSProperties => ({ ...fullSvg, zIndex });

export function Polygon({ coordinates, fillColor, strokeColor, strokeWidth = 1, tappable, onPress, zIndex }: ShapeProps & { coordinates: LatLng[] }) {
  const p = useProjection();
  if (!p || coordinates.length < 3) return null;
  const pts = coordinates.map((c) => p.project(c)).map((q) => `${q.x},${q.y}`).join(' ');
  return (
    <svg style={layer(zIndex)}>
      <polygon
        points={pts}
        fill={fillColor ?? 'none'}
        stroke={strokeWidth ? (strokeColor ?? '#000') : 'none'}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        style={hitStyle(!!(tappable && onPress))}
        data-hit={tappable && onPress ? true : undefined}
        onClick={tappable ? onPress : undefined}
      />
    </svg>
  );
}

export function Polyline({ coordinates, strokeColor = '#000', strokeWidth = 1, zIndex, onPress, tappable }: ShapeProps & { coordinates: LatLng[]; lineDashPattern?: number[] }) {
  const p = useProjection();
  if (!p || coordinates.length < 2) return null;
  const pts = coordinates.map((c) => p.project(c)).map((q) => `${q.x},${q.y}`).join(' ');
  return (
    <svg style={layer(zIndex)}>
      <polyline points={pts} fill="none" stroke={strokeColor} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" style={hitStyle(!!(tappable && onPress))} onClick={onPress} />
    </svg>
  );
}

export function Circle({ center, radius, fillColor, strokeColor, strokeWidth = 1, zIndex }: ShapeProps & { center: LatLng; radius: number }) {
  const p = useProjection();
  if (!p) return null;
  const c = p.project(center);
  return (
    <svg style={layer(zIndex)}>
      <circle cx={c.x} cy={c.y} r={radius / p.metersPerPx(center.latitude)} fill={fillColor ?? 'none'} stroke={strokeWidth ? (strokeColor ?? '#000') : 'none'} strokeWidth={strokeWidth} />
    </svg>
  );
}

/** Marcador: sus hijos (o un pin rojo) anclados al punto, con la base abajo. */
export function Marker({
  coordinate,
  children,
  pinColor = '#CA181A',
  onPress,
  accessibilityLabel,
}: {
  coordinate: LatLng;
  children?: ReactNode;
  pinColor?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  draggable?: boolean;
  onDragEnd?: (e: PressEvent) => void;
  anchor?: Point;
  tracksViewChanges?: boolean;
  zIndex?: number;
}) {
  const p = useProjection();
  if (!p) return null;
  const q = p.project(coordinate);
  return (
    <div
      role={onPress ? 'button' : undefined}
      data-hit={onPress ? true : undefined}
      aria-label={accessibilityLabel}
      onClick={onPress}
      style={{ position: 'absolute', left: q.x, top: q.y, transform: 'translate(-50%, -100%)', zIndex: 500, pointerEvents: 'auto', cursor: onPress ? 'pointer' : 'default' }}
    >
      {children ?? (
        <svg width={28} height={38} viewBox="0 0 28 38">
          <path d="M14 0C6.3 0 0 6.2 0 13.9 0 24.3 14 38 14 38s14-13.7 14-24.1C28 6.2 21.7 0 14 0z" fill={pinColor} stroke="#fff" strokeWidth={2} />
          <circle cx={14} cy={14} r={5} fill="#fff" />
        </svg>
      )}
    </div>
  );
}

/* ---------- MapView ---------- */

type MapType = 'standard' | 'satellite' | 'hybrid' | 'mutedStandard' | 'terrain' | 'none';

type Props = {
  style?: StyleProp<ViewStyle>;
  initialRegion?: Region;
  children?: ReactNode;
  mapType?: MapType;
  userInterfaceStyle?: 'light' | 'dark';
  onPress?: (e: PressEvent) => void;
  onRegionChangeComplete?: (r: Region) => void;
  onLayout?: (e: { nativeEvent: { layout: { x: number; y: number; width: number; height: number } } }) => void;
  onMapLoaded?: () => void;
  onMapReady?: () => void;
  /** El usuario arrastra el mapa con el dedo o el mouse. */
  onPanDrag?: () => void;
  /** Botones + / − (por defecto visibles; la navegación los oculta). */
  zoomControlEnabled?: boolean;
  accessibilityLabel?: string;
  // Props nativas que en web no hacen nada.
  provider?: string;
  customMapStyle?: MapStyleElement[];
  showsTraffic?: boolean;
  showsUserLocation?: boolean;
  showsMyLocationButton?: boolean;
  showsCompass?: boolean;
  showsPointsOfInterests?: boolean;
  toolbarEnabled?: boolean;
  mapPadding?: Padding;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  rotateEnabled?: boolean;
  pitchEnabled?: boolean;
};

type State = { lat: number; lng: number; zoom: number; width: number; height: number };

function tileUrl(type: MapType | undefined, z: number, x: number, y: number) {
  if (type === 'satellite' || type === 'hybrid') {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

/**
 * OpenStreetMap un poco más suave, pero con las calles reconocibles: si se apaga
 * demasiado, la ruta se ve flotando sobre el terreno en vez de ir por el camino.
 * En oscuro se invierte el mapa.
 */
const TILE_FILTER = {
  light: 'saturate(0.85) contrast(1.06) brightness(1.02)',
  dark: 'invert(1) hue-rotate(180deg) saturate(0.55) brightness(0.9) contrast(1.05)',
};

export default class MapView extends Component<Props, State> {
  private el: HTMLDivElement | null = null;
  private resize?: ResizeObserver;
  private anim = 0;
  /** La app ya movió la cámara (no hay que reajustar el zoom de initialRegion al medir). */
  private cameraMoved = false;
  private drag?: { x: number; y: number; lat: number; lng: number; moved: boolean };
  private settleTimer?: ReturnType<typeof setTimeout>;

  constructor(props: Props) {
    super(props);
    const r = props.initialRegion ?? { latitude: -36.81, longitude: -73.07, latitudeDelta: 0.12, longitudeDelta: 0.12 };
    this.state = { lat: r.latitude, lng: r.longitude, zoom: zoomForDelta(r.longitudeDelta, 390), width: 0, height: 0 };
  }

  componentDidMount() {
    if (!this.el) return;
    this.el.addEventListener('wheel', this.onWheel, { passive: false });
    this.resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      const first = !this.state.width;
      // Primera medida: ajusta el zoom para que entre el delta de initialRegion en el ancho real.
      const zoom = first && !this.cameraMoved && this.props.initialRegion ? zoomForDelta(this.props.initialRegion.longitudeDelta, width) : this.state.zoom;
      this.setState({ width, height, zoom }, () => {
        this.props.onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
        this.emitRegion();
        if (first) {
          this.props.onMapReady?.();
          this.props.onMapLoaded?.();
        }
      });
    });
    this.resize.observe(this.el);
  }

  componentWillUnmount() {
    this.el?.removeEventListener('wheel', this.onWheel);
    this.resize?.disconnect();
    cancelAnimationFrame(this.anim);
    if (this.settleTimer) clearTimeout(this.settleTimer);
  }

  /* --- API que usa la app --- */

  animateCamera(camera: Partial<Camera>, opts?: { duration?: number }) {
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.zoom ?? this.state.zoom));
    let lat = camera.center?.latitude ?? this.state.lat;
    let lng = camera.center?.longitude ?? this.state.lng;
    // Como en nativo: con mapPadding, el centro pedido queda en el medio del área libre, no de la vista.
    const pad = this.props.mapPadding;
    if (camera.center && pad) {
      const p = toWorld(lat, lng, zoom);
      const c = fromWorld(p.x - (pad.left - pad.right) / 2, p.y - (pad.top - pad.bottom) / 2, zoom);
      lat = c.latitude;
      lng = c.longitude;
    }
    this.animateTo({ lat, lng, zoom }, opts?.duration ?? 500);
  }

  animateToRegion(r: Region, duration = 500) {
    this.animateTo({ lat: r.latitude, lng: r.longitude, zoom: zoomForDelta(r.longitudeDelta, this.state.width || 390) }, duration);
  }

  fitToCoordinates(coords: LatLng[], opts?: { edgePadding?: Padding; animated?: boolean }) {
    if (!coords.length || !this.state.width) return;
    const pad = opts?.edgePadding ?? { top: 40, right: 40, bottom: 40, left: 40 };
    const pts = coords.map((c) => toWorld(c.latitude, c.longitude, 0));
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const availW = Math.max(40, this.state.width - pad.left - pad.right);
    const availH = Math.max(40, this.state.height - pad.top - pad.bottom);
    const zoom = Math.max(MIN_ZOOM, Math.min(16, Math.log2(Math.min(availW / Math.max(maxX - minX, 1e-9), availH / Math.max(maxY - minY, 1e-9)))));
    const s = 2 ** zoom;
    // Centro del área libre, corrido por la diferencia de márgenes.
    const cx = ((minX + maxX) / 2) * s - (pad.left - pad.right) / 2;
    const cy = ((minY + maxY) / 2) * s - (pad.top - pad.bottom) / 2;
    const c = fromWorld(cx, cy, zoom);
    this.animateTo({ lat: c.latitude, lng: c.longitude, zoom }, opts?.animated === false ? 0 : 500);
  }

  pointForCoordinate(c: LatLng): Promise<Point> {
    return Promise.resolve(this.project(c));
  }

  getCamera(): Promise<Camera & { heading: number; pitch: number }> {
    return Promise.resolve({ center: { latitude: this.state.lat, longitude: this.state.lng }, zoom: this.state.zoom, heading: 0, pitch: 0 });
  }

  takeSnapshot(): Promise<string> {
    return Promise.reject(new Error('takeSnapshot no está disponible en web'));
  }

  /* --- Interno --- */

  private project = (c: LatLng): Point => {
    const { lat, lng, zoom, width, height } = this.state;
    const center = toWorld(lat, lng, zoom);
    const p = toWorld(c.latitude, c.longitude, zoom);
    return { x: p.x - center.x + width / 2, y: p.y - center.y + height / 2 };
  };

  private unproject(x: number, y: number): LatLng {
    const { lat, lng, zoom, width, height } = this.state;
    const center = toWorld(lat, lng, zoom);
    return fromWorld(center.x + x - width / 2, center.y + y - height / 2, zoom);
  }

  private metersPerPx = (lat: number) => (Math.cos((lat * Math.PI) / 180) * 2 * Math.PI * 6_378_137) / worldPx(this.state.zoom);

  private region(): Region {
    const { width, height } = this.state;
    const tl = this.unproject(0, 0);
    const br = this.unproject(width, height);
    return { latitude: this.state.lat, longitude: this.state.lng, latitudeDelta: Math.abs(tl.latitude - br.latitude), longitudeDelta: Math.abs(br.longitude - tl.longitude) };
  }

  private emitRegion() {
    if (this.state.width) this.props.onRegionChangeComplete?.(this.region());
  }

  /** Avisa el cambio de región cuando el gesto termina (como en nativo). */
  private settle() {
    if (this.settleTimer) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => this.emitRegion(), 150);
  }

  private animateTo(to: { lat: number; lng: number; zoom: number }, duration: number) {
    this.cameraMoved = true;
    cancelAnimationFrame(this.anim);
    const from = { lat: this.state.lat, lng: this.state.lng, zoom: this.state.zoom };
    if (duration <= 0) return this.setState(to, () => this.emitRegion());
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      // El último cuadro avisa la región ya aplicada (si no, la app calculaba el tamaño con el zoom anterior).
      this.setState(
        { lat: from.lat + (to.lat - from.lat) * e, lng: from.lng + (to.lng - from.lng) * e, zoom: from.zoom + (to.zoom - from.zoom) * e },
        t < 1 ? undefined : () => this.emitRegion(),
      );
      if (t < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  /** Zoom alrededor de un punto de la pantalla (el que queda bajo el cursor no se mueve). */
  private zoomAt(x: number, y: number, nextZoom: number) {
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    const anchor = this.unproject(x, y);
    const a = toWorld(anchor.latitude, anchor.longitude, zoom);
    const c = fromWorld(a.x - (x - this.state.width / 2), a.y - (y - this.state.height / 2), zoom);
    this.setState({ zoom, lat: c.latitude, lng: c.longitude }, () => this.settle());
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    cancelAnimationFrame(this.anim);
    const rect = this.el!.getBoundingClientRect();
    this.zoomAt(e.clientX - rect.left, e.clientY - rect.top, this.state.zoom - e.deltaY * 0.0025);
  };

  private onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Un toque sobre una figura o marcador tocable es de ellos, no un arrastre del mapa.
    if ((e.target as Element).closest?.("[data-hit]")) return;
    cancelAnimationFrame(this.anim);
    this.drag = { x: e.clientX, y: e.clientY, lat: this.state.lat, lng: this.state.lng, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  private onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = this.drag;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) this.props.onPanDrag?.();
    d.moved = true;
    const start = toWorld(d.lat, d.lng, this.state.zoom);
    const c = fromWorld(start.x - dx, start.y - dy, this.state.zoom);
    this.setState({ lat: c.latitude, lng: c.longitude });
  };

  private onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = this.drag;
    this.drag = undefined;
    if (!d) return;
    if (d.moved) return this.settle();
    const rect = e.currentTarget.getBoundingClientRect();
    this.props.onPress?.({ nativeEvent: { coordinate: this.unproject(e.clientX - rect.left, e.clientY - rect.top) } });
  };

  private tiles() {
    const { zoom, width, height, lat, lng } = this.state;
    if (!width) return null;
    const z = Math.max(0, Math.min(MAX_ZOOM, Math.floor(zoom)));
    const scale = 2 ** (zoom - z);
    const size = TILE * scale;
    const center = toWorld(lat, lng, z);
    const left = center.x * scale - width / 2;
    const top = center.y * scale - height / 2;
    const n = 2 ** z;
    const dark = this.props.userInterfaceStyle === 'dark';
    const satellite = this.props.mapType === 'satellite' || this.props.mapType === 'hybrid';
    const out: ReactNode[] = [];
    for (let tx = Math.floor(left / size); tx <= Math.floor((left + width) / size); tx++) {
      for (let ty = Math.floor(top / size); ty <= Math.floor((top + height) / size); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        out.push(
          <img
            key={`${z}/${tx}/${ty}`}
            src={tileUrl(this.props.mapType, z, wx, ty)}
            alt=""
            draggable={false}
            style={{ position: 'absolute', left: tx * size - left, top: ty * size - top, width: size + 0.5, height: size + 0.5, userSelect: 'none', pointerEvents: 'none', filter: satellite ? undefined : TILE_FILTER[dark ? 'dark' : 'light'] }}
          />,
        );
      }
    }
    return out;
  }

  render() {
    const dark = this.props.userInterfaceStyle === 'dark';
    const satellite = this.props.mapType === 'satellite' || this.props.mapType === 'hybrid';
    const projection: Projection = { project: this.project, metersPerPx: this.metersPerPx };
    const btn: CSSProperties = {
      width: 32,
      height: 32,
      border: 'none',
      borderRadius: 8,
      background: dark ? '#2A2A28' : '#FFFFFF',
      color: dark ? '#FFF' : '#1D1D1B',
      fontSize: 18,
      cursor: 'pointer',
      boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
    };
    return (
      <View style={[{ overflow: 'hidden', backgroundColor: dark ? '#1D1D1B' : '#EDEDEB' }, this.props.style]} accessibilityLabel={this.props.accessibilityLabel}>
        <div
          ref={(el) => {
            this.el = el;
          }}
          onPointerDown={this.onPointerDown}
          onPointerMove={this.onPointerMove}
          onPointerUp={this.onPointerUp}
          style={{ position: 'absolute', inset: 0, cursor: this.drag?.moved ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none' }}
        >
          {this.tiles()}
          <MapContext.Provider value={this.state.width ? projection : null}>
            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{this.props.children}</div>
          </MapContext.Provider>
          <div style={{ position: 'absolute', left: 8, bottom: 4, fontSize: 10, color: dark || satellite ? '#ddd' : '#555', pointerEvents: 'none', fontFamily: 'sans-serif' }}>
            {satellite ? '© Esri' : '© OpenStreetMap'}
          </div>
          {this.props.zoomControlEnabled !== false && (
          <div style={{ position: 'absolute', left: 8, top: '45%', display: 'flex', flexDirection: 'column', gap: 6 }} onPointerDown={(e) => e.stopPropagation()}>
            <button type="button" aria-label="Acercar" style={btn} onClick={() => this.zoomAt(this.state.width / 2, this.state.height / 2, this.state.zoom + 1)}>
              +
            </button>
            <button type="button" aria-label="Alejar" style={btn} onClick={() => this.zoomAt(this.state.width / 2, this.state.height / 2, this.state.zoom - 1)}>
              −
            </button>
          </div>
          )}
        </div>
      </View>
    );
  }
}
