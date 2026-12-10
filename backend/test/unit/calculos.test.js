import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularRenglon, calcularTotales, precioAplicable, validarCantidad } from '../../src/ventas/domain/calculos.js';

describe('calculos de venta', () => {
  test('importe = cantidad × precio redondeado a centavos', () => {
    assert.equal(calcularRenglon({ cantidad: 3, precioUnitario: 18 }), 54);
    assert.equal(calcularRenglon({ cantidad: 1.25, precioUnitario: 32.5 }), 40.63);
    assert.equal(calcularRenglon({ cantidad: 3, precioUnitario: 0.1 }), 0.3);
  });
  test('totales con IVA incluido y ganancia', () => {
    const t = calcularTotales([
      { cantidad: 3, importe: 54, tasaIva: 16, costoUnitario: 12 },
      { cantidad: 1, importe: 10, tasaIva: 0, costoUnitario: 0 },
    ]);
    assert.deepEqual(t, { total: 64, subtotal: 56.55, impuestos: 7.45, ganancia: 20.55 });
  });
  test('precio de mayoreo solo si existe', () => {
    assert.equal(precioAplicable({ precioVenta: 18, precioMayoreo: 16 }, 'MAYOREO'), 16);
    assert.equal(precioAplicable({ precioVenta: 18, precioMayoreo: 0 }, 'MAYOREO'), 18);
    assert.equal(precioAplicable({ precioVenta: 18, precioMayoreo: 16 }, 'MENUDEO'), 18);
  });
  test('cantidades válidas por tipo de venta', () => {
    assert.equal(validarCantidad(2, 'UNIDAD'), 2);
    assert.equal(validarCantidad(0.125, 'GRANEL'), 0.125);
    assert.throws(() => validarCantidad(1.5, 'UNIDAD'), { codigo: 'CANTIDAD_INVALIDA' });
    assert.throws(() => validarCantidad(0, 'GRANEL'), { codigo: 'CANTIDAD_INVALIDA' });
    assert.throws(() => validarCantidad(1.2345, 'GRANEL'), { codigo: 'CANTIDAD_INVALIDA' });
  });
});
