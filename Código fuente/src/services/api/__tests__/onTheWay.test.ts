import { useSession } from '@/store/session';

import { mockApi } from '../mockAdapter';

/** "Voy en camino" de punta a punta con los datos simulados: quien maneja avisa, el integrante lo ve. */
describe('Voy en camino (modo simulado)', () => {
  const signInAs = async (email: string) => {
    const session = await mockApi.auth.login(email, 'demo1234');
    useSession.setState({ status: 'signedIn', session, locked: false });
  };

  it('el integrante ve quién viene y a qué hora, hasta que llega', async () => {
    const eta = new Date(Date.now() + 15 * 60_000).toISOString();

    await signInAs('familia@latgps.cl');
    const o = await mockApi.family.startOnTheWay('m_sofia', eta);
    expect(o).toMatchObject({ memberId: 'm_sofia', status: 'active', eta });

    await signInAs('sofia@latgps.cl');
    const mine = await mockApi.family.myOnTheWay();
    expect(mine).toHaveLength(1);
    expect(mine[0].byName).toBeTruthy();

    // Otro integrante no lo ve.
    await signInAs('tomas@latgps.cl');
    expect(await mockApi.family.myOnTheWay()).toHaveLength(0);

    // Se atrasa: nueva hora. Después llega: deja de mostrarse.
    await signInAs('familia@latgps.cl');
    const later = new Date(Date.now() + 20 * 60_000).toISOString();
    await mockApi.family.updateOnTheWay(o.id, later);
    await signInAs('sofia@latgps.cl');
    expect((await mockApi.family.myOnTheWay())[0].eta).toBe(later);

    await signInAs('familia@latgps.cl');
    await mockApi.family.endOnTheWay(o.id, 'arrived');
    await signInAs('sofia@latgps.cl');
    expect(await mockApi.family.myOnTheWay()).toHaveLength(0);
  }, 20_000);

  it('uno activo por integrante: el nuevo reemplaza al anterior', async () => {
    await signInAs('familia@latgps.cl');
    const eta = new Date(Date.now() + 10 * 60_000).toISOString();
    await mockApi.family.startOnTheWay('m_tomas', eta);
    await mockApi.family.startOnTheWay('m_tomas', eta);
    await signInAs('tomas@latgps.cl');
    expect(await mockApi.family.myOnTheWay()).toHaveLength(1);
  }, 20_000);
});
