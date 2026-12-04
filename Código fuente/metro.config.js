// Metro: en web, `react-native-maps` se reemplaza por el mapa OSM.
// En Android, si no hay clave de Google Maps, también: sin esa clave el mapa nativo cierra la app.
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const WEB_MAPS = path.resolve(__dirname, 'src/web/react-native-maps.tsx');
const ANDROID_OSM = path.resolve(__dirname, 'src/native/osmGoogleMap.tsx');

function hasAndroidMapsKey() {
  const fromEnv = (process.env.GOOGLE_MAPS_API_KEY_ANDROID || '').trim();
  if (fromEnv) return true;
  try {
    const text = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
    const match = text.match(/^GOOGLE_MAPS_API_KEY_ANDROID=(.*)$/m);
    return !!(match && match[1].trim());
  } catch {
    return false;
  }
}

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromOsmWrap = (context.originModulePath || '').includes('osmGoogleMap.tsx');
  if (platform === 'web' && moduleName === 'react-native-maps') {
    return { type: 'sourceFile', filePath: WEB_MAPS };
  }
  if (platform === 'android' && moduleName === 'react-native-maps' && !fromOsmWrap && !hasAndroidMapsKey()) {
    return { type: 'sourceFile', filePath: ANDROID_OSM };
  }
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
