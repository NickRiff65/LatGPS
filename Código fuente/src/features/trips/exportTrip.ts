import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { formatDuration, formatKm, formatTime, formatPlate } from '@/lib/format';
import type { Trip, Vehicle } from '@/services/api/types';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Genera un PDF con el resumen y la lista de viajes, con la tipografía y colores de la marca. */
export async function exportTripsPdf(vehicle: Vehicle, label: string, trips: Trip[]) {
  const km = trips.reduce((s, t) => s + t.distanceKm, 0);
  const ms = trips.reduce((s, t) => s + (new Date(t.end).getTime() - new Date(t.start).getTime()), 0);
  const rows = trips
    .map(
      (t) => `<tr><td>${formatTime(t.start)} → ${formatTime(t.end)}</td><td>${esc(t.startAddress ?? '')}<br/><span>${esc(
        t.endAddress ?? '',
      )}</span></td><td>${formatKm(t.distanceKm)}</td><td>${t.maxSpeed} km/h</td></tr>`,
    )
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"/>
  <style>
    body{font-family:Archivo,Arial,sans-serif;color:#1D1D1B;padding:32px}
    h1{font-size:28px;margin:0 0 4px;letter-spacing:-.5px} .muted{color:#5A5A56}
    .bar{height:6px;background:#CA181A;width:64px;margin:16px 0 24px}
    .kpis{display:flex;gap:24px;margin-bottom:24px} .kpis b{display:block;font-size:22px}
    table{width:100%;border-collapse:collapse;font-size:13px} td{padding:10px 6px;border-bottom:1px solid #E6E5E1;vertical-align:top}
    td span{color:#5A5A56}
  </style></head><body>
  <h1>${esc(vehicle.alias ?? 'Recorrido')} · ${formatPlate(vehicle.plate)}</h1>
  <div class="muted">${esc(label)}</div><div class="bar"></div>
  <div class="kpis"><div><b>${formatKm(km)}</b>recorridos</div><div><b>${formatDuration(ms)}</b>en marcha</div><div><b>${trips.length}</b>viajes</div></div>
  <table>${rows}</table>
  <p class="muted" style="margin-top:32px;font-size:11px">Generado con la app LATGPS · Protegemos lo que más valoras</p>
  </body></html>`;
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Compartir recorrido', UTI: 'com.adobe.pdf' });
  }
}
