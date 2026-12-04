#!/usr/bin/env node
/**
 * Arma la carpeta para el equipo informático que conectará la app con los GPS (backend + GPSCONTROL).
 *
 *   node scripts/build-entrega-ti.mjs <carpeta-destino>
 *
 * Resultado:
 *   00 LEEME - Empieza aquí.html        guía (docs/backend/entrega-equipo-informatico.md)
 *   Documentos/                          todos los documentos en HTML, con su índice ("Abrir aquí.html")
 *   Contrato de datos (código)/          types.ts, client.ts, adaptadores, catálogo de notificaciones, .env.example
 *   Código fuente/latgps-app-<commit>.zip  el repositorio en el último commit (git archive: sin .env ni node_modules)
 *
 * Usa el último commit para el código: confirmar los cambios antes de correrlo.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2];
if (!out) {
  console.error('Uso: node scripts/build-entrega-ti.mjs <carpeta-destino>');
  process.exit(1);
}
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
if (git('status', '--porcelain', '--', 'src', 'docs', 'scripts', 'app.config.ts', 'package.json')) {
  console.warn('Aviso: hay cambios sin confirmar; el código fuente del .zip es el del último commit.');
}

if (existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// 1. Documentos en HTML.
const docs = join(out, 'Documentos');
execFileSync(process.execPath, [join(root, 'scripts/build-docs-html.mjs'), docs], { stdio: 'inherit' });

// 2. La guía, arriba de todo, con los enlaces apuntando a Documentos/.
const guide = readFileSync(join(docs, 'backend/entrega-equipo-informatico.html'), 'utf8')
  .replace(/href="\.\.\/Abrir aquí\.html"/g, 'href="Documentos/Abrir aquí.html"')
  .replace(/href="(backend|gpscontrol-api)\.html"/g, 'href="Documentos/backend/$1.html"');
writeFileSync(join(out, '00 LEEME - Empieza aquí.html'), guide);

// 3. Contrato de datos: los archivos que definen qué pide la app y cómo.
const code = join(out, 'Contrato de datos (código)');
mkdirSync(code, { recursive: true });
const CONTRACT = [
  ['src/services/api/types.ts', 'Tipos de cada respuesta (fuente de verdad)'],
  ['src/services/api/client.ts', 'Interfaz ApiClient: todo lo que la app pide'],
  ['src/services/api/httpAdapter.ts', 'Cliente REST + WebSocket para su servidor'],
  ['src/services/api/mockAdapter.ts', 'Comportamiento de referencia (datos simulados)'],
  ['src/services/api/gpscontrolAdapter.ts', 'Prueba real con GPSCONTROL (login)'],
  ['src/features/gpscontrol/phoneTelemetry.tsx', 'Teléfono como GPS: envío a /mobile/telemetry'],
  ['src/features/alerts/notificationCatalog.ts', 'Textos, canales y botones de cada notificación push'],
  ['README.md', 'README de la app (sección 4: endpoints necesarios)'],
];
for (const [file] of CONTRACT) copyFileSync(join(root, file), join(code, file.split('/').pop()));
copyFileSync(join(root, '.env.example'), join(code, 'env.example.txt'));
writeFileSync(
  join(code, 'LEEME.txt'),
  [
    'Archivos que definen lo que la app espera del servidor (copias del repositorio).',
    '',
    ...CONTRACT.map(([f, d]) => `${f.split('/').pop().padEnd(26)} ${d}  (${f})`),
    `${'env.example.txt'.padEnd(26)} Variables para conectar la app a su servidor (copia de .env.example, sin claves)`,
    '',
  ].join('\r\n'),
);

// 4. Código fuente del último commit (solo archivos versionados: sin .env, claves ni node_modules).
const sha = git('rev-parse', '--short', 'HEAD');
const srcDir = join(out, 'Código fuente');
mkdirSync(srcDir, { recursive: true });
git('archive', '--format=zip', '-o', join(srcDir, `latgps-app-${sha}.zip`), 'HEAD');

console.log(`Listo: ${out} (código del commit ${sha})`);
