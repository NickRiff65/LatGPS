import { enginePinProblem } from '../enginePin';

describe('clave del corta corriente', () => {
  it('acepta 4 números no obvios', () => {
    expect(enginePinProblem('2580')).toBeUndefined();
    expect(enginePinProblem('9137')).toBeUndefined();
  });

  it('exige exactamente 4 números', () => {
    expect(enginePinProblem('123')).toMatch(/4 números/);
    expect(enginePinProblem('12345')).toMatch(/4 números/);
    expect(enginePinProblem('12a4')).toMatch(/4 números/);
  });

  it('rechaza números repetidos y escaleras', () => {
    expect(enginePinProblem('0000')).toMatch(/repita/);
    expect(enginePinProblem('1234')).toMatch(/escalera/);
    expect(enginePinProblem('9876')).toMatch(/escalera/);
    expect(enginePinProblem('1357')).toBeUndefined();
  });
});
