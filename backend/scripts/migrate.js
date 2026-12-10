/**
 * Aplica migraciones SQL en orden. Uso:
 *   node scripts/migrate.js            → 001 y 002
 *   node scripts/migrate.js --con-fk   → además 003 (FK a tablas compartidas; coordinar antes)
 *   node scripts/migrate.js --stub     → crea antes las tablas stub de otros agentes (solo desarrollo)
 */
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

export async function aplicarMigraciones({ conexion, conFk = false, stub = false }) {
  const archivos = [];
  if (stub) archivos.push(join(raiz, 'test/fixtures/esquema_compartido_stub.sql'));
  archivos.push(join(raiz, 'migrations/001_a2_tablas.sql'), join(raiz, 'migrations/002_a2_vistas_integracion.sql'));
  if (conFk) archivos.push(join(raiz, 'migrations/003_a2_fk_compartidas.sql'));
  for (const f of archivos) await conexion.query(await readFile(f, 'utf8'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const conexion = await mysql.createConnection({
    host: process.env.DB_HOST ?? '127.0.0.1', port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'abarrotec', password: process.env.DB_PASSWORD ?? 'abarrotec',
    database: process.env.DB_NAME ?? 'abarrotec', multipleStatements: true,
  });
  try {
    await aplicarMigraciones({ conexion, conFk: process.argv.includes('--con-fk'), stub: process.argv.includes('--stub') });
    console.log('Migraciones aplicadas');
  } finally { await conexion.end(); }
}
