import { useQueryClient } from '@tanstack/react-query';
import { usePreventScreenCapture } from '@/lib/screenCapture';
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Info,
  KeyRound,
  Loader,
  Lock,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorState, Skeleton } from '@/components/feedback';
import { Card, ListRow, SectionTitle } from '@/components/primitives';
import { PinInput, type PinInputHandle } from '@/components/PinInput';
import { PressableScale } from '@/components/PressableScale';
import { HoldToConfirm } from '@/components/HoldToConfirm';
import { LockedFeature, Screen, Stagger } from '@/components/Screen';
import { authenticate, biometricKind } from '@/features/auth/biometrics';
import { formatPlate, formatWhen } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { api, ApiError, type EngineCommand } from '@/services/api';
import {
  keys,
  useEngineHistory,
  useEnginePin,
  useEngineState,
  usePosition,
  useEngineCutName,
  useSelectedVehicle,
} from '@/services/queries';
import { motion, radius, space, useTheme } from '@/theme';

type Phase =
  | { kind: 'idle' }
  /** Clave activada: se pide después de mantener presionado y antes de enviar. */
  | { kind: 'pin'; error?: string }
  | { kind: 'sending'; cmd: EngineCommand }
  | { kind: 'done'; cmd: EngineCommand };

/** Si el equipo no responde en este tiempo (y el comando no quedó programado), se da por fallido. */
const NO_RESPONSE_MS = 60_000;

const STATUS_LABEL: Record<EngineCommand['status'], string> = {
  sending: 'Enviando',
  scheduled: 'Programado (bajo 20 km/h)',
  confirmed: 'Confirmado por el equipo',
  failed: 'No aplicado',
};

/**
 * Corta corriente: acción de alto riesgo. Mantener 2 s + clave (si el cliente la activó) o, si no,
 * Face ID / huella + confirmación del equipo.
 */
export default function EngineCut() {
  usePreventScreenCapture('engine-cut');
  const { colors } = useTheme();
  const qc = useQueryClient();
  const { vehicle } = useSelectedVehicle();
  const cutName = useEngineCutName();
  const enabled = vehicle?.features.engineCut;
  const {
    data: state,
    isLoading,
    isError,
    refetch,
  } = useEngineState(enabled ? vehicle?.id : undefined);
  const { data: history } = useEngineHistory(enabled ? vehicle?.id : undefined);
  const { data: position } = usePosition(vehicle?.id);
  const router = useRouter();
  const { data: pinStatus } = useEnginePin();
  const pinOn = !!pinStatus?.enabled;
  const [pinValue, setPinValue] = useState('');
  const pinRef = useRef<PinInputHandle>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const poll = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(
    () => () => {
      if (poll.current) clearInterval(poll.current);
    },
    [],
  );

  // Al pedir la clave, el teclado queda listo (el foco venía del botón que se mantuvo presionado).
  const askingPin = phase.kind === 'pin';
  useEffect(() => {
    if (!askingPin) return;
    const t = setTimeout(() => pinRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [askingPin, phase]);

  if (vehicle && !enabled) {
    return (
      <Screen back dialog title={cutName.name}>
        <LockedFeature feature="engineCut" plate={vehicle.plate} />
      </Screen>
    );
  }

  const blocked = !!state?.blocked;
  const action = blocked ? 'unblock' : 'block';

  /** Después de mantener presionado (o de "Reintentar"): con clave se pide primero; sin clave se envía. */
  const start = () => {
    if (pinOn) {
      setPinValue('');
      setPhase({ kind: 'pin' });
    } else void run();
  };

  const run = async (pin?: string) => {
    if (!vehicle) return;
    // Segundo factor: la clave si está activada; si no, Face ID / huella si el teléfono lo tiene.
    if (!pin && (await biometricKind())) {
      const ok = await authenticate(
        blocked ? 'Confirma para habilitar el motor' : 'Confirma para bloquear el motor',
      );
      if (!ok) return;
    }
    try {
      const cmd = await api.engine.send(vehicle.id, action, pin);
      setPhase({ kind: 'sending', cmd });
      void qc.invalidateQueries({ queryKey: keys.commands(vehicle.id) });
      const sentAt = Date.now();
      let lastStatus = cmd.status;
      poll.current = setInterval(async () => {
        const c = await api.engine.command(cmd.id).catch(() => undefined);
        const pending = !c || c.status === 'sending' || c.status === 'scheduled';
        if (pending) {
          if (c && c.status !== lastStatus) {
            // Pasó de "enviando" a "programado": lo mostramos y lo reflejamos en el registro.
            lastStatus = c.status;
            setPhase({ kind: 'sending', cmd: c });
            void qc.invalidateQueries({ queryKey: keys.commands(vehicle.id) });
          }
          if (lastStatus === 'sending' && Date.now() - sentAt > NO_RESPONSE_MS) {
            clearInterval(poll.current);
            haptics.error();
            setPhase({
              kind: 'done',
              cmd: {
                ...cmd,
                status: 'failed',
                error: 'El equipo no respondió. Puede estar sin señal.',
              },
            });
          }
          return;
        }
        clearInterval(poll.current);
        setPhase({ kind: 'done', cmd: c });
        if (c.status === 'confirmed') haptics.success();
        else haptics.error();
        void qc.invalidateQueries({ queryKey: keys.engine(vehicle.id) });
        void qc.invalidateQueries({ queryKey: keys.commands(vehicle.id) });
      }, 1000);
    } catch (e) {
      haptics.error();
      // Clave incorrecta o bloqueada: se vuelve a pedir con el mensaje del servidor.
      if (pin && e instanceof ApiError && e.code === 'rejected') {
        setPinValue('');
        setPhase({ kind: 'pin', error: e.message });
        return;
      }
      setPhase({
        kind: 'done',
        cmd: {
          id: 'x',
          vehicleId: vehicle.id,
          action,
          status: 'failed',
          requestedAt: new Date().toISOString(),
          error: 'No pudimos enviar el comando. Revisa tu conexión.',
        },
      });
    }
  };

  return (
    <Screen
      back
      dialog
      title={cutName.name}
      subtitle={vehicle ? `${vehicle.alias ?? ''} · ${formatPlate(vehicle.plate)}` : undefined}
    >
      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isLoading || !state ? (
        <Skeleton height={120} r={radius.lg} />
      ) : (
        <Animated.View
          key={String(blocked)}
          entering={FadeIn}
          style={[
            styles.status,
            { backgroundColor: blocked ? colors.dangerSoft : colors.successSoft },
          ]}
          accessibilityRole="summary"
          accessibilityLabel={blocked ? 'Motor bloqueado' : 'Motor habilitado'}
        >
          {blocked ? (
            <ShieldOff size={36} color={colors.primaryText} />
          ) : (
            <ShieldCheck size={36} color={colors.successText} />
          )}
          <View style={{ flex: 1 }}>
            <AppText
              variant="title"
              style={{ color: blocked ? colors.primaryText : colors.successText }}
            >
              {blocked ? 'Motor bloqueado' : 'Motor habilitado'}
            </AppText>
            <AppText variant="caption" color="textMuted">
              {blocked
                ? 'El vehículo no puede encender hasta que lo habilites.'
                : 'Tu vehículo funciona con normalidad.'}{' '}
              Actualizado {formatWhen(state.updatedAt).toLowerCase()}.
            </AppText>
          </View>
        </Animated.View>
      )}

      <View
        style={[styles.warning, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <Info size={20} color={colors.warningText} />
        <AppText variant="caption" style={{ flex: 1 }}>
          Por seguridad, el bloqueo se aplica solo cuando el vehículo está detenido o va a menos de
          20 km/h.
          {position && position.speedKmh > 20
            ? ` Ahora va a ${Math.round(position.speedKmh)} km/h: el bloqueo quedará programado hasta que baje.`
            : ''}
        </AppText>
      </View>

      {/* Clave opcional: el cliente decide si la activa. */}
      <Card style={{ paddingVertical: space.xs, marginTop: space.md }}>
        <ListRow
          icon={KeyRound}
          title={`Clave del ${cutName.lower}`}
          subtitle={
            pinOn
              ? 'Activada: te la pedimos antes de cada comando'
              : 'Opcional: pide una clave antes de cada comando'
          }
          onPress={() => router.push('/engine-pin')}
        />
      </Card>

      <View style={styles.action}>
        {phase.kind === 'pin' ? (
          <Animated.View key="pin" entering={ZoomIn} style={[styles.center, { maxWidth: 340 }]}>
            <Lock size={40} color={colors.text} />
            <AppText variant="headline" center>
              {blocked
                ? 'Escribe tu clave para habilitar el motor'
                : 'Escribe tu clave para bloquear el motor'}
            </AppText>
            <PinInput
              ref={pinRef}
              value={pinValue}
              onChange={setPinValue}
              onComplete={(v) => void run(v)}
              label={`Clave del ${cutName.lower}`}
              error={!!phase.error}
              autoFocus
            />
            <AppText
              variant="caption"
              color={phase.error ? 'primaryText' : 'textMuted'}
              center
              accessibilityLiveRegion="polite"
            >
              {phase.error ?? 'Se envía apenas completes los 4 números.'}
            </AppText>
            <Button
              label="Cancelar"
              variant="ghost"
              size="md"
              onPress={() => setPhase({ kind: 'idle' })}
            />
            <PressableScale
              onPress={() => router.push('/engine-pin')}
              accessibilityRole="link"
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <AppText variant="label" color="primaryText">
                ¿Olvidaste tu clave?
              </AppText>
            </PressableScale>
          </Animated.View>
        ) : phase.kind === 'sending' && phase.cmd.status === 'scheduled' ? (
          <Animated.View key="scheduled" entering={ZoomIn} style={styles.center}>
            <Clock size={44} color={colors.warningText} />
            <AppText variant="headline" center>
              Programado: se aplicará cuando baje de 20 km/h
            </AppText>
            <AppText color="textMuted" center>
              El vehículo va a más de 20 km/h. El equipo bloqueará el motor apenas baje la velocidad
              y te avisaremos aquí.
            </AppText>
          </Animated.View>
        ) : phase.kind === 'sending' ? (
          <Animated.View key="sending" entering={ZoomIn} style={styles.center}>
            <Loader size={44} color={colors.text} />
            <AppText variant="headline" center>
              Enviando comando al equipo…
            </AppText>
            <AppText color="textMuted" center>
              Esperamos la confirmación del GPS. Suele tardar unos segundos.
            </AppText>
          </Animated.View>
        ) : phase.kind === 'done' ? (
          <Animated.View entering={ZoomIn.springify()} style={styles.center}>
            {phase.cmd.status === 'confirmed' ? (
              <>
                <CircleCheck size={56} color={colors.success} />
                <AppText variant="headline" center>
                  {phase.cmd.action === 'block'
                    ? 'Listo. El motor quedó bloqueado.'
                    : 'Listo. El motor está habilitado.'}
                </AppText>
                <Button
                  label="Entendido"
                  variant="secondary"
                  onPress={() => setPhase({ kind: 'idle' })}
                />
              </>
            ) : (
              <>
                <CircleAlert size={56} color={colors.danger} />
                <AppText variant="headline" center>
                  No se aplicó el comando
                </AppText>
                <AppText color="textMuted" center>
                  {phase.cmd.error ?? 'El equipo no respondió.'}
                </AppText>
                <Button label="Reintentar" onPress={start} />
                <Button
                  label="Cancelar"
                  variant="ghost"
                  onPress={() => setPhase({ kind: 'idle' })}
                />
              </>
            )}
          </Animated.View>
        ) : (
          <HoldToConfirm
            durationMs={motion.holdEngineCut}
            onConfirm={start}
            hint={
              blocked
                ? 'Mantén presionado 2 segundos para habilitar el motor'
                : 'Mantén presionado 2 segundos para bloquear el motor'
            }
            accessibilityLabel={blocked ? 'Habilitar motor' : 'Bloquear motor'}
            color={blocked ? colors.success : colors.primary}
            disabled={!state}
          >
            {blocked ? (
              <ShieldCheck size={44} color="#fff" />
            ) : (
              <ShieldOff size={44} color="#fff" />
            )}
            <AppText variant="label" style={{ color: '#fff', marginTop: 4 }}>
              {blocked ? 'Habilitar' : 'Bloquear'}
            </AppText>
          </HoldToConfirm>
        )}
      </View>

      <SectionTitle>Registro de comandos</SectionTitle>
      {!history?.length ? (
        <AppText variant="caption" color="textMuted">
          Aún no has enviado comandos desde la app.
        </AppText>
      ) : (
        history.map((c, i) => (
          <Stagger key={c.id} index={i}>
            <View style={[styles.log, { borderColor: colors.border }]}>
              <View
                style={[
                  styles.logDot,
                  {
                    backgroundColor:
                      c.status === 'confirmed'
                        ? colors.success
                        : c.status === 'failed'
                          ? colors.danger
                          : colors.warning,
                  },
                ]}
              />
              <View style={{ flex: 1 }}>
                <AppText variant="label">
                  {c.action === 'block' ? 'Bloqueo de motor' : 'Habilitación de motor'}
                </AppText>
                <AppText variant="caption" color="textMuted">
                  {formatWhen(c.requestedAt)} · {STATUS_LABEL[c.status]}
                </AppText>
              </View>
            </View>
          </Stagger>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    padding: space.lg,
    borderRadius: radius.lg,
  },
  warning: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: space.md,
  },
  action: {
    alignItems: 'center',
    paddingVertical: space.xxl,
    minHeight: 280,
    justifyContent: 'center',
  },
  center: { alignItems: 'center', gap: space.md, maxWidth: 300 },
  log: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  logDot: { width: 10, height: 10, borderRadius: 5 },
});
