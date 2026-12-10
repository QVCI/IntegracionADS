import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { validarPuertos } from '../../src/integracion/puertos.js';
import { verificarPermiso } from '../../src/shared/permisos.js';
import { conTransaccion } from '../../src/shared/transaccion.js';
import { DevolucionService } from '../../src/devoluciones/devolucionService.js';

const puertos = { permisos: { tienePermiso: (u, c) => u.permisos.includes(c) } };

describe('puertos de integración', () => {
  test('falla al arrancar si falta una función y la nombra', () => {
    assert.throws(() => validarPuertos({}), /inventario\.registrarSalidaVenta/);
  });
});

describe('permisos (RN2, RNF5)', () => {
  test('administrador siempre; cajero según permiso; null = solo admin', () => {
    assert.doesNotThrow(() => verificarPermiso(puertos, { rol: 'ADMINISTRADOR', permisos: [] }, null));
    assert.doesNotThrow(() => verificarPermiso(puertos, { rol: 'CAJERO', permisos: ['cobrar'] }, 'cobrar'));
    assert.throws(() => verificarPermiso(puertos, { rol: 'CAJERO', permisos: ['cobrar'] }, 'cancelar_devolver'), { codigo: 'PERMISO_INSUFICIENTE' });
    assert.throws(() => verificarPermiso(puertos, { rol: 'CAJERO', permisos: ['cobrar'] }, null), { codigo: 'PERMISO_INSUFICIENTE' });
    assert.throws(() => verificarPermiso(puertos, undefined, 'cobrar'), { codigo: 'NO_AUTENTICADO' });
  });
});

function poolFalso(comportamiento) {
  const log = [];
  return {
    log,
    getConnection: async () => ({
      beginTransaction: async () => log.push('begin'),
      commit: async () => log.push('commit'),
      rollback: async () => log.push('rollback'),
      release: () => log.push('release'),
      comportamiento,
    }),
  };
}

describe('conTransaccion', () => {
  test('commit al terminar', async () => {
    const p = poolFalso();
    assert.equal(await conTransaccion(p, async () => 7), 7);
    assert.deepEqual(p.log, ['begin', 'commit', 'release']);
  });
  test('rollback ante error de negocio, sin reintento', async () => {
    const p = poolFalso();
    await assert.rejects(conTransaccion(p, async () => { throw new Error('x'); }), /x/);
    assert.deepEqual(p.log, ['begin', 'rollback', 'release']);
  });
  test('reintenta interbloqueos', async () => {
    const p = poolFalso(); let n = 0;
    const r = await conTransaccion(p, async () => { n += 1; if (n < 3) throw Object.assign(new Error('dl'), { code: 'ER_LOCK_DEADLOCK' }); return 'ok'; });
    assert.equal(r, 'ok');
    assert.equal(p.log.filter((x) => x === 'rollback').length, 2);
  });
});

describe('importe devuelto', () => {
  test('el último remanente cuadra al centavo', () => {
    const renglon = { cantidad: 3, cantidadDevuelta: 2, precioUnitario: 33.33, importe: 99.99 };
    assert.equal(DevolucionService.importeDevuelto(renglon, 1), 3333);
    const r2 = { cantidad: 0.333, cantidadDevuelta: 0.111, precioUnitario: 10, importe: 3.33 };
    assert.equal(DevolucionService.importeDevuelto(r2, 0.222), 222);
  });
});
