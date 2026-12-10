import { Router } from 'express';
import { PERMISOS, requierePermiso } from './shared/permisos.js';

/** Rutas API del módulo (montadas bajo /api). Todas exigen la autenticación del agente 1. */
export function crearRutas({ puertos, controladores: c }) {
  const r = Router();
  const permiso = (clave) => requierePermiso(puertos, clave);
  r.use(puertos.auth.autenticar);

  // --- Punto de venta (CU4) ---
  r.get('/ventas/tickets', c.venta.listarTickets);
  r.post('/ventas/tickets', c.venta.crearTicket);
  r.get('/ventas/tickets/:id', c.venta.obtenerTicket);
  r.patch('/ventas/tickets/:id', c.venta.actualizarTicket);
  r.delete('/ventas/tickets/:id', c.venta.descartarTicket);
  r.post('/ventas/tickets/:id/articulos', c.venta.agregarArticulo);
  r.patch('/ventas/tickets/:id/articulos/:idDetalle', c.venta.modificarCantidad);
  r.delete('/ventas/tickets/:id/articulos/:idDetalle', permiso(PERMISOS.ELIMINAR_ARTICULOS), c.venta.eliminarArticulo);
  r.get('/ventas/productos', c.venta.buscarProductos);
  r.get('/ventas/productos/:clave', c.venta.consultarProducto);
  r.get('/ventas/formas-pago', c.venta.formasPago);

  // --- Cobro (CU5) ---
  r.post('/ventas/tickets/:id/cobro/validacion', permiso(PERMISOS.COBRAR), c.venta.prevalidarCobro);
  r.post('/ventas/tickets/:id/cobro', permiso(PERMISOS.COBRAR), c.venta.cobrar);

  // --- Historial, cancelaciones y devoluciones (CU6) ---
  r.get('/ventas', permiso(PERMISOS.HISTORIAL_VENTAS), c.venta.listarVentas);
  r.get('/ventas/:id', permiso(PERMISOS.HISTORIAL_VENTAS), c.venta.obtenerVenta);
  r.post('/ventas/:id/cancelacion', permiso(PERMISOS.CANCELAR_DEVOLVER), c.devolucion.cancelar);
  r.post('/ventas/:id/devoluciones', permiso(PERMISOS.CANCELAR_DEVOLVER), c.devolucion.devolver);
  r.get('/ventas/:id/devoluciones', permiso(PERMISOS.HISTORIAL_VENTAS), c.devolucion.listar);

  // --- Clientes (CU7) ---
  r.get('/clientes', c.cliente.listar);
  r.post('/clientes', permiso(PERMISOS.CLIENTES), c.cliente.registrar);
  r.get('/clientes/:id', c.cliente.obtener);
  r.put('/clientes/:id', permiso(PERMISOS.CLIENTES), c.cliente.actualizar);
  r.delete('/clientes/:id', permiso(PERMISOS.CLIENTES), c.cliente.darDeBaja);

  // --- Créditos ---
  r.get('/creditos/saldos', permiso(PERMISOS.CLIENTES), c.credito.saldos);
  r.put('/creditos/clientes/:id/autorizacion', permiso(PERMISOS.AUTORIZAR_CREDITO), c.credito.autorizar);
  r.post('/creditos/clientes/:id/disponibilidad', c.credito.disponibilidad);
  r.get('/creditos/clientes/:id/estado-cuenta', permiso(PERMISOS.CLIENTES), c.credito.estadoCuenta);

  // --- Abonos (CU8) ---
  r.post('/abonos', permiso(PERMISOS.CLIENTES), c.abono.registrar);
  r.get('/abonos', permiso(PERMISOS.CLIENTES), c.abono.listar);
  r.get('/abonos/:id', permiso(PERMISOS.CLIENTES), c.abono.obtener);

  // --- Integración con el agente 4 (solo lectura) ---
  r.get('/integracion/ventas', permiso(PERMISOS.HISTORIAL_VENTAS), c.integracion.ventas);
  r.get('/integracion/turnos/:idTurno/movimientos', c.integracion.movimientosTurno);
  r.get('/integracion/turnos/:idTurno/resumen', c.integracion.resumenTurno);

  return r;
}
