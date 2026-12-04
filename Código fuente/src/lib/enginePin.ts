/**
 * Clave opcional del corta corriente: 4 dígitos que se piden antes de bloquear o habilitar el motor.
 * La valida el servidor (nunca se guarda en el teléfono); aquí solo se revisa que no sea obvia.
 */
export const ENGINE_PIN_LENGTH = 4;

/** Intentos fallidos antes de que el servidor bloquee la clave por un rato. */
export const ENGINE_PIN_MAX_ATTEMPTS = 5;
export const ENGINE_PIN_LOCK_MS = 15 * 60 * 1000;

/** Por qué una clave nueva no sirve, o undefined si está bien. */
export function enginePinProblem(pin: string): string | undefined {
  if (!new RegExp(`^\\d{${ENGINE_PIN_LENGTH}}$`).test(pin))
    return `La clave tiene ${ENGINE_PIN_LENGTH} números.`;
  if (/^(\d)\1+$/.test(pin)) return 'Elige una clave que no repita el mismo número.';
  const digits = [...pin].map(Number);
  const step = digits[1] - digits[0];
  if (Math.abs(step) === 1 && digits.every((d, i) => i === 0 || d - digits[i - 1] === step))
    return 'Elige una clave que no sea una escalera (como 1234).';
  return undefined;
}
