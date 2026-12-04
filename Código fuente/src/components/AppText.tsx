import { Text, type TextProps } from 'react-native';

import { tabular as tabularStyle, typeScale, useTheme, type ColorTokens, type TypeLevel } from '@/theme';

type Props = TextProps & {
  variant?: TypeLevel;
  color?: keyof ColorTokens;
  tabular?: boolean;
  center?: boolean;
};

/** Texto base. Respeta el tamaño dinámico del sistema hasta 1.6× para no romper los layouts. */
export function AppText({ variant = 'body', color = 'text', tabular, center, style, ...rest }: Props) {
  const { colors } = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[
        typeScale[variant],
        { color: colors[color] },
        tabular && tabularStyle,
        tabular && variant !== 'body' && { fontFamily: typeScale[variant].fontFamily },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  );
}
