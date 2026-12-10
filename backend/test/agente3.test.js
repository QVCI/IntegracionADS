import test from 'node:test';
import assert from 'node:assert/strict';
import { DetalleOrdenCompraService } from '../src/compras/DetalleOrdenCompraService.js';
import { StockService } from '../src/inventario/StockService.js';
import { RecepcionMercanciaService } from '../src/compras/RecepcionMercanciaService.js';
import { OrdenCompraService } from '../src/compras/OrdenCompraService.js';

test('DetalleOrdenCompraService calcula subtotales, IVA y total correctamente', () => {
  const srv = new DetalleOrdenCompraService();
  const mapa = new Map([[10, { ultimoCosto: 50, codigoProveedor: 'PROV-10' }]]);
  const res = srv.calcularLineasYTotales([{ idProducto: 10, cantidadSolicitada: 4 }], mapa);

  assert.equal(res.subtotal, 200);
  assert.equal(res.impuestos, 32);
  assert.equal(res.total, 232);
});

test('RN21: StockService no genera alerta si stock_minimo es 0 o no controla inventario', async () => {
  const mockPool = {
    query: async () => [[{ existencia: 0, stockMinimo: 0 }]],
  };
  const mockCatalogo = {
    obtenerProducto: async () => ({ idProducto: 1, usaInventario: true, stockMinimo: 0 }),
  };

  const stockSrv = new StockService(mockPool, mockCatalogo);
  const res = await stockSrv.consultarExistencia({ idProducto: 1, idSucursal: 1 });
  assert.equal(res.alertaBajoStock, false);
});

test('RN16: OrdenCompraService bloquea creación si el módulo de compras está deshabilitado', async () => {
  const mockConfig = {
    obtenerConfiguracionCompras: async () => ({ comprasHabilitadas: false, contactoNegocioCompleto: true }),
  };
  const ocSrv = new OrdenCompraService({}, {}, {}, {}, {}, mockConfig, {});

  await assert.rejects(
    () => ocSrv.crearOrden({ idSucursal: 1, idProveedor: 1, idUsuarioCrea: 1, items: [{ idProducto: 1, cantidadSolicitada: 5 }] }),
    (err) => err.codigo === 'COMPRAS_DESHABILITADAS' && err.status === 403
  );
});

test('RN17: RecepcionMercanciaService rechaza recibir una orden CANCELADA o ya RECIBIDA', async () => {
  const mockTx = {
    beginTransaction: async () => {},
    query: async () => [[{ id_orden_compra: 5, estado: 'RECIBIDA' }]],
    rollback: async () => {},
    release: () => {},
  };
  const mockPool = { getConnection: async () => mockTx };
  const recepcionSrv = new RecepcionMercanciaService(mockPool, {}, {}, {});

  await assert.rejects(
    () =>
      recepcionSrv.recibirMercancia({
        idOrdenCompra: 5,
        idUsuarioRecibe: 1,
        partidasRecibidas: [{ idProducto: 1, cantidadRecibida: 10 }],
      }),
    (err) => err.codigo === 'ORDEN_YA_RECIBIDA' && err.status === 409
  );
});
