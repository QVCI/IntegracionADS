import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { creditoDisponible, verificarAbono, verificarLimiteCredito } from '../../src/creditos/domain/credito.js';
import { distribuirReembolso } from '../../src/devoluciones/domain/reembolso.js';

const cliente = (o = {}) => ({ activo: true, tieneCreditoAutorizado: true, limiteCredito: 500, saldoActual: 450, ...o });

describe('verificarLimiteCredito (RN8, RN9)', () => {
  test('dentro del límite, incluso exacto', () => {
    assert.deepEqual(verificarLimiteCredito(cliente(), 50), { saldoAnterior: 450, saldoNuevo: 500 });
  });
  test('excede el límite', () => {
    assert.throws(() => verificarLimiteCredito(cliente(), 50.01), (e) => e.codigo === 'LIMITE_CREDITO_EXCEDIDO' && e.detalles.disponible === 50);
  });
  test('sin cliente, sin autorización, inactivo o crédito apagado', () => {
    assert.throws(() => verificarLimiteCredito(null, 1), { codigo: 'CLIENTE_REQUERIDO_CREDITO' });
    assert.throws(() => verificarLimiteCredito(cliente({ tieneCreditoAutorizado: false }), 1), { codigo: 'CLIENTE_SIN_CREDITO' });
    assert.throws(() => verificarLimiteCredito(cliente({ activo: false }), 1), { codigo: 'CLIENTE_INACTIVO' });
    assert.throws(() => verificarLimiteCredito(cliente(), 1, { ofrecerCredito: false }), { codigo: 'CREDITO_DESHABILITADO' });
  });
  test('disponible nunca negativo', () => {
    assert.equal(creditoDisponible(cliente({ saldoActual: 600 })), 0);
    assert.equal(creditoDisponible(cliente({ tieneCreditoAutorizado: false })), 0);
  });
});

describe('verificarAbono (RN9)', () => {
  test('abono válido y abono total', () => {
    assert.deepEqual(verificarAbono(cliente(), 100), { saldoAnterior: 450, saldoNuevo: 350 });
    assert.deepEqual(verificarAbono(cliente(), 450), { saldoAnterior: 450, saldoNuevo: 0 });
  });
  test('no supera el saldo ni es cero', () => {
    assert.throws(() => verificarAbono(cliente(), 450.01), { codigo: 'ABONO_EXCEDE_SALDO' });
    assert.throws(() => verificarAbono(cliente(), 0), { codigo: 'VALIDACION' });
  });
});

describe('distribuirReembolso', () => {
  test('venta de contado: todo efectivo', () => {
    assert.deepEqual(distribuirReembolso({ monto: 30 }), { ajusteCredito: 0, reembolsoEfectivo: 30 });
  });
  test('venta a crédito: primero reduce saldo', () => {
    assert.deepEqual(distribuirReembolso({ monto: 30, montoCreditoVenta: 50, saldoCliente: 100 }), { ajusteCredito: 30, reembolsoEfectivo: 0 });
  });
  test('crédito ya revertido parcialmente o saldo menor', () => {
    assert.deepEqual(distribuirReembolso({ monto: 30, montoCreditoVenta: 50, creditoYaRevertido: 40, saldoCliente: 100 }), { ajusteCredito: 10, reembolsoEfectivo: 20 });
    assert.deepEqual(distribuirReembolso({ monto: 30, montoCreditoVenta: 50, saldoCliente: 5 }), { ajusteCredito: 5, reembolsoEfectivo: 25 });
  });
});
