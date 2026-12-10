import mysql from 'mysql2/promise';
import { hashear } from '../src/plataforma/password.js';

const password = process.env.ADMIN_PASSWORD;
if (!password || password.length < 8) throw new Error('Define ADMIN_PASSWORD (mínimo 8 caracteres)');
const c = await mysql.createConnection(process.env.DATABASE_URL);
const [s] = await c.execute("INSERT INTO sucursal (nombre) VALUES ('Matriz')");
await c.execute("INSERT INTO usuario (sucursal_id,username,nombre,password_hash,rol) VALUES (?,'admin','Administrador',?,'ADMINISTRADOR')",
  [s.insertId, hashear(password)]);
await c.end();
