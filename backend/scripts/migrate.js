import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { esLocal } from '../src/config/db.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

export const MIGRACIONES = ['000_plataforma.sql', '001_caja.sql', '004_catalogo.sql', '001_a2_tablas.sql', '002_a2_vistas_integracion.sql',
  '001_a3_tablas.sql', '005_ia_compras.sql', '006_facturas.sql', '007_configuracion.sql'];

export async function aplicarMigraciones({ conexion, conFk = false, stub = false }) {
  const m = (...n) => n.map(x => join(raiz, 'migrations', x));
  const ventas = m('001_a2_tablas.sql', '002_a2_vistas_integracion.sql');
  const archivos = stub
    ? [join(raiz, 'test/fixtures/esquema_compartido_stub.sql'), ...ventas, ...(conFk ? m('003_a2_fk_compartidas.sql') : [])]
    : m(...MIGRACIONES);
  for (const f of archivos) await conexion.query(await readFile(f, 'utf8'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const conexion = await mysql.createConnection({
    host: process.env.DB_HOST ?? '127.0.0.1', port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'abarrotec', password: process.env.DB_PASSWORD ?? 'abarrotec',
    database: process.env.DB_NAME ?? 'abarrotec', multipleStatements: true,
    allowPublicKeyRetrieval: esLocal(process.env.DB_HOST ?? '127.0.0.1'),
  });
  try {
    await aplicarMigraciones({ conexion, conFk: process.argv.includes('--con-fk'), stub: process.argv.includes('--stub') });
    console.log('Migraciones aplicadas');
  } finally { await conexion.end(); }
}
