import { act, renderHook } from '@testing-library/react-native';

import { useInterpolatedPosition, type Pose } from '../useInterpolatedPosition';

const A: Pose = { latitude: -36.82, longitude: -73.05, heading: 0 };
const B: Pose = { latitude: -36.81, longitude: -73.05, heading: 0 };

describe('useInterpolatedPosition', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('se desliza de una lectura a la siguiente cuando hay cuadros', async () => {
    // Cuadros cada 16 ms con los timers falsos.
    jest
      .spyOn(globalThis, 'requestAnimationFrame')
      .mockImplementation((cb) => setTimeout(() => cb(Date.now()), 16) as unknown as number);
    const { result, rerender } = await renderHook(
      ({ t }: { t: Pose }) => useInterpolatedPosition(t, 1000),
      { initialProps: { t: A } },
    );
    expect(result.current).toEqual(A);

    await rerender({ t: B });
    await act(() => jest.advanceTimersByTime(500));
    const mid = result.current!.latitude;
    expect(mid).toBeGreaterThan(A.latitude);
    expect(mid).toBeLessThan(B.latitude); // a mitad de camino: no saltó

    await act(() => jest.advanceTimersByTime(600));
    expect(result.current!.latitude).toBeCloseTo(B.latitude, 6);
  });

  it('sin cuadros (segundo plano, pestaña oculta) igual llega a la posición nueva', async () => {
    jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(() => 0);
    const { result, rerender } = await renderHook(
      ({ t }: { t: Pose }) => useInterpolatedPosition(t, 1000),
      { initialProps: { t: A } },
    );
    await rerender({ t: B });
    await act(() => jest.advanceTimersByTime(350));
    expect(result.current).toEqual(B);
  });
});
