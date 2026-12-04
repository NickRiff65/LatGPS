import { StyleSheet, Text, View } from 'react-native';

import { formatPlate } from '@/lib/format';
import { fonts, palette } from '@/theme';

/**
 * Patente como placa chilena estilizada: fondo blanco, borde fino, tipografía negra condensada y
 * "CHILE" pequeño arriba. Es la misma en modo claro y oscuro, como una placa real.
 */
export function Plate({ plate, size = 'md' }: { plate: string; size?: 'sm' | 'md' | 'lg' }) {
  const s = SIZES[size];
  return (
    <View
      style={[styles.plate, { paddingHorizontal: s.padX, paddingTop: s.padTop, paddingBottom: s.padBottom, borderRadius: s.radius }]}
      accessible
      accessibilityLabel={`Patente ${formatPlate(plate)}`}
    >
      <Text style={[styles.country, { fontSize: s.country, lineHeight: s.country + 1 }]} allowFontScaling={false}>
        CHILE
      </Text>
      <Text style={[styles.number, { fontSize: s.number, lineHeight: s.number + 2 }]} allowFontScaling={false}>
        {formatPlate(plate)}
      </Text>
    </View>
  );
}

const SIZES = {
  sm: { number: 15, country: 6, padX: 6, padTop: 2, padBottom: 2, radius: 4 },
  md: { number: 22, country: 7, padX: 10, padTop: 3, padBottom: 3, radius: 6 },
  lg: { number: 34, country: 9, padX: 14, padTop: 4, padBottom: 4, radius: 8 },
} as const;

const styles = StyleSheet.create({
  plate: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: palette.neutral[900],
  },
  country: { fontFamily: fonts.semibold, color: palette.neutral[900], letterSpacing: 1.5 },
  number: { fontFamily: fonts.display, color: palette.neutral[900], letterSpacing: 0.5 },
});
