import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

import {
  emergencyCardRows,
  emergencyCardText,
  RELATION_LABEL,
  type EmergencyContactLine,
} from '@/lib/family';
import { isotipoSvg, logotipoSvg } from '@/components/Logo';
import { askChoice } from '@/lib/confirm';
import { COUNTRIES, formatPhone } from '@/lib/format';
import type { Country, FamilyMember, FamilyRelation } from '@/services/api/types';
import { toast } from '@/store/ui';

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Titular de la cuenta (quien contrató): no es un integrante de la lista, pero es el primero a quien llamar. */
/** Persona de la ficha: un integrante o el titular (sin relación: se muestra "Titular de la cuenta"). */
export type CardPerson = Pick<FamilyMember, 'name' | 'profile'> & { relation?: FamilyRelation };

export type FamilyHolder = { name: string; country: Country; phone?: string };

const dialed = (country: Country, raw: string) =>
  `${COUNTRIES[country].dial} ${formatPhone(country, raw)}`;

/**
 * A quién llamar: el titular (si dejó su celular en Cuenta), los demás administradores con teléfono
 * y, si no es la misma persona, el integrante.
 */
export function emergencyContactsFor(
  member: FamilyMember,
  family: FamilyMember[],
  holder?: FamilyHolder,
): EmergencyContactLine[] {
  const list: EmergencyContactLine[] = [];
  if (holder?.phone)
    list.push({
      name: holder.name,
      role: 'administra la familia',
      phone: dialed(holder.country, holder.phone),
    });
  for (const m of family) {
    // La relación ("pareja") es respecto del titular, no de quien tiene la ficha: se indica el rol.
    if (m.id !== member.id && m.admin && m.phone)
      list.push({ name: m.name, role: 'administra la familia', phone: dialed(m.country, m.phone) });
  }
  if (holder && !list.length)
    list.push({ name: holder.name, role: 'administra la familia', phone: 'por la app LATGPS' });
  if (member.phone)
    list.push({
      name: member.name,
      role: 'su celular',
      phone: dialed(member.country, member.phone),
    });
  return list;
}

/**
 * Comparte la ficha como mensaje (WhatsApp, SMS, correo…). En un navegador sin menú de compartir
 * (computador) la copia al portapapeles. Devuelve qué hizo, para avisar.
 */
export async function shareEmergencyText(
  member: CardPerson,
  contacts: EmergencyContactLine[],
): Promise<'shared' | 'copied'> {
  const message = emergencyCardText(member, contacts);
  const nav = globalThis.navigator as Navigator | undefined;
  if (Platform.OS === 'web' && !nav?.share) {
    await nav?.clipboard?.writeText(message);
    return 'copied';
  }
  await Share.share({ title: `Ficha de emergencia de ${member.name}`, message });
  return 'shared';
}

/** Lo que un paramédico necesita ver primero: va destacado en rojo suave. */
const URGENT = ['Alergias', 'Enfermedades', 'Remedios'];

/**
 * Ficha de emergencia con la marca LATGPS (logo oficial, rojo #CA181A, trapecio de la "A", Archivo),
 * en HTML para pasarla a PDF o imprimirla. Tamaño carta/A4, sin encabezado ni pie del navegador.
 */
function emergencyCardHtml(member: CardPerson, contacts: EmergencyContactLine[]) {
  const rows = emergencyCardRows(member);
  const urgent = rows.filter(([k]) => URGENT.includes(k));
  const rest = rows.filter(([k]) => !URGENT.includes(k));
  const today = new Date().toLocaleDateString('es-CL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const box = ([k, v]: [string, string]) =>
    `<div class="box"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`;

  return `<!doctype html><html lang="es-CL"><head><meta charset="utf-8"/>
  <title>${esc(pdfName(member))}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&display=swap" rel="stylesheet"/>
  <style>
    @page{size:auto;margin:0}
    *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    html,body{margin:0;background:#fff}
    body{font-family:Archivo,'Arial Narrow',Arial,sans-serif;color:#1D1D1B;font-size:14px;line-height:1.35}
    .page{display:flex;flex-direction:column}
    .band{height:10px;background:#CA181A}
    .head{display:flex;align-items:center;justify-content:space-between;padding:26px 44px 0}
    .date{color:#5A5A56;font-size:11px;text-align:right}
    .hero{padding:26px 44px 8px}
    .tag{display:inline-block;background:#CA181A;color:#fff;font-weight:800;font-stretch:75%;letter-spacing:1.5px;
      font-size:13px;padding:8px 26px 7px;clip-path:polygon(12px 0,calc(100% - 12px) 0,100% 100%,0 100%)}
    h1{font-size:46px;line-height:1;font-weight:800;font-stretch:75%;letter-spacing:-.5px;margin:16px 0 4px}
    .sub{color:#5A5A56;font-size:15px}
    main{padding:0 44px;flex:1}
    h2{font-size:12px;font-weight:700;letter-spacing:1.2px;color:#5A5A56;text-transform:uppercase;margin:22px 0 8px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .box{border:1px solid #E6E5E1;border-radius:10px;padding:10px 12px}
    .box .k{font-size:11px;color:#5A5A56;text-transform:uppercase;letter-spacing:.6px}
    .box .v{font-size:15px;font-weight:700;margin-top:2px}
    .urgent{display:grid;gap:8px}
    .urgent .box{background:#FBEAEA;border:0;border-left:5px solid #CA181A;border-radius:6px}
    .urgent .box .v{font-size:17px}
    .empty{color:#5A5A56;font-style:italic}
    .calls{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .call{background:#1D1D1B;color:#fff;border-radius:10px;padding:12px 14px}
    .call .n{font-weight:700;font-size:15px} .call .r{color:#BDBCB7;font-size:11px}
    .call .p{font-size:20px;font-weight:800;font-stretch:80%;font-variant-numeric:tabular-nums;margin-top:4px;letter-spacing:.3px}
    .sos{margin-top:10px;font-size:12px;color:#5A5A56}
    .sos b{color:#1D1D1B}
    footer{display:flex;align-items:center;gap:10px;margin:28px 44px 0;padding:14px 0 26px;border-top:1px solid #E6E5E1;
      font-size:10.5px;color:#5A5A56}
  </style></head><body><div class="page">
  <div class="band"></div>
  <div class="head">${logotipoSvg(150)}<div class="date">Actualizada el ${esc(today)}</div></div>
  <section class="hero">
    <span class="tag">FICHA DE EMERGENCIA</span>
    <h1>${esc(member.name)}</h1>
    <div class="sub">${esc(member.relation ? RELATION_LABEL[member.relation] : 'Titular de la cuenta')}</div>
  </section>
  <main>
    ${
      urgent.length
        ? `<h2>Lo más importante</h2><div class="urgent">${urgent.map(box).join('')}</div>`
        : ''
    }
    ${rest.length ? `<h2>Datos</h2><div class="grid">${rest.map(box).join('')}</div>` : ''}
    ${rows.length ? '' : '<p class="empty">Sin datos médicos registrados.</p>'}
    ${
      contacts.length
        ? `<h2>En caso de emergencia llamar a</h2><div class="calls">${contacts
            .map(
              (c) =>
                `<div class="call"><div class="n">${esc(c.name)}</div><div class="r">${esc(c.role)}</div><div class="p">${esc(c.phone)}</div></div>`,
            )
            .join('')}</div>`
        : ''
    }
    <p class="sos">Emergencias: <b>Ambulancia SAMU 131</b> · <b>Carabineros 133</b> · <b>Bomberos 132</b> · Central LATGPS <b>+56 9 4467 7659</b></p>
  </main>
  <footer>${isotipoSvg(26)}<span>Ficha generada con la app LATGPS · Contiene datos de salud: compártela solo con quien la necesite.</span></footer>
  </div></body></html>`;
}

/** Nombre del archivo (y del documento al guardarlo como PDF desde el navegador). */
const pdfName = (member: CardPerson) => `Ficha de emergencia - ${member.name}`;

/**
 * Web: expo-print imprime la página entera de la app. Para imprimir solo la ficha se carga en un marco
 * invisible y se imprime ese marco; el título del documento queda como nombre del PDF.
 */
function printOnWeb(html: string) {
  const doc = (globalThis as { document?: Document }).document;
  if (!doc) return;
  const frame = doc.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  doc.body.appendChild(frame);
  const win = frame.contentWindow;
  if (!win) return frame.remove();
  win.document.open();
  win.document.write(html);
  win.document.close();
  // Quitar el marco después de cerrar el diálogo (afterprint), con un respaldo por si el navegador no lo avisa.
  const cleanup = () => setTimeout(() => frame.remove(), 500);
  win.addEventListener('afterprint', cleanup, { once: true });
  setTimeout(() => {
    win.focus();
    win.print();
  }, 50);
  setTimeout(() => frame.isConnected && frame.remove(), 60_000);
}

/**
 * Ficha en PDF: descargar (en el teléfono, se guarda en Archivos, Drive o se envía) o imprimir.
 * En web las dos opciones abren el diálogo del navegador; para descargar, se elige "Guardar como PDF".
 */
export async function emergencyPdf(
  member: CardPerson,
  contacts: EmergencyContactLine[],
  action: 'download' | 'print',
) {
  const html = emergencyCardHtml(member, contacts);
  if (Platform.OS === 'web') return printOnWeb(html);
  if (action === 'print') return Print.printAsync({ html });
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: pdfName(member),
      UTI: 'com.adobe.pdf',
    });
  }
}

/** Pregunta si descargar o imprimir la ficha en PDF. */
export function askEmergencyPdf(member: CardPerson, contacts: EmergencyContactLine[]) {
  const run = (action: 'download' | 'print') =>
    void emergencyPdf(member, contacts, action).catch(() =>
      toast('No pudimos generar el PDF. Inténtalo de nuevo.', 'error'),
    );
  // En web las dos opciones abren el diálogo del navegador: se avisa antes cómo guardarla.
  const hint =
    Platform.OS === 'web'
      ? 'Para descargarla, en el diálogo de impresión elige "Guardar como PDF".'
      : undefined;
  askChoice(`Ficha de ${member.name} en PDF`, hint, [
    { label: 'Descargar PDF', onPress: () => run('download') },
    { label: 'Imprimir', onPress: () => run('print') },
    { label: 'Cancelar', style: 'cancel' },
  ]);
}
