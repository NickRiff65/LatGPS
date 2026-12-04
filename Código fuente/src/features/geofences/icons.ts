import { Briefcase, House, MapPin, School, type LucideIcon } from 'lucide-react-native';

import type { GeofenceIcon } from '@/services/api/types';

export const GEOFENCE_ICONS: Record<GeofenceIcon, { icon: LucideIcon; label: string }> = {
  home: { icon: House, label: 'Casa' },
  work: { icon: Briefcase, label: 'Trabajo' },
  school: { icon: School, label: 'Colegio' },
  pin: { icon: MapPin, label: 'Otro' },
};

export const formatRadius = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km` : `${m} m`);
