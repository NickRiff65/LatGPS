import { memo, useMemo, type ComponentProps } from 'react';
import { Circle, Polygon } from 'react-native-maps';

import { discPx, ringHalvesPx, SEAM_PX, type Coord } from '@/features/map/shapeGeometry';
import { AppleMember } from '@/features/map/appleShapes';
import { APPLE_MAPS } from '@/features/map/provider';
import { mixWithWhite } from '@/lib/color';

/**
 * Integrante de la familia en el mapa: un punto de su color con borde blanco, más chico que el de los
 * vehículos y sin flecha, para distinguirlos a simple vista. Igual que los vehículos, se dibuja solo
 * con figuras del mapa y sin animaciones en bucle: el SOS se marca con un anillo rojo fijo.
 */

/** Diámetro en puntos de pantalla. El seleccionado crece y lleva un halo de su color. */
const SIZE_PX = 22;
const SIZE_SELECTED_PX = 30;
const HALO_PX = 10;
const BORDER_PX = 2.5;
const SOS_RED = '#CA181A';
const OUTLINE = '#5C5C58';

const PolygonMember = memo(function PolygonMember({
  coordinate,
  color,
  selected,
  sos,
  accuracyM,
  offline,
  metersPerPx,
  onPress,
}: {
  coordinate: Coord;
  color: string;
  selected?: boolean;
  /** SOS activo: anillo rojo alrededor. */
  sos?: boolean;
  /** Precisión del GPS del teléfono: círculo tenue solo en el seleccionado. */
  accuracyM?: number;
  /** Sin señal o con la ubicación pausada: gris. */
  offline?: boolean;
  metersPerPx: number;
  onPress?: () => void;
}) {
  const r = (selected ? SIZE_SELECTED_PX : SIZE_PX) / 2;
  const inner = r - BORDER_PX;
  const { latitude, longitude } = coordinate;
  const shapes = useMemo(() => {
    const c = { latitude, longitude };
    // Anillos simples que no se enciman (ver "Figuras para Apple Maps" en shapeGeometry).
    const sosOuter = r + 5;
    const haloOuter = r + HALO_PX;
    return {
      halo: selected
        ? ringHalvesPx(c, haloOuter, (sos ? sosOuter : r + 1) - SEAM_PX, metersPerPx)
        : [],
      sos: sos ? ringHalvesPx(c, sosOuter, r + 1 - SEAM_PX, metersPerPx) : [],
      outline: ringHalvesPx(c, r + 1, r - SEAM_PX, metersPerPx),
      border: ringHalvesPx(c, r, inner - SEAM_PX, metersPerPx),
      dot: discPx(c, inner, metersPerPx),
    };
  }, [latitude, longitude, r, inner, metersPerPx, selected, sos]);

  const fill = offline ? '#9A9A9A' : color;
  const z = sos ? 200 : selected ? 150 : 50;
  const tap = { tappable: !!onPress, onPress };
  // Precisión del GPS: círculo tenue solo en Android. En Apple Maps un relleno tan suave puede salir
  // negro y, al ser grande, se pondría encima del punto.
  const showAccuracy =
    !APPLE_MAPS && selected && !!accuracyM && accuracyM > (r + HALO_PX) * metersPerPx;

  return (
    <>
      {showAccuracy && (
        <Circle
          center={coordinate}
          radius={accuracyM!}
          fillColor={`${fill}1F`}
          strokeColor={`${fill}55`}
          strokeWidth={1}
          zIndex={z - 3}
        />
      )}
      {shapes.halo.map((p, i) => (
        <Polygon
          key={`h${i}`}
          coordinates={p}
          fillColor={mixWithWhite(fill, 0.7)}
          strokeWidth={0}
          zIndex={z - 2}
        />
      ))}
      {shapes.sos.map((p, i) => (
        <Polygon key={`s${i}`} coordinates={p} fillColor={SOS_RED} strokeWidth={0} zIndex={z - 1} />
      ))}
      {shapes.outline.map((p, i) => (
        <Polygon key={`o${i}`} coordinates={p} fillColor={OUTLINE} strokeWidth={0} zIndex={z} />
      ))}
      {/* Nada transparente: en Apple Maps un color con alfa 0 se dibuja negro. */}
      {shapes.border.map((p, i) => (
        <Polygon
          key={`b${i}`}
          coordinates={p}
          fillColor="#FFFFFF"
          strokeWidth={0}
          zIndex={z + 1}
          {...tap}
        />
      ))}
      <Polygon coordinates={shapes.dot} fillColor={fill} strokeWidth={0} zIndex={z + 2} {...tap} />
    </>
  );
});

/** Integrante en el mapa: con trazos en Apple Maps (ahí el relleno sale negro), con polígonos en Google Maps. */
export function MemberShape(props: ComponentProps<typeof PolygonMember>) {
  if (!APPLE_MAPS) return <PolygonMember {...props} />;
  return (
    <AppleMember
      coordinate={props.coordinate}
      fill={props.offline ? '#9A9A9A' : props.color}
      r={(props.selected ? SIZE_SELECTED_PX : SIZE_PX) / 2}
      border={BORDER_PX}
      selected={props.selected}
      sos={props.sos}
      metersPerPx={props.metersPerPx}
      onPress={props.onPress}
    />
  );
}
