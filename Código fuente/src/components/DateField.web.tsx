import { CalendarDays } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { toDateKey, fromDateKey } from '@/lib/format';
import { fonts, radius, space, useTheme } from '@/theme';

/**
 * Campo de fecha en web: el selector de iPhone/Android no existe en el navegador, así que se usa el calendario
 * propio del navegador (`<input type="date">`), que además deja escribir la fecha con el teclado.
 */
export function DateField({
  label,
  value,
  onChange,
  minimumDate,
}: {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
  minimumDate?: Date;
}) {
  const { colors, scheme } = useTheme();
  return (
    <View style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" color="textMuted">
          {label}
        </AppText>
        <input
          type="date"
          aria-label={label}
          value={toDateKey(value)}
          min={minimumDate ? toDateKey(minimumDate) : undefined}
          onChange={(e) => {
            if (e.target.value) onChange(fromDateKey(e.target.value));
          }}
          style={{
            background: 'transparent',
            border: 0,
            outline: 'none',
            padding: 0,
            color: colors.text,
            colorScheme: scheme,
            fontFamily: fonts.bold,
            fontSize: 16,
            minHeight: 28,
            cursor: 'pointer',
          }}
        />
      </View>
      <CalendarDays size={22} color={colors.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
});
