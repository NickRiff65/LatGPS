import { Clock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { fonts, radius, space, useTheme } from '@/theme';

/** Campo de hora en web: el reloj del navegador (`<input type="time">`), que también deja escribir. */
export function TimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hhmm: string) => void;
}) {
  const { colors, scheme } = useTheme();
  return (
    <View style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" color="textMuted">
          {label}
        </AppText>
        <input
          type="time"
          aria-label={label}
          value={value}
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value.slice(0, 5));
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
      <Clock size={22} color={colors.text} />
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
