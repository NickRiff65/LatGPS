import { shouldSendEta } from '@/lib/route';
import { api } from '@/services/api';

/**
 * "Voy en camino" de una navegación: avisa al integrante al empezar, le manda la nueva hora de llegada
 * si cambia (sin llenarle el teléfono, ver `shouldSendEta`) y cierra el aviso al llegar o terminar.
 * Lo usan la ruta del teléfono y la del auto. Si falla la red no interrumpe la navegación.
 */
export class OnTheWayNotifier {
  private id?: string;
  private last?: { eta: number; at: number };
  /** Cada `start` abre una "sesión": si termina antes de que el servidor responda, se cierra igual. */
  private session = 0;

  get active() {
    return !!this.last;
  }

  start(memberId: string, etaMs: number) {
    this.end('cancelled');
    const session = ++this.session;
    this.last = { eta: etaMs, at: Date.now() };
    api.family
      .startOnTheWay(memberId, new Date(etaMs).toISOString())
      .then((o) => {
        if (session === this.session && this.last) this.id = o.id;
        // Ya se terminó mientras esperábamos: se cierra en el servidor también.
        else void api.family.endOnTheWay(o.id, 'cancelled').catch(() => undefined);
      })
      .catch(() => {
        if (session === this.session) this.last = undefined;
      });
  }

  update(etaMs: number) {
    const now = Date.now();
    if (!this.id || !shouldSendEta(this.last, etaMs, now)) return;
    this.last = { eta: etaMs, at: now };
    void api.family.updateOnTheWay(this.id, new Date(etaMs).toISOString()).catch(() => undefined);
  }

  end(status: 'arrived' | 'cancelled') {
    const id = this.id;
    this.id = this.last = undefined;
    this.session++;
    if (id) void api.family.endOnTheWay(id, status).catch(() => undefined);
  }
}
