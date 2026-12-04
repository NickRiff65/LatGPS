import { Check } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';

import { A_SLOPE, radius, space, useTheme } from '@/theme';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';

type Variant = 'primary' | 'dark' | 'secondary' | 'ghost';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: ReactNode;
  loading?: boolean;
  success?: boolean;
  disabled?: boolean;
  size?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
};

/**
 * Botón. Las variantes `primary` y `dark` usan el motivo de la marca: el trapecio en V de la A
 * (pendiente 0.64, igual que en el Manual). `secondary` y `ghost` son rectangulares y discretas.
 * Estados: normal → cargando (spinner) → éxito (check) para el login y acciones críticas.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  success,
  disabled,
  size = 'lg',
  style,
  accessibilityHint,
}: Props) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const h = size === 'lg' ? 56 : 44;
  const aShape = variant === 'primary' || variant === 'dark';
  const inset = h * A_SLOPE;

  const fill = variant === 'primary' ? colors.primary : variant === 'dark' ? colors.text : colors.surfaceAlt;
  const fg = aShape ? (variant === 'dark' ? colors.bg : colors.onPrimary) : colors.text;

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      haptic={variant === 'ghost' ? 'tap' : 'light'}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[
        styles.base,
        { height: h, paddingHorizontal: aShape ? inset + space.md : space.lg, opacity: disabled ? 0.45 : 1 },
        !aShape && variant === 'secondary' && { backgroundColor: fill, borderRadius: radius.md },
        style,
      ]}
    >
      {aShape && w > 0 && (
        <Svg style={StyleSheet.absoluteFill} width={w} height={h}>
          <Polygon points={`0,${h} ${inset},0 ${w - inset},0 ${w},${h}`} fill={fill} />
        </Svg>
      )}
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : success ? (
          <Animated.View entering={ZoomIn.springify().damping(12)}>
            <Check color={fg} size={24} strokeWidth={3} />
          </Animated.View>
        ) : (
          <>
            {icon}
            <AppText
              variant={size === 'lg' ? 'headline' : 'label'}
              style={{ color: variant === 'ghost' ? colors.primaryText : fg }}
              numberOfLines={1}
            >
              {label}
            </AppText>
          </>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', minWidth: 44 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
