import type { Vehicle } from '@/services/api/types';
import { alertTitle } from '../copy';

// Los íconos no importan aquí y su build .mjs no carga en Jest.
jest.mock('lucide-react-native', () => ({}));

const car = { plate: 'ABCD12', type: 'car', alias: 'Auto de la familia' } as Vehicle;

describe('textos de alertas', () => {
  it('usa el alias y el contexto del límite', () => {
    expect(alertTitle({ type: 'overspeed', value: 113, limit: 100 }, car)).toBe(
      'Auto de la familia superó 113 km/h · tu límite 100',
    );
  });

  it('sin alias usa el tipo y la patente con formato', () => {
    expect(alertTitle({ type: 'ignition_on' }, { ...car, alias: undefined })).toBe(
      'Tu auto AB·CD·12 encendió el motor',
    );
  });
});
