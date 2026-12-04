#!/usr/bin/env node
/**
 * Convierte los documentos de docs/ (Markdown) en páginas HTML para leerlas con doble clic, sin programas extra.
 *
 *   node scripts/build-docs-html.mjs <carpeta-destino>
 *
 * Copia la estructura de docs/ en la carpeta destino con un .html por cada .md (los enlaces entre documentos
 * apuntan a los .html) y un "Abrir aquí.html" con el índice. Los .html que ya existan (el PRD) se copian tal cual.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'docs');
const out = process.argv[2];
if (!out) {
  console.error('Uso: node scripts/build-docs-html.mjs <carpeta-destino>');
  process.exit(1);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(s) {
  const codes = [];
  let t = esc(s).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  t = t
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
      const h = /^https?:/.test(href) ? href : href.replace(/\.md(#|$)/, '.html$1');
      return `<a href="${h}">${label}</a>`;
    });
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
}

function render(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let para = [];
  let list = null;
  const flushPara = () => {
    if (para.length) html.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) html.push(`<${list.tag}>${list.items.map((li) => `<li>${inline(li)}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('```')) {
      flushPara();
      flushList();
      const code = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      html.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    if (!line.trim()) {
      flushPara();
      flushList();
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      flushPara();
      flushList();
      html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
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
      html.push(
        `<div class="table"><table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
      continue;
    }
    const li = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (li) {
      flushPara();
      const tag = /\d/.test(li[2]) ? 'ol' : 'ul';
      if (!list || list.tag !== tag) {
        flushList();
        list = { tag, items: [] };
      }
      list.items.push(li[3]);
      continue;
    }
    if (list && /^\s{2,}\S/.test(line)) {
      list.items[list.items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    if (line.startsWith('>')) {
      flushPara();
      flushList();
      const quote = [];
      while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''));
      i--;
      html.push(`<blockquote>${inline(quote.join(' '))}</blockquote>`);
      continue;
    }
    flushList();
    para.push(line.trim());
  }
  flushPara();
  flushList();
  return html.join('\n');
}

const CSS = `
:root{--bg:#fff;--fg:#1D1D1B;--muted:#5f5f5a;--line:#e4e4df;--red:#CA181A;--surface:#f6f6f3}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--fg:#f2f2ee;--muted:#a9a9a3;--line:#2c2c2a;--surface:#1d1d1b}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
header{border-bottom:1px solid var(--line)}.bar{max-width:860px;margin:0 auto;padding:14px 16px;display:flex;gap:16px;align-items:center}
.bar b{color:var(--red);letter-spacing:.04em}.bar a{color:var(--muted);text-decoration:none;font-size:14px}
main{max-width:860px;margin:0 auto;padding:24px 16px 64px}
h1{font-size:32px;line-height:1.15;margin:8px 0 12px}h2{font-size:21px;margin:32px 0 8px}h3{font-size:17px;margin:22px 0 6px}
a{color:var(--red)}ul,ol{padding-left:22px}li{margin:4px 0}
code{font:13.5px ui-monospace,Consolas,monospace;background:var(--surface);padding:1px 5px;border-radius:4px}
pre{background:var(--surface);padding:12px 14px;border-radius:8px;overflow-x:auto}pre code{background:none;padding:0}
blockquote{margin:14px 0;padding:10px 14px;border-left:3px solid var(--red);background:var(--surface);border-radius:0 8px 8px 0}
.table{overflow-x:auto;margin:14px 0;border:1px solid var(--line);border-radius:10px}
table{border-collapse:collapse;width:100%;font-size:14px;line-height:1.45}
th,td{text-align:left;vertical-align:top;padding:9px 12px;border-bottom:1px solid var(--line)}th{background:var(--surface)}
tr:last-child td{border-bottom:0}
`;

function page(title, body, depth) {
  const up = depth ? '../'.repeat(depth) : '';
  return `<!doctype html>
<html lang="es-CL"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · LATGPS</title><style>${CSS}</style></head>
<body><header><div class="bar"><b>LATGPS</b><a href="${up}Abrir aquí.html">← Índice de documentos</a></div></header>
<main>${body}</main></body></html>
`;
}

let count = 0;
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const from = join(dir, e.name);
    const rel = relative(src, from);
    if (e.isDirectory()) {
      walk(from);
      continue;
    }
    const depth = rel.split(/[\\/]/).length - 1;
    mkdirSync(join(out, dirname(rel)), { recursive: true });
    if (e.name.endsWith('.md')) {
      const md = readFileSync(from, 'utf8');
      const title = (md.match(/^#\s+(.*)$/m)?.[1] ?? e.name).replace(/[*`]/g, '');
      const name = rel === 'README.md' ? 'Abrir aquí.html' : rel.replace(/\.md$/, '.html');
      const body = render(md).replace(/href="README\.html"/g, 'href="Abrir aquí.html"');
      writeFileSync(join(out, name), page(title, body, depth));
      count++;
    } else {
      copyFileSync(from, join(out, rel));
      count++;
    }
  }
}
walk(src);
console.log(`Listo: ${count} archivos en ${out}`);
