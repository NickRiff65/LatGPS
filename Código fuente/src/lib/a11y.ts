import { Platform } from 'react-native';

/**
 * Oculta un dibujo decorativo (Svg) a los lectores de pantalla. En web, react-native-svg pasa las
 * props al DOM: ahí va `aria-hidden` (las props de iOS/Android generaban avisos de React).
 */
export const SVG_HIDDEN = (
  Platform.OS === 'web'
    ? { 'aria-hidden': true }
    : { accessibilityElementsHidden: true, importantForAccessibility: 'no' as const }
) as object;
