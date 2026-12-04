/* global jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// lucide-react-native se publica solo como ESM: en Jest cada ícono es un componente vacío.
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_t, key) => (key === '__esModule' ? true : () => null) }));

jest.mock('react-native-worklets',() => require('react-native-worklets/lib/module/mock'));

// Reanimated 4.7 no logra inicializarse en Jest (ni con su mock oficial: falla setCSSEventHandler).
// Para tests de componentes basta un doble liviano: valida comportamiento y accesibilidad, no animaciones.
jest.mock('react-native-reanimated', () => {
  const RN = require('react-native');
  const id = (v) => v;
  const easing = () => id;
  const shared = (v) => ({ value: v, get() { return this.value; }, set(x) { this.value = x; } });
  const layout = { duration: () => layout, delay: () => layout, springify: () => layout, damping: () => layout, stiffness: () => layout };
  return {
    __esModule: true,
    default: { View: RN.View, Text: RN.Text, ScrollView: RN.ScrollView, createAnimatedComponent: id },
    createAnimatedComponent: id,
    useSharedValue: shared,
    useDerivedValue: (fn) => shared(0),
    useAnimatedStyle: () => ({}),
    useAnimatedProps: () => ({}),
    useAnimatedScrollHandler: () => () => undefined,
    useReducedMotion: () => false,
    withTiming: id,
    withSpring: id,
    withDelay: (_d, v) => v,
    withRepeat: id,
    withSequence: (...v) => v[v.length - 1],
    cancelAnimation: () => undefined,
    interpolate: () => 0,
    interpolateColor: () => 'transparent',
    Easing: { linear: id, ease: id, quad: id, cubic: id, in: easing, out: easing, inOut: easing, bezier: easing },
    FadeIn: layout,
    FadeInDown: layout,
    FadeOut: layout,
    FadeOutUp: layout,
    ZoomIn: layout,
    SlideInDown: layout,
    SlideInUp: layout,
    SlideOutDown: layout,
  };
});
