#!/usr/bin/env node
/**
 * Arma las páginas públicas de Términos, Privacidad y Eliminar cuenta desde docs/legal/*.md.
 *
 *   node scripts/build-legal.mjs            → web-legal/ con aviso de BORRADOR (para que lo revise el abogado)
 *   node scripts/build-legal.mjs --final    → sin aviso; falla si queda algún dato por completar ([ ... ])
 *
 * Resultado: web-legal/terminos/index.html, web-legal/privacidad/index.html,
 * web-legal/eliminar-cuenta/index.html (se suben tal cual a latgps.com: quedan en /terminos, /privacidad…),
 * y src/features/auth/legalText.ts (el mismo texto, desplegable en la pantalla de aceptación de la app).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FINAL = process.argv.includes('--final');
const PAGES = [
  { md: 'terminos.md', slug: 'terminos', title: 'Términos de uso', app: 'terms' },
  { md: 'privacidad.md', slug: 'privacidad', title: 'Política de privacidad', app: 'privacy' },
  { md: 'eliminar-cuenta.md', slug: 'eliminar-cuenta', title: 'Eliminar tu cuenta' },
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Texto en línea: código, negrita, enlaces y datos por completar ([RAZÓN SOCIAL]). */
function inline(s) {
  const codes = [];
  let t = esc(s).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  t = t
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\[([^\]]+)\](?!\()/g, '<mark title="Dato por completar">[$1]</mark>');
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
}

/** Markdown simple → HTML (títulos, párrafos, listas, tablas y citas). Suficiente para estos textos. */
function render(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let para = [];
  let list = null;
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`);
    list = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*$/.test(line)) {
      flushPara();
      flushList();
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      flushPara();
      flushList();
      const n = h[1].length;
      out.push(`<h${n}>${inline(h[2])}</h${n}>`);
      continue;
    }
    if (line.startsWith('|')) {
      flushPara();
      flushList();
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      i--;
      const cells = (r) => r.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
      const [head, , ...body] = rows;
      out.push(
        `<div class="table"><table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
      continue;
    }
    const li = line.match(/^\s*[-*]\s+(.*)$/);
    if (li) {
      flushPara();
      (list ??= []).push(li[1]);
      continue;
    }
    if (list && /^\s{2,}\S/.test(line)) {
      list[list.length - 1] += ` ${line.trim()}`;
      continue;
    }
    if (line.startsWith('>')) {
      flushPara();
      flushList();
      const quote = [];
      while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''));
      i--;
      out.push(`<blockquote>${inline(quote.join(' '))}</blockquote>`);
      continue;
    }
    flushList();
    para.push(line.trim());
  }
  flushPara();
  flushList();
  return out.join('\n');
}

const CSS = `
:root{--bg:#fff;--fg:#1D1D1B;--muted:#5f5f5a;--line:#e4e4df;--red:#CA181A;--mark:#fff1c2;--surface:#f6f6f3}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--fg:#f2f2ee;--muted:#a9a9a3;--line:#2c2c2a;--mark:#4a3d10;--surface:#1d1d1b}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 Archivo,system-ui,-apple-system,"Segoe UI",sans-serif}
header{border-bottom:1px solid var(--line)}
.bar{max-width:760px;margin:0 auto;padding:16px;display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:.02em}
.bar svg{flex:none}
main{max-width:760px;margin:0 auto;padding:24px 16px 64px}
h1{font-size:clamp(28px,6vw,40px);line-height:1.1;margin:8px 0 4px;letter-spacing:-.02em}
h2{font-size:20px;margin:36px 0 8px}h3{font-size:17px;margin:24px 0 6px}
p,li{color:var(--fg)}a{color:var(--red)}
ul{padding-left:20px}li{margin:4px 0}
code{font:14px ui-monospace,Menlo,Consolas,monospace;background:var(--surface);padding:1px 5px;border-radius:4px}
mark{background:var(--mark);color:inherit;border-radius:3px;padding:0 2px}
blockquote{margin:16px 0;padding:12px 16px;border-left:3px solid var(--red);background:var(--surface);border-radius:0 8px 8px 0}
.table{overflow-x:auto;margin:16px 0;border:1px solid var(--line);border-radius:10px}
table{border-collapse:collapse;width:100%;font-size:14px;line-height:1.45}
th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid var(--line)}
th{background:var(--surface);font-weight:700}tr:last-child td{border-bottom:0}
.draft{background:var(--red);color:#fff;padding:10px 16px;text-align:center;font-weight:700;font-size:14px}
.cta{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0}
.cta a{display:inline-flex;align-items:center;min-height:48px;padding:0 20px;border-radius:999px;font-weight:700;text-decoration:none}
.cta .wa{background:var(--red);color:#fff}.cta .mail{border:1px solid var(--line);color:var(--fg)}
footer{max-width:760px;margin:0 auto;padding:24px 16px 48px;border-top:1px solid var(--line);color:var(--muted);font-size:14px}
footer a{color:var(--muted);margin-right:16px}
`;

const LOGO = `<svg width="28" height="19" viewBox="0 0 132 88" aria-hidden="true"><polygon fill="#CA181A" points="0 88 56.32 0 75.68 0 132 88 98.56 88 66 34.32 33.44 88 0 88"/><polygon fill="#CA181A" points="66 47.52 85.64 81.89 66 72.89 46.36 81.89 66 47.52"/></svg>`;

const MAIL = 'mailto:contacto@latgps.com?subject=' + encodeURIComponent('Eliminar mi cuenta');
const WA = 'https://wa.me/56944677659?text=' + encodeURIComponent('Quiero eliminar mi cuenta de LATGPS');

/** Texto plano (sin marcas de Markdown) para la app. */
const plain = (s) =>
  s
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1');

/** Markdown → bloques para la app. Las tablas pasan a viñetas: "Datos: para qué (de dónde)". */
function blocks(md) {
  const out = [];
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let para = [];
  const flush = () => {
    if (para.length) out.push({ t: 'p', text: plain(para.join(' ')) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      flush();
      continue;
    }
    const h = line.match(/^(#{2,3})\s+(.*)$/);
    if (h) {
      flush();
      out.push({ t: h[1].length === 2 ? 'h2' : 'h3', text: plain(h[2]) });
      continue;
    }
    if (line.startsWith('|')) {
      flush();
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      i--;
      const cells = (r) => r.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => plain(c.trim()));
      for (const r of rows.slice(2)) {
        const [a, b, c] = cells(r);
        out.push({ t: 'li', text: `${a}: ${b}${c ? ` (${c.charAt(0).toLowerCase()}${c.slice(1)})` : ''}.` });
      }
      continue;
    }
    const li = line.match(/^\s*[-*]\s+(.*)$/);
    if (li) {
      flush();
      out.push({ t: 'li', text: plain(li[1]) });
      continue;
    }
    if (/^\s{2,}\S/.test(line) && out.length && out[out.length - 1].t === 'li' && !para.length) {
      out[out.length - 1].text += ` ${plain(line.trim())}`;
      continue;
    }
    if (line.startsWith('>')) {
      flush();
      out.push({ t: 'note', text: plain(line.replace(/^>\s?/, '')) });
      continue;
    }
    para.push(line.trim());
  }
  flush();
  return out;
}

const appText = {};
let missing = 0;
for (const p of PAGES) {
  let md = readFileSync(join(root, 'docs/legal', p.md), 'utf8');
  // Fuera la nota interna del borrador (la cita al inicio) y el título (va aparte).
  md = md.replace(/^>\s?\*\*BORRADOR[\s\S]*?\n(?!>)/m, '').replace(/^#\s+.*\n/, '');
  const todo = (md.replace(/\[[^\]]+\]\(/g, '').match(/\[[^\]]+\]/g) ?? []).length;
  missing += todo;
  if (todo) console.log(`${p.slug}: ${todo} dato(s) por completar`);

  let body = render(md);
  // Eliminar cuenta: botones directos (WhatsApp y correo) antes de "Qué se borra".
  if (p.slug === 'eliminar-cuenta')
    body = body.replace(
      '<h2>Qué se borra</h2>',
      `<div class="cta"><a class="wa" href="${WA}">Pedir por WhatsApp</a><a class="mail" href="${MAIL}">Pedir por correo</a></div>\n<h2>Qué se borra</h2>`,
    );

  const html = `<!doctype html>
<html lang="es-CL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.title} · LATGPS</title>
<meta name="description" content="${p.title} de la app LATGPS (rastreo GPS de vehículos y familia).">
${FINAL ? '' : '<meta name="robots" content="noindex">'}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body>
${FINAL ? '' : '<div class="draft" role="note">BORRADOR para revisión legal · no publicar todavía</div>'}
<header><div class="bar">${LOGO}<span>LATGPS</span></div></header>
<main>
<h1>${p.title}</h1>
${body}
</main>
<footer>
<a href="../terminos/">Términos</a><a href="../privacidad/">Privacidad</a><a href="../eliminar-cuenta/">Eliminar cuenta</a>
<p>LATGPS · WhatsApp +56 9 4467 7659</p>
</footer>
</body>
</html>
`;
  const dir = join(root, 'web-legal', p.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html);
  if (p.app) appText[p.app] = blocks(md);
}

// Texto para leer dentro de la app (pantalla de aceptación): mismo contenido que la web.
writeFileSync(
  join(root, 'src/features/auth/legalText.ts'),
  `// Generado por scripts/build-legal.mjs desde docs/legal. No editar a mano: cambia el .md y vuelve a correrlo.

export type LegalBlock = { t: 'h2' | 'h3' | 'p' | 'li' | 'note'; text: string };

export const LEGAL_TEXT: Record<'terms' | 'privacy', LegalBlock[]> = ${JSON.stringify(appText, null, 2)};
`,
);

if (FINAL && missing) {
  console.error(`\nQuedan ${missing} datos por completar entre corchetes. Complétalos en docs/legal antes de publicar.`);
  process.exit(1);
}
console.log(`Listo: web-legal/ (${FINAL ? 'versión final' : 'borrador'})`);
