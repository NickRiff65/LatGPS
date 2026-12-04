import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { KeyRound, LockOpen, RefreshCw } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Skeleton } from '@/components/feedback';
import { PinInput, type PinInputHandle } from '@/components/PinInput';
import { Card, Divider, ListRow } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { enginePinProblem } from '@/lib/enginePin';
import { haptics } from '@/lib/haptics';
import { usePreventScreenCapture } from '@/lib/screenCapture';
import { api, ApiError } from '@/services/api';
import { useEngineCutName, useEnginePin } from '@/services/queries';
import { toast } from '@/store/ui';
import { radius, space } from '@/theme';

type Mode = 'create' | 'change' | 'remove' | 'forgot';
type Step = 'current' | 'new' | 'confirm';

const PROMPT: Record<Step, string> = {
  current: 'Escribe tu clave actual',
  new: 'Elige una clave de 4 números',
  confirm: 'Repítela para confirmar',
};

/**
 * Clave del corta corriente (opcional). Si está activa, se pide antes de bloquear o habilitar el
 * motor, además de mantener presionado. La valida el servidor; el teléfono nunca la guarda.
 */
export default function EnginePinScreen() {
  usePreventScreenCapture('engine-pin');
  const router = useRouter();
  const qc = useQueryClient();
  const { data: status, isLoading } = useEnginePin();
  const cutName = useEngineCutName();
  const [chosen, setMode] = useState<Mode>();
  const [step, setStep] = useState<Step>('new');
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pinRef = useRef<PinInputHandle>(null);
  // Sin clave activada se va directo a crearla (el paso inicial ya es "new").
  const mode: Mode | undefined = chosen ?? (status && !status.enabled ? 'create' : undefined);

  const start = (m: Mode) => {
    setMode(m);
    setStep(m === 'create' ? 'new' : 'current');
    setCurrent('');
    setPin('');
    setConfirm('');
    setPassword('');
    setError(undefined);
  };

  // Cada paso nuevo deja el teclado listo.
  useEffect(() => {
    const t = setTimeout(() => pinRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [step, mode]);

  const done = (message: string) => {
    haptics.success();
    void qc.invalidateQueries({ queryKey: ['engine-pin'] });
    toast(message);
    router.back();
  };

  const fail = (e: unknown, restartAt?: Step) => {
    haptics.error();
    setError(e instanceof ApiError ? e.message : 'No pudimos guardarlo. Inténtalo de nuevo.');
    if (restartAt) {
      setStep(restartAt);
      setCurrent('');
      setPin('');
      setConfirm('');
    }
  };

  const save = async (newPin: string) => {
    setBusy(true);
    try {
      await api.engine.setPin({ pin: newPin, currentPin: mode === 'change' ? current : undefined });
      done(mode === 'change' ? 'Clave cambiada' : 'Clave activada');
    } catch (e) {
      fail(e, mode === 'change' ? 'current' : 'new');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (input: { currentPin?: string; password?: string }) => {
    setBusy(true);
    try {
      await api.engine.removePin(input);
      done('Clave desactivada');
    } catch (e) {
      fail(e, input.currentPin !== undefined ? 'current' : undefined);
    } finally {
      setBusy(false);
    }
  };

  const onComplete = (v: string) => {
    setError(undefined);
    if (step === 'current') {
      if (mode === 'remove') void remove({ currentPin: v });
      else setStep('new');
      return;
    }
    if (step === 'new') {
      const problem = enginePinProblem(v);
      if (problem) {
        haptics.error();
        setError(problem);
        setPin('');
        return;
      }
      setStep('confirm');
      return;
    }
    if (v !== pin) {
      haptics.error();
      setError('Las claves no coinciden. Elige la clave de nuevo.');
      setPin('');
      setConfirm('');
      setStep('new');
      return;
    }
    void save(v);
  };

  const value = step === 'current' ? current : step === 'new' ? pin : confirm;
  const setValue = step === 'current' ? setCurrent : step === 'new' ? setPin : setConfirm;

  return (
    <Screen
      back
      dialog
      title={`Clave del ${cutName.lower}`}
      subtitle="Opcional. Si la activas, te la pedimos antes de bloquear o habilitar el motor, además de mantener presionado."
    >
      {isLoading || !status ? (
        <Skeleton height={120} r={radius.lg} />
      ) : !mode ? (
        <>
          <Card style={{ paddingVertical: space.xs }}>
            <ListRow icon={RefreshCw} title="Cambiar clave" onPress={() => start('change')} />
            <Divider />
            <ListRow
              icon={LockOpen}
              title="Desactivar clave"
              subtitle={`El ${cutName.lower} volverá a pedir solo mantener presionado.`}
              onPress={() => start('remove')}
            />
            <Divider />
            <ListRow
              icon={KeyRound}
              title="¿Olvidaste tu clave?"
              subtitle="Desactívala con la contraseña de tu cuenta y crea otra."
              onPress={() => start('forgot')}
            />
          </Card>
          {status.lockedUntil && (
            <AppText variant="caption" color="warningText" style={{ marginTop: space.sm }}>
              Por varios intentos fallidos, la clave está bloqueada por unos minutos. Puedes
              desactivarla con tu contraseña.
            </AppText>
          )}
        </>
      ) : mode === 'forgot' ? (
        <View style={styles.form}>
          <TextField
            label="Contraseña de tu cuenta"
            value={password}
            onChangeText={setPassword}
            secure
            autoComplete="password"
            textContentType="password"
            error={error}
            returnKeyType="done"
            onSubmitEditing={() => password && void remove({ password })}
          />
          <Button
            label="Desactivar clave"
            loading={busy}
            disabled={!password}
            onPress={() => void remove({ password })}
          />
          <Button label="Volver" variant="ghost" size="md" onPress={() => setMode(undefined)} />
        </View>
      ) : (
        <View style={styles.form}>
          <AppText variant="headline" center accessibilityLiveRegion="polite">
            {PROMPT[step]}
          </AppText>
          <PinInput
            ref={pinRef}
            value={value}
            onChange={(v) => {
              setValue(v);
              if (error) setError(undefined);
            }}
            onComplete={onComplete}
            label={PROMPT[step]}
            error={!!error}
            autoFocus
            disabled={busy}
          />
          <AppText
            variant="caption"
            color={error ? 'primaryText' : 'textMuted'}
            center
            accessibilityLiveRegion="polite"
            style={{ minHeight: 18 }}
          >
            {error ??
              (busy
                ? 'Guardando…'
                : step === 'new'
                  ? 'Evita 1234, 0000 o tu fecha de nacimiento.'
                  : ' ')}
          </AppText>
          {status.enabled && (
            <Button label="Volver" variant="ghost" size="md" onPress={() => setMode(undefined)} />
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.md },
});
