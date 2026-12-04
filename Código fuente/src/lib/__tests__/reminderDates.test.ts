import { noticeDays, noticeLabel, plateDigit, suggestedDueDate } from '../reminderDates';

const key = (d?: Date) =>
  d &&
  `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;

describe('fechas sugeridas de vencimientos', () => {
  const today = new Date(2026, 10, 16); // 16 de noviembre de 2026

  it('lee el último dígito de la patente', () => {
    expect(plateDigit('ABCD12')).toBe(2);
    expect(plateDigit('AB·12·34')).toBe(4);
    expect(plateDigit('ABCD')).toBeUndefined();
  });

  it('permiso de circulación y SOAP: el próximo 31 de marzo', () => {
    expect(key(suggestedDueDate('permiso_circulacion', 'ABCD12', today)?.date)).toBe('2027-03-31');
    expect(key(suggestedDueDate('soap', undefined, new Date(2026, 1, 1))?.date)).toBe('2026-03-31');
  });

  it('revisión técnica: fin del mes que toca según el dígito', () => {
    // Termina en 2 → mayo; ya pasó este año, así que el próximo.
    const s = suggestedDueDate('revision_tecnica', 'ABCD12', today);
    expect(key(s?.date)).toBe('2027-05-31');
    expect(s?.reason).toContain('terminada en 2');
    // Termina en 8 → noviembre: todavía no termina el mes.
    expect(key(suggestedDueDate('revision_tecnica', 'ABCD18', today)?.date)).toBe('2026-11-30');
  });

  it('la licencia no tiene fecha sugerida', () => {
    expect(suggestedDueDate('licencia', undefined, today)).toBeUndefined();
  });
});

describe('avisos de vencimientos', () => {
  it('describe los días elegidos', () => {
    expect(noticeLabel([1, 30, 7, 15])).toBe('30, 15, 7 y 1 día antes');
    expect(noticeLabel([30, 7])).toBe('30 y 7 días antes');
    expect(noticeLabel([7])).toBe('7 días antes');
  });

  it('los recordatorios antiguos traen un solo aviso', () => {
    expect(noticeDays({ notifyDaysBefore: 15 })).toEqual([15]);
    expect(noticeDays({ notifyDaysBefore: 30, notifyDays: [1, 30, 7] })).toEqual([30, 7, 1]);
  });
});
