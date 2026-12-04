import { Share } from 'react-native';

import { askChoice } from '@/lib/confirm';
import { formatPlate, formatTime } from '@/lib/format';
import { api, type Vehicle } from '@/services/api';
import { toast } from '@/store/ui';

/** Enlace temporal: quien lo recibe ve el vehículo en vivo hasta que expira. */
export function askShareLocation(v: Vehicle) {
  const share = async (minutes: number) => {
    try {
      const link = await api.share.createLink(v.id, minutes);
      await Share.share({
        message: `Sigue en vivo a ${v.alias ?? formatPlate(v.plate)} hasta las ${formatTime(link.expiresAt)}: ${link.url}`,
      });
    } catch {
      toast('No pudimos crear el enlace. Inténtalo de nuevo.', 'error');
    }
  };
  askChoice(
    'Compartir ubicación en vivo',
    'El enlace deja de funcionar solo. ¿Por cuánto tiempo?',
    [
      { label: '1 hora', onPress: () => void share(60) },
      { label: '8 horas', onPress: () => void share(480) },
      { label: 'Cancelar', style: 'cancel' },
    ],
  );
}
