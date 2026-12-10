import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno, ticketAbierto } from './helpers.js';

let E; let cajero; let basico; let admin;
before(async () => { E = await crearEntorno('ventas'); cajero = E.como(2); basico = E.como(3); admin = E.como(1); });
after(async () => { await E.cerrar(); });

const existencia = async (idProducto, idSucursal = 1) => Number((await E.q('SELECT existencia FROM stub_existencia WHERE id_producto = ? AND id_sucursal = ?', [idProducto, idSucursal]))[0].existencia);

describe('Autenticación y estructura de errores', () => {
  test('sin token responde 401', async () => {
    const r = await E.request().get('/api/ventas/tickets');
    assert.equal(r.status, 401);
    assert.equal(r.body.error.codigo, 'NO_AUTENTICADO');
  });
  test('ruta inexistente responde 404 con formato común', async () => {
    const r = await cajero.get('/api/no-existe');
    assert.equal(r.status, 404);
    assert.ok(r.body.error.codigo);
  });
});

describe('CU4 Registrar venta: tickets y artículos', () => {
  test('RN6: siempre hay al menos un ticket abierto', async () => {
    const r = await cajero.get('/api/ventas/tickets');
    assert.equal(r.status, 200);
    assert.equal(r.body.tickets.length, 1);
    assert.equal(r.body.tickets[0].estado, 'PENDIENTE');
    assert.equal(r.body.tickets[0].folio, null);
  });

  test('varios tickets abiertos y ticket pendiente con nombre', async () => {
    const r = await cajero.post('/api/ventas/tickets', { nombreTicket: 'Doña Mary' });
    assert.equal(r.status, 201);
    assert.equal(r.body.nombreTicket, 'Doña Mary');
    const l = await cajero.get('/api/ventas/tickets');
    assert.equal(l.body.tickets.length, 2);
    const d = await cajero.delete(`/api/ventas/tickets/${r.body.idVenta}`);
    assert.equal(d.status, 200);
    assert.equal(d.body.tickets.length, 1);
  });

  test('agrega por código de barras con precio del catálogo y suma cantidades del mismo producto', async () => {
    const t = await ticketAbierto(cajero);
    let r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { codigoBarras: '7501055300075', cantidad: 2 });
    assert.equal(r.status, 201);
    r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 1 });
    assert.equal(r.body.articulos.length, 1);
    assert.equal(r.body.articulos[0].cantidad, 3);
    assert.equal(r.body.articulos[0].precioUnitario, 18);
    assert.equal(r.body.total, 54);
    assert.equal(r.body.impuestos, 7.45); // 54 − 54/1.16
  });

  test('el frontend no puede imponer precio: campos extra se rechazan', async () => {
    const t = await ticketAbierto(cajero);
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 1, cantidad: 1, precioUnitario: 1 });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.codigo, 'VALIDACION');
  });

  test('cantidad decimal en producto por unidad es inválida; granel la acepta', async () => {
    const t = await ticketAbierto(cajero);
    let r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 1, cantidad: 1.5 });
    assert.equal(r.body.error.codigo, 'CANTIDAD_INVALIDA');
    r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 2, cantidad: 1.25 });
    assert.equal(r.status, 201);
    const frijol = r.body.articulos.find((a) => a.idProducto === 2);
    assert.equal(frijol.importe, 40.63); // 1.25 × 32.50 = 40.625 → 40.63
  });

  test('producto inexistente o inactivo', async () => {
    const t = await ticketAbierto(cajero);
    let r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { codigoBarras: '000' });
    assert.equal(r.body.error.codigo, 'PRODUCTO_NO_ENCONTRADO');
    r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 4 });
    assert.equal(r.body.error.codigo, 'PRODUCTO_NO_ENCONTRADO');
  });

  test('RN7: existencia insuficiente al agregar o aumentar cantidad', async () => {
    const t = await ticketAbierto(cajero);
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 1, cantidad: 8 });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.codigo, 'EXISTENCIA_INSUFICIENTE');
    assert.equal(r.body.error.detalles.existencia, 10);
  });

  test('modificar cantidad y eliminar artículo (con y sin permiso)', async () => {
    const t = await ticketAbierto(cajero);
    const art = t.articulos.find((a) => a.idProducto === 2);
    let r = await cajero.patch(`/api/ventas/tickets/${t.idVenta}/articulos/${art.idDetalleVenta}`, { cantidad: 2 });
    assert.equal(r.status, 200);
    assert.equal(r.body.articulos.find((a) => a.idProducto === 2).importe, 65);
    // Un ticket ajeno no es visible
    r = await basico.delete(`/api/ventas/tickets/${t.idVenta}/articulos/${art.idDetalleVenta}`);
    assert.equal(r.status, 403);
    r = await cajero.delete(`/api/ventas/tickets/${t.idVenta}/articulos/${art.idDetalleVenta}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.total, 54);
  });

  test('ticket de otro cajero no es accesible', async () => {
    const t = await ticketAbierto(cajero);
    const r = await basico.get(`/api/ventas/tickets/${t.idVenta}`);
    assert.equal(r.status, 404);
  });

  test('RN4: Producto Común requiere permiso y función habilitada', async () => {
    const tb = await ticketAbierto(basico);
    let r = await basico.post(`/api/ventas/tickets/${tb.idVenta}/articulos`, { productoComun: { descripcion: 'Bolsa de hielo', precio: 25 } });
    assert.equal(r.body.error.codigo, 'PERMISO_INSUFICIENTE');
    E.puertos.configuracion._set({ productoComunHabilitado: false });
    const t2 = await cajero.post('/api/ventas/tickets', {});
    r = await cajero.post(`/api/ventas/tickets/${t2.body.idVenta}/articulos`, { productoComun: { descripcion: 'Hielo', precio: 25 } });
    assert.equal(r.body.error.codigo, 'PRODUCTO_COMUN_DESHABILITADO');
    E.puertos.configuracion._set({ productoComunHabilitado: true });
    r = await cajero.post(`/api/ventas/tickets/${t2.body.idVenta}/articulos`, { productoComun: { descripcion: 'Hielo', precio: 25 }, cantidad: 2 });
    assert.equal(r.status, 201);
    assert.equal(r.body.articulos[0].esProductoComun, true);
    assert.equal(r.body.total, 50);
    await cajero.delete(`/api/ventas/tickets/${t2.body.idVenta}`);
  });

  test('mayoreo requiere permiso y cambia precios del ticket', async () => {
    const tb = await ticketAbierto(basico);
    let r = await basico.patch(`/api/ventas/tickets/${tb.idVenta}`, { tipoPrecio: 'MAYOREO' });
    assert.equal(r.body.error.codigo, 'PERMISO_INSUFICIENTE');
    const t = await cajero.post('/api/ventas/tickets', {});
    await cajero.post(`/api/ventas/tickets/${t.body.idVenta}/articulos`, { idProducto: 1, cantidad: 2 });
    r = await cajero.patch(`/api/ventas/tickets/${t.body.idVenta}`, { tipoPrecio: 'MAYOREO' });
    assert.equal(r.body.articulos[0].precioUnitario, 16);
    assert.equal(r.body.total, 32);
    await cajero.delete(`/api/ventas/tickets/${t.body.idVenta}`);
  });

  test('búsqueda de productos con existencia y consulta de precio', async () => {
    let r = await cajero.get('/api/ventas/productos?q=frijol');
    assert.equal(r.body.productos.length, 1);
    assert.equal(r.body.productos[0].existencia, 5);
    r = await cajero.get('/api/ventas/productos/7501055300075');
    assert.equal(r.body.precioVenta, 18);
    assert.equal(r.body.existencia, 10);
    r = await cajero.get('/api/ventas/productos/id:3');
    assert.equal(r.body.usaInventario, false);
  });

  test('formas de pago: solo habilitadas y sin MIXTO', async () => {
    const r = await cajero.get('/api/ventas/formas-pago');
    const nombres = r.body.formasPago.map((f) => f.nombre);
    assert.deepEqual(nombres, ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'CREDITO']);
  });
});

describe('CU5 Cobrar venta', () => {
  test('cobro en efectivo: cambio, folio 1, inventario descontado y nuevo ticket', async () => {
    const t = await ticketAbierto(cajero); // 3 refrescos = 54
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 1, monto: 100 }] });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.venta.estado, 'COMPLETADA');
    assert.equal(r.body.venta.folio, 1);
    assert.equal(r.body.venta.idTurno, 2);
    assert.equal(r.body.cambio, 46);
    assert.equal(r.body.venta.pagos[0].monto, 54);
    assert.equal(r.body.venta.pagos[0].montoRecibido, 100);
    assert.equal(await existencia(1), 7);
    assert.notEqual(r.body.ticketSiguiente.idVenta, t.idVenta);
    assert.equal(r.body.ticketSiguiente.estado, 'PENDIENTE');
    assert.ok(E.puertos._eventos.some((e) => e.nombre === 'venta.cobrada' && e.payload.folio === 1));
  });

  test('un ticket cobrado ya no puede cobrarse ni modificarse', async () => {
    const [v] = await E.q('SELECT id_venta FROM venta WHERE folio = 1');
    let r = await cajero.post(`/api/ventas/tickets/${v.id_venta}/cobro`, { pagos: [{ idFormaPago: 1, monto: 100 }] });
    assert.equal(r.body.error.codigo, 'TICKET_NO_ENCONTRADO');
    r = await cajero.post(`/api/ventas/tickets/${v.id_venta}/articulos`, { idProducto: 1 });
    assert.equal(r.status, 404);
  });

  test('pago insuficiente no registra nada (no hay ventas parcialmente cobradas)', async () => {
    const t = await ticketAbierto(cajero);
    await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 1, cantidad: 2 }); // 36
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 1, monto: 20 }] });
    assert.equal(r.body.error.codigo, 'PAGO_INSUFICIENTE');
    assert.equal(r.body.error.detalles.faltante, 16);
    const [v] = await E.q('SELECT estado, folio FROM venta WHERE id_venta = ?', [t.idVenta]);
    assert.equal(v.estado, 'PENDIENTE');
    assert.equal(v.folio, null);
    assert.equal((await E.q('SELECT COUNT(*) n FROM pago_venta WHERE id_venta = ?', [t.idVenta]))[0].n, 0);
  });

  test('RN11: forma deshabilitada, MIXTO y referencia obligatoria', async () => {
    const t = await ticketAbierto(cajero);
    let r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 6, monto: 36 }] });
    assert.equal(r.body.error.codigo, 'FORMA_PAGO_DESHABILITADA');
    r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 7, monto: 36 }] });
    assert.equal(r.body.error.codigo, 'FORMA_PAGO_INVALIDA');
    r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 3, monto: 36 }] });
    assert.equal(r.body.error.codigo, 'REFERENCIA_REQUERIDA');
  });

  test('RN12: tarjeta no puede exceder el total', async () => {
    const t = await ticketAbierto(cajero);
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 3, monto: 50, referencia: 'A1' }] });
    assert.equal(r.body.error.codigo, 'PAGO_EXCEDE_TOTAL');
  });

  test('validación previa del cobro no persiste', async () => {
    const t = await ticketAbierto(cajero);
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro/validacion`, { pagos: [{ idFormaPago: 3, monto: 20, referencia: 'X' }, { idFormaPago: 1, monto: 20 }] });
    assert.equal(r.status, 200);
    assert.equal(r.body.cambio, 4);
    const [v] = await E.q('SELECT estado FROM venta WHERE id_venta = ?', [t.idVenta]);
    assert.equal(v.estado, 'PENDIENTE');
  });

  test('RN12: pago mixto tarjeta + efectivo con comisión y folio consecutivo', async () => {
    const t = await ticketAbierto(cajero); // 36
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, {
      pagos: [{ idFormaPago: 3, monto: 20, referencia: 'APROB-1' }, { idFormaPago: 1, monto: 50 }],
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.venta.folio, 2);
    assert.equal(r.body.cambio, 34);
    const tarjeta = r.body.venta.pagos.find((p) => p.tipo === 'TARJETA');
    const efectivo = r.body.venta.pagos.find((p) => p.tipo === 'EFECTIVO');
    assert.equal(tarjeta.comision, 0.7);
    assert.equal(efectivo.monto, 16);
    const [s] = await E.q('SELECT SUM(monto) s FROM pago_venta WHERE id_venta = ?', [t.idVenta]);
    assert.equal(Number(s.s), 36);
  });

  test('RN6: folio por sucursal independiente', async () => {
    const norte = E.como(5);
    const t = await ticketAbierto(norte);
    await norte.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 1 });
    const r = await norte.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 1, monto: 18 }] });
    assert.equal(r.body.venta.folio, 1);
    assert.equal(r.body.venta.idSucursal, 2);
    assert.equal(await existencia(1, 2), 2);
  });

  test('sin turno abierto no se cobra', async () => {
    const sinTurno = E.como(4);
    const t = await ticketAbierto(sinTurno);
    await sinTurno.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 3 });
    const r = await sinTurno.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 1, monto: 10 }] });
    assert.equal(r.body.error.codigo, 'TURNO_NO_ABIERTO');
  });

  test('ticket vacío no se cobra', async () => {
    const t = await ticketAbierto(cajero);
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 1, monto: 10 }] });
    assert.equal(r.body.error.codigo, 'TICKET_VACIO');
  });

  test('si el precio cambia en catálogo se avisa antes de cobrar', async () => {
    const t = await ticketAbierto(cajero);
    await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 3 });
    await E.q('UPDATE producto SET precio_venta = 12 WHERE id_producto = 3');
    let r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 1, monto: 10 }] });
    assert.equal(r.body.error.codigo, 'PRECIOS_ACTUALIZADOS');
    assert.equal(r.body.error.detalles.ticket.total, 12);
    r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 1, monto: 12 }] });
    assert.equal(r.status, 201);
    await E.q('UPDATE producto SET precio_venta = 10 WHERE id_producto = 3');
  });

  test('atomicidad: si inventario rechaza la salida se revierte todo, incluido el folio', async () => {
    const t = await ticketAbierto(cajero);
    await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 2, cantidad: 3 });
    await E.q('UPDATE stub_existencia SET existencia = 1 WHERE id_producto = 2 AND id_sucursal = 1');
    const [antes] = await E.q('SELECT ultimo_folio FROM folio_venta_sucursal WHERE id_sucursal = 1');
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 1, monto: 200 }] });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.codigo, 'EXISTENCIA_INSUFICIENTE');
    const [despues] = await E.q('SELECT ultimo_folio FROM folio_venta_sucursal WHERE id_sucursal = 1');
    assert.equal(despues.ultimo_folio, antes.ultimo_folio);
    assert.equal((await E.q('SELECT COUNT(*) n FROM pago_venta WHERE id_venta = ?', [t.idVenta]))[0].n, 0);
    assert.equal((await E.q('SELECT estado FROM venta WHERE id_venta = ?', [t.idVenta]))[0].estado, 'PENDIENTE');
    await E.q('UPDATE stub_existencia SET existencia = 5 WHERE id_producto = 2 AND id_sucursal = 1');
    await cajero.delete(`/api/ventas/tickets/${t.idVenta}`);
  });

  test('concurrencia: dos cobros simultáneos del mismo ticket solo registran una venta', async () => {
    const t = await ticketAbierto(cajero);
    await cajero.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto: 3 });
    const body = { pagos: [{ idFormaPago: 1, monto: 10 }] };
    const [a, b] = await Promise.all([cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, body), cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, body)]);
    const estados = [a.status, b.status].sort();
    assert.equal(estados[0], 201);
    assert.ok([404, 409].includes(estados[1]));
    assert.equal((await E.q('SELECT COUNT(*) n FROM pago_venta WHERE id_venta = ?', [t.idVenta]))[0].n, 1);
  });

  test('concurrencia: cobros simultáneos de tickets distintos obtienen folios distintos', async () => {
    const ids = [];
    for (let i = 0; i < 4; i += 1) {
      const t = await cajero.post('/api/ventas/tickets', {});
      await cajero.post(`/api/ventas/tickets/${t.body.idVenta}/articulos`, { idProducto: 3 });
      ids.push(t.body.idVenta);
    }
    const rs = await Promise.all(ids.map((id) => cajero.post(`/api/ventas/tickets/${id}/cobro`, { pagos: [{ idFormaPago: 1, monto: 10 }] })));
    const folios = rs.map((r) => r.body.venta?.folio);
    assert.ok(rs.every((r) => r.status === 201), JSON.stringify(rs.map((r) => r.body.error)));
    assert.equal(new Set(folios).size, 4);
  });

  test('historial de ventas con permiso; sin permiso 403', async () => {
    let r = await basico.get('/api/ventas');
    assert.equal(r.status, 403);
    r = await cajero.get('/api/ventas?folio=1');
    assert.equal(r.body.ventas.length, 1);
    r = await cajero.get(`/api/ventas/${r.body.ventas[0].idVenta}`);
    assert.equal(r.body.articulos.length, 1);
    assert.equal(r.body.pagos.length, 1);
  });
});
