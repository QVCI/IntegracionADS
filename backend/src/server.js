import { appendFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { crearPool, esLocal } from './config/db.js';
import { crearApp } from './app.js';

const archivo = new URL('../backend.log', import.meta.url);
const texto = a => { try { return a?.stack ?? (typeof a === 'string' ? a : JSON.stringify(a)); } catch { return String(a); } };
const escribir = nivel => (...args) => {
  console[nivel](...args);
  try { appendFileSync(archivo, `${new Date().toISOString()} [${nivel}] ${args.map(texto).join(' ')}\n`); } catch { }
};
const logger = { log: escribir('log'), info: escribir('info'), warn: escribir('warn'), error: escribir('error') };
process.on('uncaughtException', e => logger.error('uncaughtException', e));
process.on('unhandledRejection', e => logger.error('unhandledRejection', e));

const url = process.env.DATABASE_URL;
const pool = url ? mysql.createPool({ uri: url, dateStrings: true, allowPublicKeyRetrieval: esLocal(new URL(url).hostname) }) : crearPool();
crearApp(pool, { logger }).listen(process.env.PORT ?? 3000);
