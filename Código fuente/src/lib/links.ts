import { Linking, Platform } from 'react-native';

import type { Country } from '@/services/api/types';

/**
 * Páginas legales y de ayuda. DEBEN existir y ser públicas antes de publicar en las tiendas
 * (ver docs/tiendas/cumplimiento.md). Dominio público: latgps.com (decidido el 20-11-2026); latgps.cl queda para el
 * panel web y las cuentas. Las páginas se generan con `node scripts/build-legal.mjs`.
 */
export const LEGAL_URLS = {
  terms: 'https://latgps.com/terminos',
  privacy: 'https://latgps.com/privacidad',
  faq: 'https://latgps.com/#faq',
  /** Página pública para pedir la eliminación de la cuenta (la exige Google Play). */
  deleteAccount: 'https://latgps.com/eliminar-cuenta',
} as const;

export const SUPPORT_WHATSAPP = '56944677659';
export const SUPPORT_PHONE = '+56944677659';

export function openWhatsApp(text: string, number = SUPPORT_WHATSAPP) {
  return Linking.openURL(`https://wa.me/${number}?text=${encodeURIComponent(text)}`);
}

export const callNumber = (phone: string) => Linking.openURL(`tel:${phone.replace(/\s/g, '')}`);

export type NavApp = 'google' | 'waze' | 'apple';

export function openDirections(app: NavApp, lat: number, lng: number) {
  const url =
    app === 'waze'
      ? `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`
      : app === 'apple'
        ? `maps://?daddr=${lat},${lng}`
        : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  return Linking.openURL(url);
}

export const navApps = (): NavApp[] => (Platform.OS === 'ios' ? ['apple', 'google', 'waze'] : ['google', 'waze']);

/** react-native-maps no trae Street View: abrimos la vista calle de Google Maps en ese punto. */
export const openStreetView = (lat: number, lng: number) =>
  Linking.openURL(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`);

export const EMERGENCY_NUMBERS: Record<Country, { label: string; number: string }[]> = {
  CL: [
    { label: 'Carabineros', number: '133' },
    { label: 'Ambulancia (SAMU)', number: '131' },
    { label: 'Bomberos', number: '132' },
  ],
  PE: [
    { label: 'Policía Nacional', number: '105' },
    { label: 'Ambulancia (SAMU)', number: '106' },
    { label: 'Bomberos', number: '116' },
  ],
  CO: [{ label: 'Línea de emergencias', number: '123' }],
  EC: [{ label: 'ECU 911', number: '911' }],
};
