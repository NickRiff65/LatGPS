import {
  familyNotification,
  sampleVehicleNotification,
  vehicleNotification,
} from '../notificationCatalog';

describe('notificaciones del teléfono', () => {
  it('movimiento con motor apagado: crítica, con botón de bloquear si el plan lo incluye', () => {
    const n = vehicleNotification('movement_engine_off', {
      who: 'Auto de la familia',
      address: 'Av. Paicaví 2900',
      time: '03:12',
      canBlock: true,
    });
    expect(n.title).toBe('Auto de la familia se está moviendo con el motor apagado');
    expect(n.body).toBe('Puede ser una grúa o un intento de robo. Av. Paicaví 2900 · 03:12');
    expect(n).toMatchObject({
      channel: 'security',
      priority: 'critical',
      category: 'vehicle_security',
    });
    expect(vehicleNotification('movement_engine_off', { who: 'X' }).category).toBe('vehicle');
  });

  it('exceso de velocidad con el límite', () => {
    const n = sampleVehicleNotification('overspeed', 'Camioneta', false, 100);
    expect(n.title).toBe('Camioneta va a 113 km/h');
    expect(n.body).toBe('Tu límite es 100 km/h · Av. Paicaví 2900, Concepción · 14:32');
  });

  it('SOS de la familia va por el canal de emergencias', () => {
    const n = familyNotification('sos', { name: 'Sofía' });
    expect(n).toMatchObject({
      title: 'SOS de Sofía',
      channel: 'sos',
      priority: 'critical',
      category: 'family_sos',
    });
  });

  it('no llegó a la hora', () => {
    expect(
      familyNotification('late', { name: 'Tomás', zone: 'Colegio', expectedAt: '08:15' }).body,
    ).toBe('Debía llegar a las 08:15. Toca para ver dónde está.');
  });
});
