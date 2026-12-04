import { useEffect, useRef } from 'react';

import { familyNotification } from '@/features/alerts/notificationCatalog';
import { familyAlertTitle, QUIET_ALERTS } from '@/lib/family';
import { useFamilyAlerts, useFamilyMembers } from '@/services/queries';
import { presentFamilyNotice } from '@/services/push';
import { toast, useUiStore } from '@/store/ui';

/**
 * Avisos discretos de la familia: cuando llega un aviso nuevo de zona segura, batería baja o
 * teléfono apagado, se muestra un mensaje breve abajo (sin sonido ni vibración) y queda en
 * Mi familia › Actividad reciente. Los SOS no pasan por aquí: tienen su aviso fijo en el mapa.
 * Se apagan en Mi familia › "Mostrar avisos en pantalla"; cada tipo se elige por integrante.
 */
export function useFamilyNotices() {
  const enabled = useUiStore((s) => s.familyNotices);
  const showBanner = useUiStore((s) => s.showBanner);
  const { data: alerts } = useFamilyAlerts();
  const { data: members } = useFamilyMembers();
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!alerts) return;
    // Primera carga: lo que ya estaba no se anuncia.
    if (!seen.current) {
      seen.current = new Set(alerts.map((a) => a.id));
      return;
    }
    const fresh = alerts.filter((a) => !seen.current!.has(a.id));
    fresh.forEach((a) => seen.current!.add(a.id));
    const nameOf = (id: string) => members?.find((m) => m.id === id)?.name ?? 'Un integrante';
    const raised = fresh.filter((a) => a.type === 'checkin' || a.type === 'checkin_reply' || a.type === 'sos');
    for (const alert of raised) {
      const name = nameOf(alert.memberId);
      const note = familyNotification(alert.type, { name, zone: alert.zoneName, value: alert.value });
      const body = alert.text?.trim() || note.body;
      showBanner({ title: note.title, body, lat: alert.lat || undefined, lng: alert.lng || undefined });
      void presentFamilyNotice(note.title, body);
    }
    const quiet = fresh.filter((a) => QUIET_ALERTS.includes(a.type) && !raised.some((a2) => a2.id === a.id));
    if (!enabled || !quiet.length) return;
    const first = familyAlertTitle(quiet[0], nameOf(quiet[0].memberId));
    toast(
      quiet.length === 1
        ? first
        : `${first} (y ${quiet.length - 1} ${quiet.length === 2 ? 'aviso más' : 'avisos más'})`,
      'quiet',
    );
  }, [alerts, enabled, members, showBanner]);
}

/** Monta los avisos de la familia en la raíz (funcionan en cualquier pantalla, no solo en las pestañas). */
export function FamilyNotices() {
  useFamilyNotices();
  return null;
}
