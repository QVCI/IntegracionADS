import mysql from 'mysql2/promise';
import { crearDb } from './db.js';
import { crearApp } from './app.js';

crearApp(crearDb(mysql.createPool(process.env.DATABASE_URL))).listen(process.env.PORT ?? 3000);
