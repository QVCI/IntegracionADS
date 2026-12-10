import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { validarPagos } from '../../src/ventas/domain/cobro.js';
import { normalizarFormaPago } from '../../src/integracion/puertos.js';

const formasPago = [
  { idFormaPago: 1, nombre: 'EFECTIVO', habilitada: true },
  { idFormaPago: 2, nombre: 'Dólares', habilitada: false },
  { idFormaPago: 3, nombre: 'TARJETA', habilitada: true, comisionPct: 3.5 },
  { idFormaPago: 4, nombre: 'Transferencia', habilitada: true },
  { idFormaPago: 5, nombre: 'CRÉDITO', habilitada: true },
  { idFormaPago: 7, nombre: 'MIXTO', habilitada: true },
  { idFormaPago: 8, nombre: 'Vales', habilitada: true },
].map(normalizarFormaPago);
const cobro = (total, pagos) => validarPagos({ total, pagos, formasPago });

describe('validarPagos (RN11, RN12)', () => {
  test('efectivo exacto y con cambio', () => {
    assert.equal(cobro(54, [{ idFormaPago: 1, monto: 54 }]).cambio, 0);
    const r = cobro(54, [{ idFormaPago: 1, monto: 100 }]);
    assert.equal(r.cambio, 46);
    assert.deepEqual(r.pagos[0], { idFormaPago: 1, formaPagoNombre: 'EFECTIVO', tipo: 'EFECTIVO', monto: 54, montoRecibido: 100, cambio: 46, comision: 0, referencia: null });
  });
  test('pago mixto con comisión de tarjeta y cambio del efectivo', () => {
    const r = cobro(100.5, [{ idFormaPago: 3, monto: 60, referencia: 'A' }, { idFormaPago: 1, monto: 50 }]);
    assert.equal(r.cambio, 9.5);
    assert.equal(r.pagos[0].comision, 2.1);
    assert.equal(r.pagos[1].monto, 40.5);
    assert.equal(r.pagos.reduce((s, p) => s + p.monto, 0), 100.5);
  });
  test('formas "OTRO" (vales) se aceptan si están habilitadas', () => {
    assert.equal(cobro(10, [{ idFormaPago: 8, monto: 10 }]).pagos[0].tipo, 'OTRO');
  });
  test('crédito', () => {
    const r = cobro(80, [{ idFormaPago: 5, monto: 50 }, { idFormaPago: 1, monto: 30 }]);
    assert.equal(r.usaCredito, true);
    assert.equal(r.montoCredito, 50);
    assert.throws(() => cobro(80, [{ idFormaPago: 5, monto: 40 }, { idFormaPago: 5, monto: 40 }]), { codigo: 'VALIDACION' });
  });
  test('errores', () => {
    assert.throws(() => cobro(50, [{ idFormaPago: 1, monto: 49.99 }]), { codigo: 'PAGO_INSUFICIENTE' });
    assert.throws(() => cobro(50, [{ idFormaPago: 2, monto: 50 }]), { codigo: 'FORMA_PAGO_DESHABILITADA' });
    assert.throws(() => cobro(50, [{ idFormaPago: 7, monto: 50 }]), { codigo: 'FORMA_PAGO_INVALIDA' });
    assert.throws(() => cobro(50, [{ idFormaPago: 99, monto: 50 }]), { codigo: 'FORMA_PAGO_INVALIDA' });
    assert.throws(() => cobro(50, [{ idFormaPago: 3, monto: 50 }]), { codigo: 'REFERENCIA_REQUERIDA' });
    assert.throws(() => cobro(50, [{ idFormaPago: 4, monto: 60, referencia: 'T' }]), { codigo: 'PAGO_EXCEDE_TOTAL' });
    assert.throws(() => cobro(50, [{ idFormaPago: 3, monto: 50, referencia: 'T' }, { idFormaPago: 1, monto: 10 }]), { codigo: 'PAGO_EXCEDE_TOTAL' });
    assert.throws(() => cobro(50, []), { codigo: 'VALIDACION' });
    assert.throws(() => cobro(0, [{ idFormaPago: 1, monto: 1 }]), { codigo: 'TICKET_VACIO' });
  });
  test('sin errores de punto flotante', () => {
    const r = cobro(0.3, [{ idFormaPago: 1, monto: 0.1 }, { idFormaPago: 1, monto: 0.2 }]);
    assert.equal(r.cambio, 0);
  });
});

describe('normalizarFormaPago', () => {
  test('deriva el tipo del nombre', () => {
    assert.deepEqual(formasPago.map((f) => f.tipo), ['EFECTIVO', 'OTRO', 'TARJETA', 'TRANSFERENCIA', 'CREDITO', 'OTRO', 'OTRO']);
    assert.equal(formasPago[5].esMixto, true);
    assert.equal(normalizarFormaPago({ idFormaPago: 9, nombre: 'Visa', tipo: 'TARJETA', habilitada: 1 }).tipo, 'TARJETA');
  });
});
