import { Router } from 'express';
import { requierePermiso } from './shared/permisos.js';

export function rutasInventario(puertos, c) {
  const r = Router(), a = puertos.auth.autenticar;
  const p = clave => [a, requierePermiso(puertos, clave)];
  const ver = p('inventario_consultar'), admin = p(null), recibir = p('compras_recibir');
  r.get('/inventario', ver, c.inventario.listar);
  r.get('/inventario/bajo-stock', ver, c.inventario.bajoStock);
  r.get('/inventario/metricas', ver, c.inventario.metricas);
  r.get('/inventario/productos/:idProducto/existencia', ver, c.inventario.existenciaProducto);
  r.get('/inventario/kardex/:idProducto', ver, c.kardex.consultar);
  r.get('/inventario/movimientos', ver, c.movimiento.listar);
  r.post('/inventario/ajustes', p('inventario_ajustar'), c.movimiento.registrarAjuste);
  r.get('/proveedores', p('proveedores_gestionar'), c.proveedor.listar);
  r.post('/proveedores', admin, c.proveedor.crear);
  r.get('/proveedores/:id', p('proveedores_gestionar'), c.proveedor.obtener);
  r.put('/proveedores/:id', admin, c.proveedor.actualizar);
  r.delete('/proveedores/:id', admin, c.proveedor.darDeBaja);
  r.post('/proveedores/:id/productos', admin, c.proveedor.asociarProducto);
  r.get('/proveedores/:id/historial-compras', p('proveedores_gestionar'), c.proveedor.historialCompras);
  r.get('/compras/ordenes', p('compras_generar'), c.orden.listar);
  r.get('/compras/ordenes/:id', p('compras_generar'), c.orden.obtener);
  r.post('/compras/ordenes', admin, c.orden.crear);
  r.post('/compras/ordenes/:id/enviar', admin, c.orden.enviar);
  r.post('/compras/ordenes/:id/cancelar', admin, c.orden.cancelar);
  r.get('/compras/recepciones/pendientes', recibir, c.recepcion.listarPendientes);
  r.post('/compras/recepciones/:idOrdenCompra', recibir, c.recepcion.recibir);
  return r;
}
