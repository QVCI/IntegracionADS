import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { hashear, verificar } from '../src/plataforma/password.js';

test('hash no guarda texto plano y verifica', () => {
  const h = hashear('secreto123');
  assert.ok(!h.includes('secreto123') && verificar('secreto123', h) && !verificar('otra', h));
});

test('HTTP: 401 sin sesión, 403 a empleado, login incorrecto', async t => {
  const db = { query: async sql => sql.includes('FROM sesion') ? [{ id: 2, sucursal_id: 1, rol: 'EMPLEADO' }] : [] };
  const server = crearApp(db).listen(0);
  t.after(() => server.close());
  const url = `http://localhost:${server.address().port}/api`;
  assert.equal((await fetch(`${url}/usuarios`)).status, 401);
  assert.equal((await fetch(`${url}/usuarios`, { headers: { authorization: 'Bearer x' } })).status, 403);
  const r = await fetch(`${url}/auth/login`, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: '{"username":"a","password":"b"}' });
  assert.equal(r.status, 401);
});
