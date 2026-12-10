import mysql from 'mysql2/promise';

export function crearPool(overrides = {}) {
  return mysql.createPool({
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'abarrotec',
    password: process.env.DB_PASSWORD ?? 'abarrotec',
    database: process.env.DB_NAME ?? 'abarrotec',
    connectionLimit: Number(process.env.DB_POOL ?? 10),
    timezone: 'local',
    dateStrings: true,
    decimalNumbers: false,
    multipleStatements: false,
    ...overrides,
  });
}
