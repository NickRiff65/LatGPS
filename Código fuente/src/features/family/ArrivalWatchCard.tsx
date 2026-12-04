import { AlarmClock, CircleCheck, MapPin, Navigation } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card, Chip } from '@/components/primitives';
import { TimeField } from '@/components/TimeField';
import { Toggle } from '@/components/Toggle';
import { clockOf, PLACE_RADIUS_M } from '@/lib/arrivals';
import { haptics } from '@/lib/haptics';
import { ApiError, type FamilyMember, type LatLng, type SafeZone } from '@/services/api';
import {
  useArrivalWatches,
  useArrivalWatchMutations,
  useFamilyPositions,
  useSafeZones,
} from '@/services/queries';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

import { PlacePicker, type PickedPlace } from './PlacePicker';

/** "Voy a…": en cuánto llega. 0 = sin hora límite (solo avisa cuando llega). */
const MINUTES = [0, 15, 30, 60, 90];
const minutesLabel = (m: number) =>
  m === 0 ? 'Sin hora' : m < 60 ? `${m} min` : m === 60 ? '1 hora' : '1 h 30';

/** Próxima vez que el reloj marque "HH:MM": hoy, o mañana si esa hora ya pasó. */
function nextAt(hhmm: string, now = Date.now()) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d;
}

/** Una hora redonda por delante: la sugerencia para "antes de las…". */
function suggestedTime(now = Date.now()) {
  const d = new Date(now + 60 * 60_000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return `${`${d.getHours()}`.padStart(2, '0')}:${`${d.getMinutes()}`.padStart(2, '0')}`;
}

type Dest = { kind: 'zone'; id: string } | { kind: 'place'; place?: PickedPlace };

/**
 * "Avísame cuando llegue" (administrador, en la ficha del integrante) o "Voy a…" (el integrante, en su
 * teléfono). El destino es una zona segura guardada o **cualquier lugar por única vez** ("Casa de la
 * Antonia"), buscado por dirección. Avisa cuando llega y, si se pone hora límite, también si no llega a
 * tiempo. Una espera activa por persona: crear otra reemplaza la anterior.
 */
export function ArrivalWatchCard({
  member,
  self,
}: {
  member: Pick<FamilyMember, 'id' | 'name'>;
  /** El propio integrante ("Voy a…"): elige en cuánto llega. */
  self?: boolean;
}) {
  const { colors } = useTheme();
  const { data: zones } = useSafeZones();
  const { data: watches } = useArrivalWatches();
  const { data: positions } = useFamilyPositions();
  const { create, cancel } = useArrivalWatchMutations();
  const [open, setOpen] = useState(false);
  const [dest, setDest] = useState<Dest>();
  const [withDeadline, setWithDeadline] = useState(false);
  const [time, setTime] = useState(suggestedTime);
  const [minutes, setMinutes] = useState(30);

  // Zonas que le aplican a esta persona (vacío = toda la familia).
  const options = (zones ?? []).filter(
    (z: SafeZone) => z.memberIds.length === 0 || z.memberIds.includes(member.id),
  );
  const mine = (watches ?? []).filter((w) => w.memberId === member.id);
  const active = mine.find((w) => w.status === 'waiting');
  const last = mine.find((w) => w.status === 'arrived' || w.status === 'late');
  // Sin elegir: la primera zona; sin zonas, buscar un lugar.
  const chosen: Dest =
    dest ?? (options[0] ? { kind: 'zone', id: options[0].id } : { kind: 'place' });
  const ready = chosen.kind === 'zone' || !!chosen.place?.name.trim();
  // El mapa de "Otro lugar" abre donde está la persona (o en la primera zona de la familia).
  const here = positions?.find((p) => p.memberId === member.id);
  const initialCenter: LatLng = here
    ? [here.lat, here.lng]
    : (options[0]?.center ?? zones?.[0]?.center ?? [-36.8268, -73.05]);

  const submit = () => {
    if (!ready) return;
    const deadline = self
      ? minutes
        ? new Date(Date.now() + minutes * 60_000)
        : undefined
      : withDeadline
        ? nextAt(time)
        : undefined;
    create.mutate(
      {
        memberId: self ? undefined : member.id,
        zoneId: chosen.kind === 'zone' ? chosen.id : undefined,
        place:
          chosen.kind === 'place' && chosen.place
            ? {
                name: chosen.place.name.trim(),
                lat: chosen.place.lat,
                lng: chosen.place.lng,
                radiusM: PLACE_RADIUS_M,
              }
            : undefined,
        deadline: deadline?.toISOString(),
      },
      {
        onSuccess: (w) => {
          haptics.success();
          setOpen(false);
          setDest(undefined);
          const limit = w.deadline ? `, o si no llega antes de las ${clockOf(w.deadline)}` : '';
          toast(
            self
              ? `Tu familia sabrá cuando llegues a ${w.zoneName}${w.deadline ? ` (o si no llegas antes de las ${clockOf(w.deadline)})` : ''}`
              : `Te avisamos cuando ${member.name} llegue a ${w.zoneName}${limit}`,
          );
        },
        onError: (e) =>
          toast(
            e instanceof ApiError ? e.message : 'No pudimos guardarlo. Inténtalo de nuevo.',
            'error',
          ),
      },
    );
  };

  return (
    <Card style={{ gap: space.md }}>
      {active ? (
        <View style={styles.status} accessibilityLiveRegion="polite">
          <View style={[styles.icon, { backgroundColor: colors.warningSoft }]}>
            <AlarmClock size={20} color={colors.warningText} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="label">
              {self
                ? `Vas a ${active.zoneName}`
                : `Esperando que ${member.name} llegue a ${active.zoneName}`}
            </AppText>
            <AppText variant="caption" color="textMuted">
              {self
                ? active.deadline
                  ? `Tu familia sabrá cuando llegues, o si no llegas antes de las ${clockOf(active.deadline)}.`
                  : 'Tu familia sabrá cuando llegues.'
                : active.deadline
                  ? `Te avisamos cuando llegue, o si no llega antes de las ${clockOf(active.deadline)}.`
                  : 'Te avisamos cuando llegue.'}
            </AppText>
          </View>
          <Button
            label="Cancelar"
            variant="secondary"
            size="md"
            loading={cancel.isPending}
            onPress={() => cancel.mutate(active.id)}
          />
        </View>
      ) : (
        last && (
          <View style={styles.status}>
            <View
              style={[
                styles.icon,
                {
                  backgroundColor:
                    last.status === 'arrived' ? colors.successSoft : colors.warningSoft,
                },
              ]}
            >
              {last.status === 'arrived' ? (
                <CircleCheck size={20} color={colors.successText} />
              ) : (
                <AlarmClock size={20} color={colors.warningText} />
              )}
            </View>
            <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
              {last.status === 'arrived'
                ? `${self ? 'Llegaste' : `${member.name} llegó`} a ${last.zoneName}.`
                : `${self ? 'No llegaste' : `${member.name} no llegó`} a ${last.zoneName}${last.deadline ? ` a las ${clockOf(last.deadline)}` : ''}.`}
            </AppText>
          </View>
        )
      )}

      {!open ? (
        <Button
          label={active ? 'Cambiar destino' : self ? 'Voy a…' : 'Avísame cuando llegue'}
          variant="secondary"
          size="md"
          icon={<Navigation size={18} color={colors.text} />}
          onPress={() => setOpen(true)}
        />
      ) : (
        <View style={{ gap: space.md }}>
          <AppText variant="label">
            {self ? '¿A dónde vas?' : `¿A dónde va ${member.name}?`}
          </AppText>
          <View style={styles.chips}>
            {options.map((z) => (
              <Chip
                key={z.id}
                label={z.name}
                selected={chosen.kind === 'zone' && chosen.id === z.id}
                onPress={() => setDest({ kind: 'zone', id: z.id })}
              />
            ))}
            <Chip
              label={chosen.kind === 'place' && chosen.place ? chosen.place.name : 'Otro lugar'}
              icon={MapPin}
              selected={chosen.kind === 'place'}
              onPress={() => setDest({ kind: 'place' })}
            />
          </View>
          {chosen.kind === 'place' && (
            <PlacePicker
              value={chosen.place}
              onChange={(pl) => setDest({ kind: 'place', place: pl })}
              initialCenter={initialCenter}
            />
          )}

          {self ? (
            <>
              <AppText variant="label">¿En cuánto llegas?</AppText>
              <View style={styles.chips}>
                {MINUTES.map((m) => (
                  <Chip
                    key={m}
                    label={minutesLabel(m)}
                    selected={m === minutes}
                    onPress={() => setMinutes(m)}
                  />
                ))}
              </View>
              <AppText variant="caption" color="textMuted">
                {minutes
                  ? 'Si no llegas a tiempo, avisamos a tu familia.'
                  : 'Solo avisamos a tu familia cuando llegues.'}
              </AppText>
            </>
          ) : (
            <>
              <View style={styles.toggleRow}>
                <AppText variant="label" style={{ flex: 1 }}>
                  Avisarme también si no llega a tiempo
                </AppText>
                <Toggle
                  label="Avisarme también si no llega a tiempo"
                  value={withDeadline}
                  onChange={setWithDeadline}
                />
              </View>
              {withDeadline && (
                <TimeField label="Debe llegar antes de las" value={time} onChange={setTime} />
              )}
            </>
          )}

          <View style={styles.row}>
            <Button label="Cancelar" variant="ghost" size="md" onPress={() => setOpen(false)} />
            <Button
              label={self ? 'Avisar a mi familia' : 'Avisarme'}
              size="md"
              loading={create.isPending}
              disabled={!ready}
              onPress={submit}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
});
