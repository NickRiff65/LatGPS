import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextStyle } from 'react-native';

import { ENGINE_PIN_LENGTH } from '@/lib/enginePin';
import { radius, space, useTheme } from '@/theme';

export type PinInputHandle = { focus: () => void };

/** Solo web: 'none' existe en CSS pero no en los tipos de React Native. */
const WEB_NO_OUTLINE = { outlineStyle: 'none' } as unknown as TextStyle;

/**
 * Clave numérica de 4 dígitos: cuatro casillas con puntos. Un campo de texto invisible encima recibe el
 * teclado numérico, así funciona igual con el teclado del teléfono, el del computador y los lectores de pantalla.
 */
export const PinInput = forwardRef<
  PinInputHandle,
  {
    value: string;
    onChange: (v: string) => void;
    /** Se llama al completar los 4 números. */
    onComplete?: (v: string) => void;
    label: string;
    error?: boolean;
    autoFocus?: boolean;
    disabled?: boolean;
  }
>(function PinInput({ value, onChange, onComplete, label, error, autoFocus, disabled }, ref) {
  const { colors } = useTheme();
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus() }));

  return (
    <View style={styles.row}>
      {Array.from({ length: ENGINE_PIN_LENGTH }, (_, i) => {
        const active = focused && i === Math.min(value.length, ENGINE_PIN_LENGTH - 1);
        return (
          <View
            key={i}
            style={[
              styles.box,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: error ? colors.danger : active ? colors.text : colors.border,
              },
            ]}
          >
            {i < value.length && <View style={[styles.dot, { backgroundColor: colors.text }]} />}
          </View>
        );
      })}
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => {
          const v = t.replace(/\D/g, '').slice(0, ENGINE_PIN_LENGTH);
          onChange(v);
          if (v.length === ENGINE_PIN_LENGTH) onComplete?.(v);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={ENGINE_PIN_LENGTH}
        secureTextEntry
        autoComplete="off"
        textContentType="oneTimeCode"
        autoFocus={autoFocus}
        editable={!disabled}
        caretHidden
        accessibilityLabel={label}
        accessibilityHint={`${ENGINE_PIN_LENGTH} números`}
        style={[StyleSheet.absoluteFill, styles.hidden, Platform.OS === 'web' && WEB_NO_OUTLINE]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, alignSelf: 'center' },
  box: {
    width: 56,
    height: 60,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 14, height: 14, borderRadius: 7 },
  // Invisible pero tocable: recibe el teclado y el foco.
  hidden: { opacity: 0, color: 'transparent', fontSize: 1 },
});
