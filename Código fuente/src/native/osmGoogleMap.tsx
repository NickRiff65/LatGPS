/**
 * Mapa de Android sin la clave de Google Maps.
 * El MapView de Google, con una clave que no corresponde a esta firma, queda en blanco y no dibuja calles.
 * OpenStreetMap además rechaza al cliente de Android si no se identifica. Estas teselas salen con
 * User-Agent LATGPS, la misma proyección que en el computador.
 */
import { Component, createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { makeMutable, runOnJS, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle as SvgCircle, Polygon as SvgPolygon, Polyline as SvgPolyline } from 'react-native-svg';

type LatLng = { latitude: number; longitude: number };
type Region = LatLng & { latitudeDelta: number; longitudeDelta: number };
type Camera = { center?: LatLng; zoom?: number };
type Point = { x: number; y: number };
type Padding = { top: number; right: number; bottom: number; left: number };
type PressEvent = { nativeEvent: { coordinate: LatLng } };
type MapType = 'standard' | 'satellite' | 'hybrid' | 'mutedStandard' | 'terrain' | 'none';

export type MapStyleElement = { featureType?: string; elementType?: string; stylers: object[] };
export const PROVIDER_DEFAULT = undefined;
export const PROVIDER_GOOGLE = 'google';

const TILE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;
const UA = 'LATGPS/1.0 (Android; com.latgps.app)';
const OSM = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const SAT = (z: number, x: number, y: number) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;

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
const zoomForDelta = (lngDelta: number, width: number) => Math.log2((360 * (width / TILE)) / Math.max(lngDelta, 1e-9));
const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

type Projection = {
  project: (c: LatLng) => Point;
  metersPerPx: (lat: number) => number;
  coordinateFromPage: (pageX: number, pageY: number) => LatLng;
};
const MapContext = createContext<Projection | null>(null);
const useProjection = () => useContext(MapContext);

type ShapeProps = {
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  tappable?: boolean;
  onPress?: () => void;
  zIndex?: number;
};

export function Polygon({
  coordinates,
  fillColor,
  strokeColor,
  strokeWidth = 1,
  tappable,
  onPress,
  zIndex,
}: ShapeProps & { coordinates: LatLng[] }) {
  const p = useProjection();
  if (!p || coordinates.length < 3) return null;
  const pts = coordinates.map((c) => p.project(c)).map((q) => `${q.x},${q.y}`).join(' ');
  const hit = !!(tappable && onPress);
  return (
    <Svg style={[StyleSheet.absoluteFill, { zIndex }]} pointerEvents={hit ? 'box-none' : 'none'}>
      <SvgPolygon
        points={pts}
        fill={fillColor ?? 'none'}
        stroke={strokeWidth ? (strokeColor ?? '#000') : 'none'}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        onPress={hit ? onPress : undefined}
      />
    </Svg>
  );
}

export function Polyline({
  coordinates,
  strokeColor = '#000',
  strokeWidth = 1,
  zIndex,
  onPress,
  tappable,
  lineCap = 'round',
  lineJoin = 'round',
}: ShapeProps & { coordinates: LatLng[]; lineCap?: 'round' | 'butt' | 'square'; lineJoin?: 'round' | 'miter' | 'bevel'; lineDashPattern?: number[] }) {
  const p = useProjection();
  if (!p || coordinates.length < 2) return null;
  const pts = coordinates.map((c) => p.project(c)).map((q) => `${q.x},${q.y}`).join(' ');
  const hit = !!(tappable && onPress);
  return (
    <Svg style={[StyleSheet.absoluteFill, { zIndex }]} pointerEvents={hit ? 'box-none' : 'none'}>
      <SvgPolyline
        points={pts}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap={lineCap}
        strokeLinejoin={lineJoin}
        onPress={hit ? onPress : undefined}
      />
    </Svg>
  );
}

export function Circle({
  center,
  radius,
  fillColor,
  strokeColor,
  strokeWidth = 1,
  zIndex,
}: ShapeProps & { center: LatLng; radius: number }) {
  const p = useProjection();
  if (!p) return null;
  const c = p.project(center);
  return (
    <Svg style={[StyleSheet.absoluteFill, { zIndex }]} pointerEvents="none">
      <SvgCircle
        cx={c.x}
        cy={c.y}
        r={radius / p.metersPerPx(center.latitude)}
        fill={fillColor ?? 'none'}
        stroke={strokeWidth ? (strokeColor ?? '#000') : 'none'}
        strokeWidth={strokeWidth}
      />
    </Svg>
  );
}

export function Marker({
  coordinate,
  children,
  pinColor = '#CA181A',
  onPress,
  accessibilityLabel,
  draggable,
  onDragEnd,
  anchor = { x: 0.5, y: 1 },
  zIndex = 500,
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
  const proj = useRef(p);
  proj.current = p;
  const [size, setSize] = useState({ w: 28, h: 40 });
  const [dragAt, setDragAt] = useState<LatLng | null>(null);
  const moved = useRef(false);
  const dragAtRef = useRef<LatLng | null>(null);
  const press = useRef(onPress);
  const dragEnd = useRef(onDragEnd);
  press.current = onPress;
  dragEnd.current = onDragEnd;
  const gesture = useMemo(() => {
    const tap = Gesture.Tap()
      .runOnJS(true)
      .onEnd(() => {
        if (!moved.current) press.current?.();
      });
    if (!draggable) return tap;
    const drag = Gesture.Pan()
      .runOnJS(true)
      .onBegin(() => {
        moved.current = false;
      })
      .onUpdate((e) => {
        const here = proj.current?.coordinateFromPage(e.absoluteX, e.absoluteY);
        if (!here) return;
        moved.current = true;
        dragAtRef.current = here;
        setDragAt(here);
      })
      .onEnd(() => {
        const at = dragAtRef.current;
        if (moved.current && at) dragEnd.current?.({ nativeEvent: { coordinate: at } });
        else press.current?.();
        moved.current = false;
        dragAtRef.current = null;
        setDragAt(null);
      });
    return Gesture.Exclusive(drag, tap);
  }, [draggable]);
  if (!p) return null;
  const q = p.project(dragAt ?? coordinate);
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessibilityLabel={accessibilityLabel}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width !== size.w || height !== size.h) setSize({ w: width, h: height });
        }}
        style={{ position: 'absolute', left: q.x - size.w * anchor.x, top: q.y - size.h * anchor.y, zIndex }}
      >
        {children ?? <View style={[styles.pin, { backgroundColor: pinColor }]} />}
      </View>
    </GestureDetector>
  );
}

/** La capa se mueve en el hilo de la interfaz: sirve en todos los Android, también con la arquitectura nueva. */
function DragLayer({ x, y, children }: { x: SharedValue<number>; y: SharedValue<number>; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="box-none" collapsable={false}>
      {children}
    </Animated.View>
  );
}

type Props = {
  style?: StyleProp<ViewStyle>;
  initialRegion?: Region;
  children?: ReactNode;
  mapType?: MapType;
  userInterfaceStyle?: 'light' | 'dark';
  onPress?: (e: PressEvent) => void;
  onRegionChangeComplete?: (r: Region) => void;
  onLayout?: (e: LayoutChangeEvent) => void;
  onMapLoaded?: () => void;
  onMapReady?: () => void;
  onPanDrag?: () => void;
  zoomControlEnabled?: boolean;
  accessibilityLabel?: string;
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
type Pinch = { zoom: number; anchor: LatLng };

export default class MapView extends Component<Props, State> {
  private root: View | null = null;
  private origin = { x: 0, y: 0 };
  private cameraMoved = false;
  private queuedFit?: () => void;
  private dragX = makeMutable(0);
  private dragY = makeMutable(0);
  private lastZoomAt = 0;
  private pendingZoom?: { anchor: LatLng; x: number; y: number; zoom: number };
  private pinch?: Pinch;
  private swallowPan = false;
  private ready = false;
  private anim = 0;
  private readonly mapGesture;

  constructor(props: Props) {
    super(props);
    const r = props.initialRegion ?? { latitude: -36.81, longitude: -73.07, latitudeDelta: 0.12, longitudeDelta: 0.12 };
    this.state = { lat: r.latitude, lng: r.longitude, zoom: zoomForDelta(r.longitudeDelta, 390), width: 0, height: 0 };
    const dragX = this.dragX;
    const dragY = this.dragY;
    const told = makeMutable(0);
    const stopAnim = () => cancelAnimationFrame(this.anim);
    const beginPan = () => this.beginPan();
    const endPan = (dx: number, dy: number, x: number, y: number) => this.endPan(dx, dy, x, y);
    const pinchStart = (x: number, y: number) => this.pinchStart(x, y);
    const pinchMove = (scale: number, x: number, y: number) => this.pinchMove(scale, x, y);
    const pinchEnd = () => this.pinchEnd();
    const pan = Gesture.Pan()
      .maxPointers(1)
      .minDistance(2)
      .onBegin(() => {
        'worklet';
        told.value = 0;
        runOnJS(stopAnim)();
      })
      .onUpdate((e) => {
        'worklet';
        dragX.value = e.translationX;
        dragY.value = e.translationY;
        if (told.value === 0 && (Math.abs(e.translationX) > 6 || Math.abs(e.translationY) > 6)) {
          told.value = 1;
          runOnJS(beginPan)();
        }
      })
      .onEnd((e) => {
        'worklet';
        runOnJS(endPan)(e.translationX, e.translationY, e.x, e.y);
      })
      .onFinalize((e) => {
        'worklet';
        if (e.state !== 5) {
          dragX.value = 0;
          dragY.value = 0;
        }
      });
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onBegin((e) => pinchStart(e.focalX, e.focalY))
      .onUpdate((e) => pinchMove(e.scale, e.focalX, e.focalY))
      .onEnd(() => pinchEnd());
    this.mapGesture = Gesture.Simultaneous(pinch, pan);
  }

  componentWillUnmount() {
    cancelAnimationFrame(this.anim);
  }

  animateCamera(camera: Camera, opts?: { duration?: number }) {
    const zoom = clampZoom(camera.zoom ?? this.state.zoom);
    let lat = camera.center?.latitude ?? this.state.lat;
    let lng = camera.center?.longitude ?? this.state.lng;
    const pad = this.props.mapPadding;
    if (camera.center && pad) {
      const p = toWorld(lat, lng, zoom);
      const c = fromWorld(p.x - (pad.left - pad.right) / 2, p.y - (pad.top - pad.bottom) / 2, zoom);
      lat = c.latitude;
      lng = c.longitude;
    }
    this.animateTo(lat, lng, zoom, opts?.duration ?? 500);
  }

  animateToRegion(r: Region, duration = 500) {
    this.animateTo(r.latitude, r.longitude, zoomForDelta(r.longitudeDelta, this.state.width || 390), duration);
  }

  fitToCoordinates(coords: LatLng[], opts?: { edgePadding?: Padding; animated?: boolean }) {
    if (!coords.length) return;
    if (!this.state.width) {
      this.queuedFit = () => this.fitToCoordinates(coords, opts);
      return;
    }
    const pad = opts?.edgePadding ?? { top: 40, right: 40, bottom: 40, left: 40 };
    const pts = coords.map((c) => toWorld(c.latitude, c.longitude, 0));
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const availW = Math.max(40, this.state.width - pad.left - pad.right);
    const availH = Math.max(40, this.state.height - pad.top - pad.bottom);
    const zoom = clampZoom(Math.min(16, Math.log2(Math.min(availW / Math.max(maxX - minX, 1e-9), availH / Math.max(maxY - minY, 1e-9)))));
    const s = 2 ** zoom;
    const c = fromWorld(((minX + maxX) / 2) * s - (pad.left - pad.right) / 2, ((minY + maxY) / 2) * s - (pad.top - pad.bottom) / 2, zoom);
    this.animateTo(c.latitude, c.longitude, zoom, opts?.animated === false ? 0 : 500);
  }

  pointForCoordinate(c: LatLng): Promise<Point> {
    return Promise.resolve(this.project(c));
  }

  getCamera() {
    return Promise.resolve({
      center: { latitude: this.state.lat, longitude: this.state.lng },
      zoom: this.state.zoom,
      heading: 0,
      pitch: 0,
    });
  }

  getMapBoundaries() {
    const ne = this.unproject(this.state.width, 0);
    const sw = this.unproject(0, this.state.height);
    return Promise.resolve({
      northEast: { latitude: ne.latitude, longitude: ne.longitude },
      southWest: { latitude: sw.latitude, longitude: sw.longitude },
    });
  }

  takeSnapshot(): Promise<string> {
    return Promise.reject(new Error('snapshot'));
  }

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

  private coordinateFromPage = (pageX: number, pageY: number) => this.unproject(pageX - this.origin.x, pageY - this.origin.y);

  private region(): Region {
    const tl = this.unproject(0, 0);
    const br = this.unproject(this.state.width, this.state.height);
    return {
      latitude: this.state.lat,
      longitude: this.state.lng,
      latitudeDelta: Math.abs(tl.latitude - br.latitude),
      longitudeDelta: Math.abs(br.longitude - tl.longitude),
    };
  }

  private emitRegion = () => {
    if (this.state.width) this.props.onRegionChangeComplete?.(this.region());
  };

  private animateTo(lat: number, lng: number, zoom: number, duration: number) {
    this.cameraMoved = true;
    cancelAnimationFrame(this.anim);
    this.clearDrag();
    const from = { lat: this.state.lat, lng: this.state.lng, zoom: this.state.zoom };
    if (duration <= 0) {
      this.setState({ lat, lng, zoom }, this.emitRegion);
      return;
    }
    const start = Date.now();
    let last = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const now = Date.now();
      // Un cuadro de cada dos: cada uno redibuja vehículos y teselas.
      if (t < 1 && now - last < 32) {
        this.anim = requestAnimationFrame(step);
        return;
      }
      last = now;
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      this.setState(
        { lat: from.lat + (lat - from.lat) * e, lng: from.lng + (lng - from.lng) * e, zoom: from.zoom + (zoom - from.zoom) * e },
        t < 1 ? undefined : this.emitRegion,
      );
      if (t < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  private clearDrag() {
    this.dragX.value = 0;
    this.dragY.value = 0;
  }

  private shifted(dx: number, dy: number) {
    const { lat, lng, zoom } = this.state;
    const start = toWorld(lat, lng, zoom);
    return fromWorld(start.x - dx, start.y - dy, zoom);
  }

  private zoomAround(anchor: LatLng, x: number, y: number, zoom: number, done?: () => void) {
    const z = clampZoom(zoom);
    const a = toWorld(anchor.latitude, anchor.longitude, z);
    const c = fromWorld(a.x - (x - this.state.width / 2), a.y - (y - this.state.height / 2), z);
    this.cameraMoved = true;
    this.setState({ zoom: z, lat: c.latitude, lng: c.longitude }, done);
  }

  private beginPan() {
    this.props.onPanDrag?.();
  }

  private endPan(dx: number, dy: number, x: number, y: number) {
    this.clearDrag();
    if (this.swallowPan) {
      this.swallowPan = false;
      return;
    }
    if (Math.hypot(dx, dy) < 6) {
      this.props.onPress?.({ nativeEvent: { coordinate: this.unproject(x, y) } });
      return;
    }
    const c = this.shifted(dx, dy);
    this.cameraMoved = true;
    this.setState({ lat: c.latitude, lng: c.longitude }, this.emitRegion);
  }

  private pinchStart(x: number, y: number) {
    this.swallowPan = true;
    cancelAnimationFrame(this.anim);
    const dx = this.dragX.value;
    const dy = this.dragY.value;
    this.clearDrag();
    const base = dx || dy ? this.shifted(dx, dy) : { latitude: this.state.lat, longitude: this.state.lng };
    if (dx || dy) this.setState({ lat: base.latitude, lng: base.longitude });
    const { zoom, width, height } = this.state;
    const center = toWorld(base.latitude, base.longitude, zoom);
    this.pinch = {
      zoom,
      anchor: fromWorld(center.x + x - width / 2, center.y + y - height / 2, zoom),
    };
  }

  private pinchMove(scale: number, x: number, y: number) {
    const pinch = this.pinch;
    if (!pinch || scale <= 0) return;
    const zoom = pinch.zoom + Math.log2(scale);
    const now = Date.now();
    if (now - this.lastZoomAt < 48) {
      this.pendingZoom = { anchor: pinch.anchor, x, y, zoom };
      return;
    }
    this.lastZoomAt = now;
    this.pendingZoom = undefined;
    this.zoomAround(pinch.anchor, x, y, zoom);
  }

  private pinchEnd() {
    const pending = this.pendingZoom;
    this.pendingZoom = undefined;
    this.pinch = undefined;
    if (pending) this.zoomAround(pending.anchor, pending.x, pending.y, pending.zoom, this.emitRegion);
    else this.emitRegion();
  }

  private onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    this.props.onLayout?.(e);
    this.root?.measureInWindow((x, y) => {
      this.origin = { x, y };
    });
    if (!width || !height) return;
    const first = !this.state.width;
    const zoom = first && !this.cameraMoved && this.props.initialRegion ? zoomForDelta(this.props.initialRegion.longitudeDelta, width) : this.state.zoom;
    this.setState({ width, height, zoom }, () => {
      this.emitRegion();
      if (this.queuedFit) {
        const fit = this.queuedFit;
        this.queuedFit = undefined;
        fit();
      }
      if (first && !this.ready) {
        this.ready = true;
        this.props.onMapReady?.();
        this.props.onMapLoaded?.();
      }
    });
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
    const satellite = this.props.mapType === 'satellite' || this.props.mapType === 'hybrid';
    const url = satellite ? SAT : OSM;
    const out: ReactNode[] = [];
    for (let tx = Math.floor(left / size); tx <= Math.floor((left + width) / size); tx++) {
      for (let ty = Math.floor(top / size); ty <= Math.floor((top + height) / size); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        out.push(
          <Image
            key={`${z}/${tx}/${ty}`}
            source={{ uri: url(z, wx, ty), headers: { 'User-Agent': UA } }}
            fadeDuration={0}
            style={{ position: 'absolute', left: tx * size - left, top: ty * size - top, width: size + 0.5, height: size + 0.5 }}
          />,
        );
      }
    }
    return out;
  }

  render() {
    const satellite = this.props.mapType === 'satellite' || this.props.mapType === 'hybrid';
    const projection: Projection = {
      project: this.project,
      metersPerPx: this.metersPerPx,
      coordinateFromPage: this.coordinateFromPage,
    };
    return (
      <GestureDetector gesture={this.mapGesture}>
        <View
          ref={(v) => {
            this.root = v;
          }}
          style={[styles.map, this.props.style]}
          accessibilityLabel={this.props.accessibilityLabel}
          onLayout={this.onLayout}
        >
          <DragLayer x={this.dragX} y={this.dragY}>
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              {this.tiles()}
            </View>
            <MapContext.Provider value={this.state.width ? projection : null}>
              <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
                {this.props.children}
              </View>
            </MapContext.Provider>
          </DragLayer>
          <Text style={styles.credit} pointerEvents="none">
            {satellite ? '© Esri' : '© OpenStreetMap'}
          </Text>
        </View>
      </GestureDetector>
    );
  }
}

const styles = StyleSheet.create({
  map: { overflow: 'hidden', backgroundColor: '#E6E4DF' },
  credit: {
    position: 'absolute',
    left: 8,
    bottom: 6,
    fontSize: 10,
    color: '#3A3A38',
    backgroundColor: 'rgba(255,255,255,0.72)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
  },
  pin: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#fff' },
});
