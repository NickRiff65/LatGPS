import type { MapStyleElement } from 'react-native-maps';

/** Estilo claro: base hueso, calles blancas, POIs apagados para que el vehículo destaque. */
export const lightMapStyle: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#F4F3F0' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#5A5A56' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#F4F3F0' }] },
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#E3E8DC' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#E6E5E1' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#D2D1CC' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#D5DEE3' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#8E8D87' }] },
];

/** Estilo oscuro: negro GPS cálido, para manejar de noche sin encandilar. */
export const darkMapStyle: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#1D1D1B' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8E8D87' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1D1D1B' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#3A3A37' }] },
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#22261F' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2E2E2B' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#B4B3AD' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3A3A37' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#121211' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#121A1F' }] },
];
