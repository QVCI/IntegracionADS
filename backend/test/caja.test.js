import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arqueo, crearCajaService } from '../src/caja/service.js';

const v = { pagos: { EFECTIVO: 50000, TARJETA: 20000 }, abonosEfectivo: 5000,
  devolucionesEfectivo: 1000, operacionesPendientes: 0, ventasTotal: 70000, costoTotal: 40000 };

test('arqueo ignora tarjeta y calcula faltante', () => {
  const r = arqueo(10000, [{ tipo: 'ENTRADA', importe: 2000 }, { tipo: 'SALIDA', importe: 3000 }], v, 62000);
  assert.equal(r.esperado, 63000);
  assert.equal(r.diferencia, -1000);
});

test('salida a proveedor exige destinatario', () => {
  const s = crearCajaService({});
  assert.throws(() => s.registrarMovimiento({}, 1,
    { tipo: 'SALIDA', importe: 100, motivo: 'pago', pagoProveedor: true }), /a quién/);
});

test('con operaciones pendientes no cierra y reabre el turno', async () => {
  const sql = [];
  const query = async s => { sql.push(s); return [{ estado: 'ABIERTO', fondo_inicial: 0 }]; };
  const s = crearCajaService({ db: { query, tx: fn => fn(query) },
    ventas: { resumenTurno: async () => ({ ...v, operacionesPendientes: 1 }) } });
  await assert.rejects(s.cerrar({ sucursalId: 1 }, 1, { contado: 0 }), /pendientes/);
  assert.match(sql.at(-1), /ABIERTO/);
  assert.ok(!sql.some(x => x.includes('corte_caja')));
});
