/**
 * SOLO DESARROLLO: crea la base DB_NAME (por defecto abarrotec_dev) con tablas stub de otros
 * agentes, migraciones del agente 2 y datos de ejemplo. Después: `DB_NAME=abarrotec_dev npm start`.
 */
import mysql from 'mysql2/promise';
import { aplicarMigraciones } from './migrate.js';

const db = process.env.DB_NAME ?? 'abarrotec_dev';
const c = await mysql.createConnection({
  host: process.env.DB_HOST ?? '127.0.0.1', port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? 'abarrotec', password: process.env.DB_PASSWORD ?? 'abarrotec', multipleStatements: true,
});
await c.query(`DROP DATABASE IF EXISTS \`${db}\`; CREATE DATABASE \`${db}\` CHARACTER SET utf8mb4; USE \`${db}\`;`);
await aplicarMigraciones({ conexion: c, stub: true, conFk: true });
const todos = 'cobrar,cobrar_credito,eliminar_articulos,clientes,historial_ventas,cancelar_devolver,mayoreo,producto_comun';
await c.query(`
  INSERT INTO sucursal VALUES (1, 'Centro'), (2, 'Norte'), (3, 'Sur');
  INSERT INTO caja VALUES (1, 'Caja 1'), (2, 'Caja 2');
  INSERT INTO usuario VALUES (1, 'Administrador', 'ADMINISTRADOR', 1, 1, '', TRUE), (2, 'Cajero de prueba', 'CAJERO', 1, 1, '${todos}', TRUE),
    (3, 'Cajero básico', 'CAJERO', 1, 2, 'cobrar', TRUE);
  INSERT INTO departamento VALUES (1, 'Abarrotes'), (2, 'Bebidas'), (3, 'Lácteos');
  INSERT INTO producto VALUES
    (1, '7501055300075', 'Refresco cola 600 ml', 'UNIDAD', 12.00, 18.00, 16.00, 16.00, 2, TRUE, TRUE),
    (2, '2000000000017', 'Frijol a granel (kg)', 'GRANEL', 24.00, 32.50, 0, 0, 1, TRUE, TRUE),
    (3, '7501000111206', 'Leche entera 1 L', 'UNIDAD', 21.00, 28.00, 26.50, 0, 3, TRUE, TRUE),
    (4, '7501030411027', 'Arroz 1 kg', 'PAQUETE', 22.00, 31.00, 29.00, 0, 1, TRUE, TRUE),
    (5, '2000000000024', 'Servicio de molienda', 'UNIDAD', 0, 10.00, 0, 16.00, NULL, FALSE, TRUE);
  INSERT INTO forma_pago VALUES (1, 'EFECTIVO', TRUE, 0), (2, 'DOLARES', FALSE, 0), (3, 'TARJETA', TRUE, 3.5),
    (4, 'TRANSFERENCIA', TRUE, 0), (5, 'CREDITO', TRUE, 0), (6, 'VALES', FALSE, 0), (7, 'MIXTO', TRUE, 0);
  INSERT INTO turno (id_usuario, id_caja, id_sucursal) VALUES (1, 1, 1), (2, 1, 1), (3, 2, 1);
  INSERT INTO stub_existencia VALUES (1, 1, 48), (2, 1, 25), (3, 1, 30), (4, 1, 40);
  INSERT INTO cliente (nombres, apellidos, telefono, tiene_credito_autorizado, limite_credito, id_usuario_registro)
    VALUES ('María', 'López Hernández', '5512345678', TRUE, 1500, 1), ('José', 'Ramírez', '5587654321', FALSE, 0, 1);
`);
await c.end();
console.log(`Base ${db} lista. Inicie con: DB_NAME=${db} npm start  (token de prueba: Bearer dev:2)`);
