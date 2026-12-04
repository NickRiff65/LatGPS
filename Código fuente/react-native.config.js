/**
 * La librería del auto solo se enlaza en Android por ahora. En iPhone necesita el permiso de CarPlay
 * para navegación (lo aprueba Apple) y Xcode 27; al tenerlo, quitar `ios: null` y configurar CarPlay
 * (ver docs/guias/android-auto.md).
 */
module.exports = {
  dependencies: {
    '@iternio/react-native-auto-play': { platforms: { ios: null } },
  },
};
