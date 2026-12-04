import { Eye, EyeOff } from 'lucide-react-native';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
  type TextStyle,
} from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { fonts, radius, space, useTheme } from '@/theme';
import { AppText } from './AppText';

export type TextFieldHandle = { focus: () => void; shake: () => void };

type Props = TextInputProps & {
  label: string;
  error?: string;
  secure?: boolean;
  prefix?: React.ReactNode;
};

/** Campo con label flotante, validación inline y "shake" en error. */
export const TextField = forwardRef<TextFieldHandle, Props>(function TextField(
  { label, error, secure, prefix, value, onFocus, onBlur, style, placeholder, ...rest },
  ref,
) {
  const { colors } = useTheme();
  const multiline = !!rest.multiline;
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const float = useSharedValue(value ? 1 : 0);
  const shakeX = useSharedValue(0);
  const focusP = useSharedValue(0);

  useImperativeHandle(ref, () => ({
    focus: () => input.current?.focus(),
    shake: () => {
      shakeX.value = withSequence(
        withTiming(-10, { duration: 50 }),
        withTiming(10, { duration: 60 }),
        withTiming(-6, { duration: 60 }),
        withTiming(6, { duration: 60 }),
        withTiming(0, { duration: 50 }),
      );
    },
  }));

  useEffect(() => {
    float.value = withTiming(focused || !!value ? 1 : 0, { duration: 180 });
    focusP.value = withTiming(focused ? 1 : 0, { duration: 180 });
  }, [focused, value, float, focusP]);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(float.value, [0, 1], [0, -12]) },
      { scale: interpolate(float.value, [0, 1], [1, 0.78]) },
    ],
  }));
  const boxStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
    borderColor: error
      ? colors.danger
      : interpolateColor(focusP.value, [0, 1], [colors.border, colors.text]),
  }));

  return (
    <View>
      <Animated.View style={[styles.box, { backgroundColor: colors.surface }, boxStyle]}>
        {prefix}
        <View style={{ flex: 1, justifyContent: multiline ? 'flex-start' : 'center' }}>
          <Animated.View
            pointerEvents="none"
            style={[styles.label, multiline && styles.labelTop, labelStyle]}
          >
            <AppText color={error ? 'primaryText' : 'textMuted'}>{label}</AppText>
          </Animated.View>
          <TextInput
            ref={input}
            value={value}
            accessibilityLabel={label}
            accessibilityHint={error}
            // El ejemplo solo con el campo activo: si no, se superpone con la etiqueta (que está en su lugar).
            placeholder={focused ? placeholder : undefined}
            placeholderTextColor={colors.textMuted}
            secureTextEntry={secure && hidden}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            maxFontSizeMultiplier={1.5}
            // En web el foco ya se ve en el borde del campo: sin el contorno extra del navegador.
            style={[
              styles.input,
              { color: colors.text, fontFamily: fonts.regular },
              Platform.OS === 'web' && WEB_NO_OUTLINE,
              style,
            ]}
            {...rest}
          />
        </View>
        {secure && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar contraseña' : 'Ocultar contraseña'}
            style={styles.eye}
          >
            {hidden ? (
              <Eye size={22} color={colors.textMuted} />
            ) : (
              <EyeOff size={22} color={colors.textMuted} />
            )}
          </Pressable>
        )}
      </Animated.View>
      {error && (
        <AppText
          variant="caption"
          color="primaryText"
          style={{ marginTop: 6, marginLeft: 4 }}
          accessibilityLiveRegion="polite"
        >
          {error}
        </AppText>
      )}
    </View>
  );
});

/** Solo web: 'none' existe en CSS pero no en los tipos de React Native. */
const WEB_NO_OUTLINE = { outlineStyle: 'none' } as unknown as TextStyle;

const styles = StyleSheet.create({
  box: {
    minHeight: 60,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  label: { position: 'absolute', left: 0, transformOrigin: 'left center' },
  // Varias líneas: la etiqueta arriba, alineada con la primera línea de texto.
  labelTop: { top: 18 },
  input: { fontSize: 16, paddingTop: 20, paddingBottom: 8, minHeight: 56 },
  eye: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -space.sm,
  },
});
