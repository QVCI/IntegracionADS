import { appendFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { hashear } from '../src/plataforma/password.js';
import { MIGRACIONES } from './migrate.js';
import { esLocal } from '../src/config/db.js';

const registrar = texto => { if (process.env.SETUP_LOG) appendFileSync(process.env.SETUP_LOG, `${new Date().toTimeString().slice(0, 8)} [node] ${texto}\n`); };
const describir = v => {
  const n = re => (v.match(re) ?? []).length, d = n(/\d/g), l = n(/[A-Za-z]/g), sp = n(/\s/g), na = n(/[^\x00-\x7F]/g);
  return `longitud=${v.length} dígitos=${d} letras=${l} símbolos=${v.length - d - l - sp - na} espacios=${sp} no-ASCII=${na}`;
};
process.on('uncaughtException', e => {
  console.error(`Error: ${e.sqlMessage ?? e.message}`);
  registrar(`ERROR code=${e.code} errno=${e.errno} sqlState=${e.sqlState} mensaje=${e.sqlMessage ?? e.message}`);
  registrar(`stack: ${e.stack}`);
  process.exit(1);
});

const env = n => process.env[n];
const identificador = (valor, nombre) => {
  if (!/^[A-Za-z0-9_]{1,64}$/.test(valor ?? '')) throw new Error(`${nombre} solo puede tener letras, números y guion bajo`);
  return valor;
};
const base = identificador(env('SETUP_DATABASE'), 'El nombre de la base');
const usuarioApp = identificador(env('SETUP_DATABASE_USER'), 'El usuario de MySQL');
const claveApp = env('SETUP_DATABASE_PASSWORD'), username = env('SETUP_ADMIN_USERNAME'), claveAdmin = env('SETUP_ADMIN_PASSWORD');
if (!/^[A-Za-z0-9_.-]{3,40}$/.test(username ?? '')) throw new Error('El usuario de AbarroTec debe tener de 3 a 40 caracteres (letras, números, . _ -)');
if ((claveAdmin ?? '').length < 8) throw new Error('La contraseña del administrador debe tener al menos 8 caracteres');

registrar(`Node ${process.version}; admin=${env('SETUP_MYSQL_ADMIN')}@${env('SETUP_MYSQL_HOST')}:${env('SETUP_MYSQL_PORT')}; base=${base}; usuarioApp=${usuarioApp}`);
registrar(`clave admin MySQL: ${describir(env('SETUP_MYSQL_ADMIN_PASSWORD') ?? '')}`);
registrar(`clave usuario app: ${describir(claveApp ?? '')}`);
registrar(`clave admin AbarroTec: ${describir(claveAdmin ?? '')}`);

const servidor = (env('SETUP_MYSQL_HOST') ?? '').replace(/[^\x21-\x7E]/g, '') || '127.0.0.1';
const puerto = Number((env('SETUP_MYSQL_PORT') ?? '').trim()) || 3306;
registrar(`Servidor usado: ${JSON.stringify(servidor)} (valor recibido: ${JSON.stringify(env('SETUP_MYSQL_HOST'))}) puerto: ${puerto}`);
const conexion = { host: servidor, port: puerto, allowPublicKeyRetrieval: esLocal(servidor) };
let admin;
try {
  admin = await mysql.createConnection({ ...conexion, user: env('SETUP_MYSQL_ADMIN'), password: env('SETUP_MYSQL_ADMIN_PASSWORD') });
} catch (e) {
  registrar(`Error original de MySQL al conectar como administrador: code=${e.code} errno=${e.errno} sqlState=${e.sqlState} mensaje=${e.sqlMessage ?? e.message}`);
  if (e.code === 'ENOTFOUND') throw new Error(`No se encontró el servidor MySQL ${JSON.stringify(servidor)}. Revisa el nombre o usa 127.0.0.1`);
  if (e.code === 'ER_ACCESS_DENIED_ERROR') throw new Error('MySQL rechazó el usuario o la contraseña del administrador');
  if (e.code === 'ECONNREFUSED') throw new Error('No se pudo conectar a MySQL; revisa que el servicio esté iniciado y el puerto sea correcto');
  throw e;
}
try {
  const [[v]] = await admin.query('SELECT VERSION() AS version');
  registrar(`Conectado al servidor MySQL/MariaDB versión ${v.version}`);
  registrar('Creando base de datos y usuario de la app');
  await admin.query(`CREATE DATABASE IF NOT EXISTS \`${base}\` CHARACTER SET utf8mb4`);
  for (const host of ['localhost', '127.0.0.1']) {
    await admin.query('CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?', [usuarioApp, host, claveApp]);
    await admin.query('ALTER USER ?@? IDENTIFIED BY ?', [usuarioApp, host, claveApp]);
    await admin.query(`GRANT ALL ON \`${base}\`.* TO ?@?`, [usuarioApp, host]);
  }
} finally { await admin.end(); }

registrar('Conectando con el usuario de la app');
const db = await mysql.createConnection({ ...conexion, user: usuarioApp, password: claveApp, database: base, multipleStatements: true });
try {
  await db.query('CREATE TABLE IF NOT EXISTS _migraciones (nombre VARCHAR(100) PRIMARY KEY, aplicada_en DATETIME DEFAULT CURRENT_TIMESTAMP)');
  const [hechas] = await db.query('SELECT nombre FROM _migraciones');
  const aplicadas = new Set(hechas.map(h => h.nombre));
  const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
  for (const nombre of MIGRACIONES.filter(n => !aplicadas.has(n))) {
    try {
      await db.query(await readFile(join(raiz, nombre), 'utf8'));
      console.log(`Migración aplicada: ${nombre}`);
      registrar(`migración aplicada: ${nombre}`);
    } catch (e) {
      if (e.code !== 'ER_TABLE_EXISTS_ERROR') throw new Error(`Falló ${nombre}: ${e.sqlMessage ?? e.message}`);
    }
    await db.query('INSERT INTO _migraciones (nombre) VALUES (?)', [nombre]);
  }

  let [[sucursal]] = await db.query('SELECT id FROM sucursal ORDER BY id LIMIT 1');
  if (!sucursal) {
    const [r] = await db.query("INSERT INTO sucursal (nombre) VALUES ('Matriz')");
    sucursal = { id: r.insertId };
  }
  const [[existente]] = await db.query('SELECT id FROM usuario WHERE username=?', [username]);
  if (existente) {
    await db.query("UPDATE usuario SET password_hash=?, rol='ADMINISTRADOR', estado='ACTIVO' WHERE id=?", [hashear(claveAdmin), existente.id]);
    console.log(`El usuario ${username} ya existía: se actualizó su contraseña.`);
  } else {
    await db.query("INSERT INTO usuario (sucursal_id,username,nombre,password_hash,rol) VALUES (?,?,'Administrador',?,'ADMINISTRADOR')",
      [sucursal.id, username, hashear(claveAdmin)]);
    console.log(`Administrador ${username} creado.`);
  }
  const [[caja]] = await db.query('SELECT id FROM caja WHERE sucursal_id=? LIMIT 1', [sucursal.id]);
  if (!caja) await db.query("INSERT INTO caja (sucursal_id,nombre) VALUES (?,'Caja 1')", [sucursal.id]);
} finally { await db.end(); }
