import mysql from 'mysql2/promise';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { crearPool } from '../../src/config/db.js';
import { crearPuertosStub } from '../../src/integracion/stubs/puertosStub.js';
import { aplicarMigraciones } from '../../scripts/migrate.js';

const conf = {
  host: process.env.DB_HOST ?? '127.0.0.1', port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? 'abarrotec', password: process.env.DB_PASSWORD ?? 'abarrotec',
};

export const PERMISOS_COMPLETOS = 'cobrar,cobrar_credito,eliminar_articulos,clientes,historial_ventas,cancelar_devolver,mayoreo,producto_comun';

/** Crea una base de datos nueva con esquema stub + migraciones y datos semilla. */
export async function crearEntorno(nombre) {
  const db = `a2_test_${nombre}`;
  const raiz = await mysql.createConnection({ ...conf, multipleStatements: true });
  await raiz.query(`DROP DATABASE IF EXISTS ${db}; CREATE DATABASE ${db} CHARACTER SET utf8mb4; USE ${db};`);
  await aplicarMigraciones({ conexion: raiz, stub: true, conFk: true });
  await raiz.query(`
    INSERT INTO sucursal VALUES (1, 'Centro'), (2, 'Norte');
    INSERT INTO caja VALUES (1, 'Caja 1'), (2, 'Caja 2');
    INSERT INTO usuario VALUES
      (1, 'Ana Admin', 'ADMINISTRADOR', 1, 1, '', TRUE),
      (2, 'Carlos Cajero', 'CAJERO', 1, 1, '${PERMISOS_COMPLETOS}', TRUE),
      (3, 'Beto Basico', 'CAJERO', 1, 2, 'cobrar', TRUE),
      (4, 'Sin Turno', 'CAJERO', 1, 2, '${PERMISOS_COMPLETOS}', TRUE),
      (5, 'Norte Cajero', 'CAJERO', 2, NULL, '${PERMISOS_COMPLETOS}', TRUE);
    INSERT INTO departamento VALUES (1, 'Abarrotes');
    INSERT INTO producto VALUES
      (1, '7501055300075', 'Refresco cola 600 ml', 'UNIDAD', 12.00, 18.00, 16.00, 16.00, 1, TRUE, TRUE),
      (2, '2000000000017', 'Frijol a granel (kg)', 'GRANEL', 24.00, 32.50, 0, 0, 1, TRUE, TRUE),
      (3, '2000000000024', 'Servicio de molienda', 'UNIDAD', 0, 10.00, 0, 16.00, NULL, FALSE, TRUE),
      (4, '2000000000031', 'Producto descontinuado', 'UNIDAD', 5, 9, 0, 16, NULL, TRUE, FALSE);
    INSERT INTO forma_pago VALUES (1, 'EFECTIVO', TRUE, 0), (2, 'DOLARES', FALSE, 0), (3, 'TARJETA', TRUE, 3.5),
      (4, 'TRANSFERENCIA', TRUE, 0), (5, 'CREDITO', TRUE, 0), (6, 'VALES', FALSE, 0), (7, 'MIXTO', TRUE, 0);
    INSERT INTO turno (id_turno, id_usuario, id_caja, id_sucursal, estado) VALUES
      (1, 1, 1, 1, 'ABIERTO'), (2, 2, 1, 1, 'ABIERTO'), (3, 3, 2, 1, 'ABIERTO'), (4, 5, NULL, 2, 'ABIERTO');
    INSERT INTO stub_existencia VALUES (1, 1, 10), (2, 1, 5), (1, 2, 3);
  `);
  await raiz.end();

  const pool = crearPool({ ...conf, database: db, connectionLimit: 8 });
  const puertos = crearPuertosStub(pool);
  const logger = { error: () => {}, warn: () => {} };
  const app = createApp({ pool, puertos, logger });
  const como = (idUsuario) => {
    const auth = (r) => r.set('Authorization', `Bearer dev:${idUsuario}`);
    return {
      get: (url) => auth(request(app).get(url)),
      post: (url, body) => auth(request(app).post(url)).send(body ?? {}),
      patch: (url, body) => auth(request(app).patch(url)).send(body ?? {}),
      put: (url, body) => auth(request(app).put(url)).send(body ?? {}),
      delete: (url) => auth(request(app).delete(url)),
    };
  };
  const q = async (sql, params = []) => (await pool.query(sql, params))[0];
  const cerrar = async () => {
    await pool.end();
    const c = await mysql.createConnection(conf);
    await c.query(`DROP DATABASE IF EXISTS ${db}`);
    await c.end();
  };
  return { app, pool, puertos, como, q, cerrar, request: () => request(app) };
}

/** Atajo: primer ticket abierto del usuario. */
export async function ticketAbierto(cliente) {
  const r = await cliente.get('/api/ventas/tickets');
  return r.body.tickets[0];
}
