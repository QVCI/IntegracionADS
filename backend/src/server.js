/** Servidor autónomo de desarrollo con puertos stub. En producción el módulo se monta con crearRouterVentas. */
import { crearPool } from './config/db.js';
import { createApp } from './app.js';
import { crearPuertosStub } from './integracion/stubs/puertosStub.js';

const pool = crearPool();
const app = createApp({ pool, puertos: crearPuertosStub(pool) });
const puerto = Number(process.env.PORT ?? 3002);
app.listen(puerto, () => console.log(`Agente 2 (Ventas) escuchando en http://localhost:${puerto}/api`));
