import DateTimePicker from '@react-native-community/datetimepicker';
import { CalendarDays } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { radius, space, useTheme } from '@/theme';

const longDate = new Intl.DateTimeFormat('es-CL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/**
 * Campo de fecha (iPhone y Android): muestra la fecha elegida y abre el calendario del sistema al tocarlo.
 * En web hay una versión propia (`DateField.web.tsx`) con el calendario del navegador.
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
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={{ gap: space.sm }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${longDate.format(value)}`}
        accessibilityHint="Abre el calendario"
        style={[
          styles.field,
          { backgroundColor: colors.surface, borderColor: open ? colors.text : colors.border },
        ]}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color="textMuted">
            {label}
          </AppText>
          <AppText variant="label">{longDate.format(value)}</AppText>
        </View>
        <CalendarDays size={22} color={colors.text} />
      </Pressable>
      {open && (
        <DateTimePicker
          value={value}
          mode="date"
          minimumDate={minimumDate}
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          accentColor={colors.primary}
          locale="es-CL"
          onChange={(e, d) => {
            // Android abre un diálogo y se cierra solo; en iPhone el calendario queda abierto hasta tocar el campo.
            if (Platform.OS === 'android') setOpen(false);
            if (d && e.type !== 'dismissed') onChange(d);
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
