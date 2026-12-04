import DateTimePicker from '@react-native-community/datetimepicker';
import { Clock } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { radius, space, useTheme } from '@/theme';

/** "08:15" → fecha de hoy a esa hora (para el selector). */
const toDate = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const toHHMM = (d: Date) =>
  `${`${d.getHours()}`.padStart(2, '0')}:${`${d.getMinutes()}`.padStart(2, '0')}`;

/**
 * Campo de hora (iPhone y Android) con el reloj del sistema, en formato 24 h ("08:15").
 * En web hay una versión propia (`TimeField.web.tsx`).
 */
export function TimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hhmm: string) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.sm }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityHint="Abre el reloj"
        style={[
          styles.field,
          { backgroundColor: colors.surface, borderColor: open ? colors.text : colors.border },
        ]}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color="textMuted">
            {label}
          </AppText>
          <AppText variant="label" tabular>
            {value}
          </AppText>
        </View>
        <Clock size={22} color={colors.text} />
      </Pressable>
      {open && (
        <DateTimePicker
          value={toDate(value)}
          mode="time"
          is24Hour
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          accentColor={colors.primary}
          locale="es-CL"
          onChange={(e, d) => {
            if (Platform.OS === 'android') setOpen(false);
            if (d && e.type !== 'dismissed') onChange(toHHMM(d));
          }}
        />
      )}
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
