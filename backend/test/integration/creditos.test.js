import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno, ticketAbierto } from './helpers.js';

let E; let cajero; let basico; let admin; let idCliente;
before(async () => { E = await crearEntorno('creditos'); cajero = E.como(2); basico = E.como(3); admin = E.como(1); });
after(async () => { await E.cerrar(); });

const saldo = async (id) => Number((await E.q('SELECT saldo_actual FROM cliente WHERE id_cliente = ?', [id]))[0].saldo_actual);
async function ticketCon(cliente, idProducto, cantidad) {
  const t = await ticketAbierto(cliente);
  await cliente.post(`/api/ventas/tickets/${t.idVenta}/articulos`, { idProducto, cantidad });
  return t.idVenta;
}

describe('CU7 Registrar cliente', () => {
  test('alta con solo nombre; validaciones de formato (RN24)', async () => {
    let r = await cajero.post('/api/clientes', { nombres: '' });
    assert.equal(r.body.error.codigo, 'VALIDACION');
    assert.equal(r.body.error.detalles.campos[0].campo, 'nombres');
    r = await cajero.post('/api/clientes', { nombres: 'Lupita', codigoPostal: '123', correoElectronico: 'x' });
    assert.deepEqual(r.body.error.detalles.campos.map((c) => c.campo).sort(), ['codigoPostal', 'correoElectronico']);
    r = await cajero.post('/api/clientes', { nombres: 'Guadalupe', apellidos: 'Pérez', telefono: '55 1234 5678', codigoPostal: '07738' });
    assert.equal(r.status, 201);
    assert.equal(r.body.tieneCreditoAutorizado, false);
    idCliente = r.body.idCliente;
  });

  test('sin permiso clientes no registra; no se puede asignar crédito por esta vía', async () => {
    let r = await basico.post('/api/clientes', { nombres: 'X' });
    assert.equal(r.status, 403);
    r = await cajero.put(`/api/clientes/${idCliente}`, { limiteCredito: 1000 });
    assert.equal(r.body.error.codigo, 'VALIDACION');
    r = await cajero.put(`/api/clientes/${idCliente}`, { telefono: '5599998888' });
    assert.equal(r.body.telefono, '5599998888');
  });

  test('búsqueda de clientes', async () => {
    const r = await basico.get('/api/clientes?q=Pérez');
    assert.equal(r.body.clientes.length, 1);
  });
});

describe('Créditos: RN8 y RN9', () => {
  test('venta de mostrador no puede cobrarse a crédito', async () => {
    const id = await ticketCon(cajero, 1, 3); // 54
    const r = await cajero.post(`/api/ventas/tickets/${id}/cobro`, { pagos: [{ idFormaPago: 5, monto: 54 }] });
    assert.equal(r.body.error.codigo, 'CLIENTE_REQUERIDO_CREDITO');
  });

  test('cajero sin permiso cobrar_credito', async () => {
    const id = await ticketCon(basico, 3, 1);
    const r = await basico.post(`/api/ventas/tickets/${id}/cobro`, { idCliente, pagos: [{ idFormaPago: 5, monto: 10 }] });
    assert.equal(r.body.error.codigo, 'PERMISO_INSUFICIENTE');
  });

  test('cliente sin crédito autorizado', async () => {
    const t = await ticketAbierto(cajero);
    await cajero.patch(`/api/ventas/tickets/${t.idVenta}`, { idCliente });
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 5, monto: 54 }] });
    assert.equal(r.body.error.codigo, 'CLIENTE_SIN_CREDITO');
  });

  test('solo el Administrador autoriza crédito y queda historial', async () => {
    let r = await cajero.put(`/api/creditos/clientes/${idCliente}/autorizacion`, { autorizado: true, limiteCredito: 100 });
    assert.equal(r.status, 403);
    r = await admin.put(`/api/creditos/clientes/${idCliente}/autorizacion`, { autorizado: true });
    assert.equal(r.body.error.codigo, 'VALIDACION');
    r = await admin.put(`/api/creditos/clientes/${idCliente}/autorizacion`, { autorizado: true, limiteCredito: 100, motivo: 'Cliente frecuente' });
    assert.equal(r.status, 200);
    assert.equal(r.body.creditoDisponible, 100);
  });

  test('venta a crédito dentro del límite actualiza saldo y estado de cuenta', async () => {
    const t = await ticketAbierto(cajero);
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { pagos: [{ idFormaPago: 5, monto: 54 }] });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.venta.esCredito, true);
    assert.equal(r.body.venta.montoCredito, 54);
    assert.equal(r.body.venta.idCliente, idCliente);
    assert.equal(await saldo(idCliente), 54);
  });

  test('RN9: exceder el límite se rechaza y no consume folio ni inventario', async () => {
    const id = await ticketCon(cajero, 1, 3); // 54 → 108 > 100
    const [f] = await E.q('SELECT ultimo_folio FROM folio_venta_sucursal WHERE id_sucursal = 1');
    const [ex] = await E.q('SELECT existencia FROM stub_existencia WHERE id_producto = 1 AND id_sucursal = 1');
    const d = await cajero.post(`/api/creditos/clientes/${idCliente}/disponibilidad`, { monto: 54 });
    assert.equal(d.body.autorizado, false);
    assert.equal(d.body.disponible, 46);
    const r = await cajero.post(`/api/ventas/tickets/${id}/cobro`, { idCliente, pagos: [{ idFormaPago: 5, monto: 54 }] });
    assert.equal(r.body.error.codigo, 'LIMITE_CREDITO_EXCEDIDO');
    assert.equal(r.body.error.mensaje, 'Excede límite de crédito');
    assert.equal(r.body.error.detalles.disponible, 46);
    assert.equal((await E.q('SELECT ultimo_folio FROM folio_venta_sucursal WHERE id_sucursal = 1'))[0].ultimo_folio, f.ultimo_folio);
    assert.equal((await E.q('SELECT existencia FROM stub_existencia WHERE id_producto = 1 AND id_sucursal = 1'))[0].existencia, ex.existencia);
    assert.equal(await saldo(idCliente), 54);
  });

  test('crédito parcial + efectivo (pago mixto) dentro del límite', async () => {
    const t = await ticketAbierto(cajero); // ticket del test anterior: 54
    const r = await cajero.post(`/api/ventas/tickets/${t.idVenta}/cobro`, { idCliente, pagos: [{ idFormaPago: 5, monto: 40 }, { idFormaPago: 1, monto: 20 }] });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.cambio, 6);
    assert.equal(r.body.venta.montoCredito, 40);
    assert.equal(await saldo(idCliente), 94);
  });
});

describe('CU8 Registrar abono', () => {
  test('abono mayor al saldo se rechaza (RN9)', async () => {
    const r = await cajero.post('/api/abonos', { idCliente, monto: 100, idFormaPago: 1 });
    assert.equal(r.body.error.codigo, 'ABONO_EXCEDE_SALDO');
  });
  test('abono no puede pagarse a crédito ni con forma deshabilitada', async () => {
    let r = await cajero.post('/api/abonos', { idCliente, monto: 10, idFormaPago: 5 });
    assert.equal(r.body.error.codigo, 'FORMA_PAGO_INVALIDA');
    r = await cajero.post('/api/abonos', { idCliente, monto: 10, idFormaPago: 6 });
    assert.equal(r.body.error.codigo, 'FORMA_PAGO_DESHABILITADA');
  });
  test('abono en efectivo con cambio actualiza saldo y comprobante', async () => {
    const r = await cajero.post('/api/abonos', { idCliente, monto: 30, idFormaPago: 1, montoRecibido: 50 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.saldoAnterior, 94);
    assert.equal(r.body.saldoNuevo, 64);
    assert.equal(r.body.cambio, 20);
    assert.equal(r.body.idTurno, 2);
    assert.equal(await saldo(idCliente), 64);
  });
  test('estado de cuenta y reporte de saldos', async () => {
    let r = await cajero.get(`/api/creditos/clientes/${idCliente}/estado-cuenta`);
    assert.deepEqual(r.body.movimientos.map((m) => m.tipo), ['CARGO_VENTA', 'CARGO_VENTA', 'ABONO']);
    assert.equal(r.body.totales.cargos, 94);
    assert.equal(r.body.totales.abonos, 30);
    assert.equal(r.body.historialCredito.length, 1);
    r = await cajero.get('/api/creditos/saldos');
    assert.equal(r.body.saldoTotal, 64);
    r = await cajero.get(`/api/abonos?idCliente=${idCliente}`);
    assert.equal(r.body.abonos.length, 1);
  });
  test('no se da de baja un cliente con saldo', async () => {
    const r = await cajero.delete(`/api/clientes/${idCliente}`);
    assert.equal(r.body.error.codigo, 'CLIENTE_CON_SALDO');
  });
});

describe('CU6 Cancelar venta o devolver', () => {
  let idVentaEfectivo; let idVentaCredito;
  before(async () => {
    const id = await ticketCon(cajero, 1, 3); // 54 efectivo
    const r = await cajero.post(`/api/ventas/tickets/${id}/cobro`, { pagos: [{ idFormaPago: 1, monto: 54 }] });
    idVentaEfectivo = r.body.venta.idVenta;
    [{ id_venta: idVentaCredito }] = await E.q('SELECT id_venta FROM venta WHERE monto_credito = 54');
  });

  test('requiere permiso y motivo', async () => {
    let r = await basico.post(`/api/ventas/${idVentaEfectivo}/cancelacion`, { motivo: 'x' });
    assert.equal(r.status, 403);
    r = await cajero.post(`/api/ventas/${idVentaEfectivo}/cancelacion`, { motivo: '   ' });
    assert.equal(r.body.error.codigo, 'VALIDACION');
  });

  test('devolución parcial reintegra existencia y reembolsa efectivo', async () => {
    const venta = (await cajero.get(`/api/ventas/${idVentaEfectivo}`)).body;
    const [antes] = await E.q('SELECT existencia FROM stub_existencia WHERE id_producto = 1 AND id_sucursal = 1');
    let r = await cajero.post(`/api/ventas/${idVentaEfectivo}/devoluciones`, { motivo: 'Envase dañado', articulos: [{ idDetalleVenta: venta.articulos[0].idDetalleVenta, cantidad: 5 }] });
    assert.equal(r.body.error.codigo, 'DEVOLUCION_INVALIDA');
    r = await cajero.post(`/api/ventas/${idVentaEfectivo}/devoluciones`, { motivo: 'Envase dañado', articulos: [{ idDetalleVenta: venta.articulos[0].idDetalleVenta, cantidad: 1 }] });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.monto, 18);
    assert.equal(r.body.montoReembolsoEfectivo, 18);
    const [desp] = await E.q('SELECT existencia FROM stub_existencia WHERE id_producto = 1 AND id_sucursal = 1');
    assert.equal(Number(desp.existencia), Number(antes.existencia) + 1);
    const [dev] = await E.q('SELECT * FROM devolucion WHERE id_devolucion = ?', [r.body.idDevolucion]);
    assert.equal(dev.id_usuario, 2);
    assert.equal(dev.motivo, 'Envase dañado');
    assert.ok(dev.fecha_hora);
  });

  test('cancelación devuelve solo lo pendiente y marca CANCELADA', async () => {
    const r = await cajero.post(`/api/ventas/${idVentaEfectivo}/cancelacion`, { motivo: 'Error de captura' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.monto, 36);
    const v = (await cajero.get(`/api/ventas/${idVentaEfectivo}`)).body;
    assert.equal(v.estado, 'CANCELADA');
    assert.equal(v.motivoCancelacion, 'Error de captura');
    assert.equal(v.idUsuarioCancelacion, 2);
    assert.equal(v.devoluciones.length, 2);
    const again = await cajero.post(`/api/ventas/${idVentaEfectivo}/cancelacion`, { motivo: 'otra vez' });
    assert.equal(again.body.error.codigo, 'VENTA_NO_CANCELABLE');
  });

  test('cancelar venta a crédito reduce el saldo del cliente', async () => {
    const antes = await saldo(idCliente);
    const r = await cajero.post(`/api/ventas/${idVentaCredito}/cancelacion`, { motivo: 'Cliente no recogió' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.montoAjusteCredito, 54);
    assert.equal(r.body.montoReembolsoEfectivo, 0);
    assert.equal(await saldo(idCliente), antes - 54);
    const ec = await cajero.get(`/api/creditos/clientes/${idCliente}/estado-cuenta`);
    assert.equal(ec.body.movimientos.at(-1).tipo, 'CANCELACION_VENTA');
  });

  test('RN13: no se cancela una venta de un turno ya cortado', async () => {
    const id = await ticketCon(cajero, 3, 1);
    const r1 = await cajero.post(`/api/ventas/tickets/${id}/cobro`, { pagos: [{ idFormaPago: 1, monto: 10 }] });
    await E.q('UPDATE turno SET estado = \'CERRADO\' WHERE id_turno = 2');
    await E.q('INSERT INTO turno (id_turno, id_usuario, id_caja, id_sucursal, estado) VALUES (20, 2, 1, 1, \'ABIERTO\')');
    const r = await cajero.post(`/api/ventas/${r1.body.venta.idVenta}/cancelacion`, { motivo: 'Tarde' });
    assert.equal(r.body.error.codigo, 'TURNO_CORTADO');
    // La devolución sí procede y queda en el turno actual
    const d = await cajero.post(`/api/ventas/${r1.body.venta.idVenta}/devoluciones`, { motivo: 'Tarde', articulos: [{ idDetalleVenta: r1.body.venta.articulos[0].idDetalleVenta, cantidad: 1 }] });
    assert.equal(d.status, 201);
    assert.equal((await E.q('SELECT id_turno FROM devolucion WHERE id_devolucion = ?', [d.body.idDevolucion]))[0].id_turno, 20);
  });
});

describe('Integración con el agente 4', () => {
  test('vistas no exponen tickets pendientes y cuadran pagos con totales', async () => {
    const [p] = await E.q('SELECT COUNT(*) n FROM vw_a2_ventas_cobradas WHERE estado = \'PENDIENTE\'');
    assert.equal(p.n, 0);
    const desc = await E.q(`SELECT v.id_venta FROM vw_a2_ventas_cobradas v JOIN (SELECT id_venta, SUM(monto) s FROM vw_a2_pagos_venta GROUP BY id_venta) p
      ON p.id_venta = v.id_venta WHERE p.s <> v.total`);
    assert.equal(desc.length, 0);
  });

  test('resumen y movimientos del turno', async () => {
    const r = await cajero.get('/api/integracion/turnos/2/resumen');
    assert.equal(r.status, 200);
    const efectivo = r.body.pagosPorForma.find((x) => x.tipo === 'EFECTIVO').monto;
    const credito = r.body.pagosPorForma.find((x) => x.tipo === 'CREDITO').monto;
    assert.equal(credito, 94);
    assert.equal(r.body.abonos.total, 30);
    assert.equal(r.body.devoluciones.devoluciones, 18);
    assert.equal(r.body.devoluciones.cancelaciones, 36 + 54);
    assert.equal(r.body.devoluciones.reembolsoEfectivo, 54);
    assert.equal(r.body.efectivoNetoVentas, efectivo + 30 - 54);
    const m = await cajero.get('/api/integracion/turnos/2/movimientos');
    assert.ok(m.body.movimientos.some((x) => x.tipo_movimiento === 'ABONO'));
    const v = await cajero.get('/api/integracion/ventas?idTurno=2');
    assert.ok(v.body.ventas.length >= 4);
  });
});
