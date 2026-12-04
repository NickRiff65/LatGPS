import { View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect } from 'react-native-svg';

import { useTheme } from '@/theme';
import { ISO_ARROW } from './Logo';

/**
 * Ilustraciones de línea para los estados vacíos: trazo en el color del texto y un solo acento rojo de la
 * marca (lo importante de cada dibujo). Mismo grosor y esquinas redondeadas en todas.
 */
export type EmptyArtKind =
  | 'empty'
  | 'error'
  | 'offline'
  | 'route'
  | 'calm'
  | 'zone'
  | 'contacts'
  | 'odometer'
  | 'calendar'
  | 'person'
  | 'search';

const PIN = (x: number, y: number, s = 1) =>
  `M${x} ${y - 16 * s} a${11 * s} ${11 * s} 0 0 1 ${11 * s} ${11 * s} c0 ${8 * s} -${11 * s} ${19 * s} -${11 * s} ${19 * s} s-${11 * s} -${11 * s} -${11 * s} -${19 * s} a${11 * s} ${11 * s} 0 0 1 ${11 * s} -${11 * s}z`;

export function EmptyArt({ kind }: { kind: EmptyArtKind }) {
  const { colors } = useTheme();
  const ink = colors.text;
  const red = colors.primary;
  const line = {
    stroke: ink,
    strokeWidth: 3.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  const accent = { ...line, stroke: red };

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={160} height={112} viewBox="0 0 160 112">
        <Circle cx={80} cy={58} r={46} fill={colors.surfaceAlt} />

        {kind === 'route' && (
          <G>
            <Path d="M38 86 C60 86 58 58 80 58 S104 34 122 34" {...line} strokeDasharray="2 9" />
            <Circle cx={38} cy={86} r={6} {...line} />
            <Path d={PIN(122, 34)} {...accent} fill={colors.surface} />
            <Circle cx={122} cy={23} r={3.5} fill={red} />
          </G>
        )}

        {kind === 'calm' && (
          <G>
            <Path
              d="M80 22 L108 32 V55 C108 73 96 85 80 92 C64 85 52 73 52 55 V32 Z"
              {...line}
              fill={colors.surface}
            />
            <Path d="M67 57 L76 66 L94 47" {...accent} strokeWidth={4.5} />
          </G>
        )}

        {kind === 'zone' && (
          <G>
            <Circle cx={80} cy={62} r={34} {...line} strokeDasharray="6 8" />
            <Path d={PIN(80, 62)} {...accent} fill={colors.surface} />
            <Circle cx={80} cy={51} r={3.5} fill={red} />
          </G>
        )}

        {kind === 'contacts' && (
          <G>
            <Circle cx={98} cy={44} r={9} {...line} opacity={0.45} />
            <Path d="M82 84 c0-13 7-21 16-21 s16 8 16 21" {...line} opacity={0.45} />
            <Circle cx={70} cy={48} r={11} {...line} fill={colors.surfaceAlt} />
            <Path d="M48 88 c0-15 9-24 22-24 s22 9 22 24" {...line} fill={colors.surfaceAlt} />
            <Path d="M118 22 v14 M111 29 h14" {...accent} />
          </G>
        )}

        {kind === 'odometer' && (
          <G>
            <Path d="M42 82 A38 38 0 0 1 118 82" {...line} />
            {[-60, -30, 0, 30, 60].map((a) => {
              const r = (a * Math.PI) / 180;
              return (
                <Line
                  key={a}
                  x1={80 + Math.sin(r) * 30}
                  y1={82 - Math.cos(r) * 30}
                  x2={80 + Math.sin(r) * 24}
                  y2={82 - Math.cos(r) * 24}
                  {...line}
                  strokeWidth={3}
                />
              );
            })}
            <Line x1={80} y1={82} x2={101} y2={60} {...accent} strokeWidth={4.5} />
            <Circle cx={80} cy={82} r={5} fill={ink} />
          </G>
        )}

        {kind === 'calendar' && (
          <G>
            <Rect x={50} y={30} width={60} height={56} rx={10} {...line} fill={colors.surface} />
            <Line x1={50} y1={46} x2={110} y2={46} {...line} />
            <Line x1={66} y1={22} x2={66} y2={36} {...line} />
            <Line x1={94} y1={22} x2={94} y2={36} {...line} />
            <Rect x={86} y={58} width={14} height={14} rx={3} fill={red} />
            <Line x1={62} y1={60} x2={74} y2={60} {...line} strokeWidth={3} opacity={0.45} />
            <Line x1={62} y1={72} x2={74} y2={72} {...line} strokeWidth={3} opacity={0.45} />
          </G>
        )}

        {kind === 'person' && (
          <G>
            <Circle cx={80} cy={44} r={13} {...line} strokeDasharray="5 7" />
            <Path d="M54 92 c0-17 11-27 26-27 s26 10 26 27" {...line} strokeDasharray="5 7" />
            <Path d="M110 24 a7 7 0 1 1 9 7 v4" {...accent} />
            <Circle cx={119} cy={43} r={2.5} fill={red} />
          </G>
        )}

        {kind === 'search' && (
          <G>
            <Circle cx={74} cy={52} r={22} {...line} fill={colors.surface} />
            <Line x1={90} y1={68} x2={108} y2={86} {...line} strokeWidth={6} />
            <Path d={PIN(74, 56, 0.7)} {...accent} />
          </G>
        )}

        {kind === 'error' && (
          <G>
            <Path d="M80 26 L112 84 H48 Z" {...accent} fill={colors.surface} />
            <Line x1={80} y1={48} x2={80} y2={64} {...accent} strokeWidth={4.5} />
            <Circle cx={80} cy={74} r={3} fill={red} />
          </G>
        )}

        {kind === 'offline' && (
          <G>
            <Path d="M48 54 a46 46 0 0 1 64 0" {...line} />
            <Path d="M58 65 a32 32 0 0 1 44 0" {...line} />
            <Path d="M68 76 a17 17 0 0 1 24 0" {...line} />
            <Circle cx={80} cy={86} r={4} fill={ink} />
            <Line x1={50} y1={28} x2={112} y2={92} {...accent} strokeWidth={4.5} />
          </G>
        )}

        {kind === 'empty' && <Polygon points={ISO_ARROW} fill={ink} transform="translate(14,-8)" />}
      </Svg>
    </View>
  );
}
