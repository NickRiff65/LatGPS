import {
  HybridAutoPlay,
  ListTemplate,
  MapTemplate,
  setIconFont,
  type ImageButton,
  type MapHeaderActions,
  type MultiSection,
} from '@iternio/react-native-auto-play';

import { formatPlate } from '@/lib/format';
import { api, type GeofenceIcon, type LatLng } from '@/services/api';
import { useSession } from '@/store/session';
import { useUiStore } from '@/store/ui';
import { CarMap } from './CarMap';
import { carNavigation, type CarTarget } from './carNavigation';
import { LUCIDE_FONT, LUCIDE_GLYPHS, type CarGlyphName } from './glyphs';

const glyph = (name: CarGlyphName) => ({ type: 'glyph' as const, name, color: 'default' as const });

/** La sesión vive en el llavero del teléfono; si el auto abrió la app, todavía no está cargada. */
async function ensureSession() {
  if (!useUiStore.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const off = useUiStore.persist.onFinishHydration(() => {
        off();
        resolve();
      });
    });
  }
  const s = useSession.getState();
  if (s.status === 'loading') await s.hydrate(useUiStore.getState().biometricEnabled);
}

/** Aviso a pantalla completa como raíz (el `MessageTemplate` no puede ser raíz): una lista de una fila. */
function showMessage(message: string) {
  void new ListTemplate({
    title: { text: 'LATGPS' },
    sections: { type: 'default', items: [{ type: 'text', title: { text: message } }] },
  }).setRootTemplate();
}

const ZONE_GLYPH: Record<GeofenceIcon, CarGlyphName> = {
  home: 'house',
  work: 'briefcase',
  school: 'school',
  pin: 'map-pin',
};

/** Tus lugares (zonas seguras), integrantes con ubicación y vehículos, para elegir a dónde ir. */
async function openDestinations() {
  const list = new ListTemplate({ title: { text: '¿A dónde vas?' } });
  await list.push();

  const sections: MultiSection<ListTemplate>[] = [];
  const go = (target: CarTarget) => {
    void HybridAutoPlay.popToRootTemplate();
    void carNavigation.start(target);
  };

  try {
    const zones = await api.family.safeZones();
    const items = zones.map((z) => ({
      type: 'default' as const,
      title: { text: z.name },
      image: glyph(ZONE_GLYPH[z.icon]),
      onPress: () => go({ name: z.name, point: z.center }),
    }));
    if (items.length) sections.push({ type: 'default', title: 'Tus lugares', items });
  } catch {
    // Sin familia en el plan o sin conexión: sin lugares.
  }

  try {
    const [members, positions] = await Promise.all([api.family.members(), api.family.positions()]);
    const at = (id: string) => positions.find((p) => p.memberId === id);
    const items = members
      .filter((m) => at(m.id))
      .map((m) => {
        const p = at(m.id)!;
        return {
          type: 'default' as const,
          title: { text: m.name },
          detailedText: p.address ? { text: p.address } : undefined,
          image: glyph('users'),
          onPress: () =>
            go({
              name: m.name,
              point: [p.lat, p.lng],
              memberId: m.id,
              refresh: async () => {
                const q = (await api.family.positions()).find((x) => x.memberId === m.id);
                return q ? ([q.lat, q.lng] as LatLng) : undefined;
              },
            }),
        };
      });
    if (items.length) sections.push({ type: 'default', title: 'Familia', items });
  } catch {
    // Sin familia en el plan o sin conexión: solo vehículos.
  }

  try {
    const vehicles = await api.vehicles.list();
    const withPos = await Promise.all(
      vehicles.map(async (v) => ({
        v,
        p: await api.vehicles.lastPosition(v.id).catch(() => undefined),
      })),
    );
    const items = withPos
      .filter((x) => x.p)
      .map(({ v, p }) => {
        const name = v.alias ?? formatPlate(v.plate);
        return {
          type: 'default' as const,
          title: { text: name },
          detailedText: p!.address ? { text: p!.address } : undefined,
          image: glyph('car'),
          onPress: () =>
            go({
              name,
              point: [p!.lat, p!.lng],
              refresh: async () => {
                const q = await api.vehicles.lastPosition(v.id);
                return [q.lat, q.lng] as LatLng;
              },
            }),
        };
      });
    if (items.length) sections.push({ type: 'default', title: 'Vehículos', items });
  } catch {
    // Sin conexión: la lista queda con lo que haya.
  }

  if (!sections.length) {
    sections.push({
      type: 'default',
      title: 'Sin destinos',
      items: [{ type: 'text', title: { text: 'No hay ubicaciones para mostrar ahora.' } }],
    });
  }
  await list.updateSections(sections);
}

function showMap() {
  const destinationsButton: ImageButton<MapTemplate> = {
    type: 'image',
    image: glyph('map-pin'),
    onPress: () => void openDestinations(),
  };
  const voiceButton = (): ImageButton<MapTemplate> => ({
    type: 'image',
    image: glyph(carNavigation.voice ? 'volume-2' : 'volume-x'),
    onPress: (t) => {
      carNavigation.setVoice(!carNavigation.voice);
      void t.setHeaderActions(headerActions());
    },
  });
  const headerActions = (): MapHeaderActions<MapTemplate> => ({
    android: [destinationsButton, voiceButton()],
    ios: {
      leadingNavigationBarButtons: [destinationsButton],
      trailingNavigationBarButtons: [voiceButton()],
    },
  });

  const map = new MapTemplate({
    component: CarMap,
    headerActions: headerActions(),
    onStopNavigation: () => carNavigation.stop(),
    // Android Auto pide simular el viaje en sus pruebas.
    onAutoDriveEnabled: () => carNavigation.simulate(),
  });
  carNavigation.attach(map);
  void map.setRootTemplate().then(() => carNavigation.showMyLocation());
}

/**
 * LATGPS en la pantalla del auto (Android Auto; CarPlay cuando Apple apruebe el permiso de navegación).
 * Al conectar: el mapa con tu posición y "¿A dónde vas?" (familia y vehículos); al elegir, la ruta
 * guiada con las tarjetas del auto, el tiempo de llegada y la voz. Se llama una vez al iniciar la app
 * (`index.js`) y solo donde la librería nativa existe (no en Expo Go ni en web).
 */
export function registerCar() {
  setIconFont(LUCIDE_FONT, LUCIDE_GLYPHS);

  HybridAutoPlay.addListener('didConnect', (sessionId) => {
    void (async () => {
      await ensureSession();
      // Si se desconectó mientras esperábamos, los templates de esa sesión ya no existen.
      if (HybridAutoPlay.getCurrentSessionId() !== sessionId) return;
      const { status, session, locked } = useSession.getState();
      if (status !== 'signedIn' || !session) {
        showMessage('Abre LATGPS en tu teléfono e inicia sesión para usarlo en el auto.');
      } else if (locked) {
        showMessage('Desbloquea LATGPS en tu teléfono para usarlo en el auto.');
      } else if (session.user.role === 'member') {
        showMessage('La navegación en el auto es para la cuenta que administra la familia.');
      } else {
        showMap();
      }
    })();
  });
  HybridAutoPlay.addListener('didDisconnect', () => carNavigation.detach());
}
