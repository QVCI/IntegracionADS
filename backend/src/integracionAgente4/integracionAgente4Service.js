import { aCentavos, deCentavos, num } from '../shared/dinero.js';

/**
 * Datos que el módulo de Ventas expone al agente 4 (corte, facturación, reportes).
 * Lee exclusivamente de las vistas vw_a2_* (migración 002).
 */
export class IntegracionAgente4Service {
  constructor({ pool }) { this.pool = pool; }

  async listarVentas({ desde, hasta, idSucursal, idTurno, estado, limite = 500 } = {}) {
    const where = []; const vals = [];
    if (desde) { where.push('fecha_hora_cobro >= ?'); vals.push(`${desde} 00:00:00`); }
    if (hasta) { where.push('fecha_hora_cobro <= ?'); vals.push(`${hasta} 23:59:59`); }
    if (idSucursal) { where.push('id_sucursal = ?'); vals.push(idSucursal); }
    if (idTurno) { where.push('id_turno = ?'); vals.push(idTurno); }
    if (estado) { where.push('estado = ?'); vals.push(estado); }
    const [rows] = await this.pool.query(
      `SELECT * FROM vw_a2_ventas_cobradas ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY fecha_hora_cobro, id_venta LIMIT ?`, [...vals, Math.min(Number(limite), 5000)],
    );
    return rows;
  }

  async movimientosTurno(idTurno) {
    const [rows] = await this.pool.execute(
      'SELECT * FROM vw_a2_movimientos_turno WHERE id_turno = ? ORDER BY fecha_hora', [idTurno],
    );
    return rows.map((r) => ({ ...r, monto: num(r.monto), efecto_efectivo: num(r.efecto_efectivo) }));
  }

  /** Resumen por turno para el corte (RN20): ventas, pagos por forma, abonos, devoluciones y efectivo neto. */
  async resumenTurno(idTurno) {
    const [[ventas]] = await this.pool.execute(
      `SELECT COUNT(*) AS num_ventas, COALESCE(SUM(total), 0) AS total, COALESCE(SUM(ganancia), 0) AS ganancia,
              COALESCE(SUM(impuestos), 0) AS impuestos, COALESCE(SUM(monto_credito), 0) AS ventas_credito
       FROM vw_a2_ventas_cobradas WHERE id_turno = ?`, [idTurno],
    );
    const [pagos] = await this.pool.execute(
      `SELECT tipo, forma_pago_nombre, COALESCE(SUM(monto), 0) AS monto, COALESCE(SUM(comision), 0) AS comision
       FROM vw_a2_pagos_venta WHERE id_turno = ? GROUP BY tipo, forma_pago_nombre ORDER BY tipo`, [idTurno],
    );
    const [abonos] = await this.pool.execute(
      `SELECT tipo_forma_pago AS tipo, COALESCE(SUM(monto), 0) AS monto FROM vw_a2_abonos
       WHERE id_turno = ? GROUP BY tipo_forma_pago`, [idTurno],
    );
    const [[dev]] = await this.pool.execute(
      `SELECT COALESCE(SUM(CASE WHEN tipo = 'DEVOLUCION' THEN monto END), 0) AS devoluciones,
              COALESCE(SUM(CASE WHEN tipo = 'CANCELACION' THEN monto END), 0) AS cancelaciones,
              COALESCE(SUM(monto_reembolso_efectivo), 0) AS reembolso_efectivo,
              COALESCE(SUM(monto_ajuste_credito), 0) AS ajuste_credito,
              COALESCE(SUM(utilidad_devuelta), 0) AS utilidad_devuelta
       FROM vw_a2_devoluciones WHERE id_turno = ?`, [idTurno],
    );
    const [[efectivo]] = await this.pool.execute(
      'SELECT COALESCE(SUM(efecto_efectivo), 0) AS neto FROM vw_a2_movimientos_turno WHERE id_turno = ?', [idTurno],
    );
    const sumar = (arr) => deCentavos(arr.reduce((s, r) => s + aCentavos(r.monto), 0));
    return {
      idTurno: Number(idTurno),
      ventas: { numVentas: Number(ventas.num_ventas), total: num(ventas.total), ganancia: num(ventas.ganancia), impuestos: num(ventas.impuestos), ventasCredito: num(ventas.ventas_credito) },
      pagosPorForma: pagos.map((p) => ({ tipo: p.tipo, formaPago: p.forma_pago_nombre, monto: num(p.monto), comision: num(p.comision) })),
      abonos: { total: sumar(abonos), porForma: abonos.map((a) => ({ tipo: a.tipo, monto: num(a.monto) })) },
      devoluciones: {
        devoluciones: num(dev.devoluciones), cancelaciones: num(dev.cancelaciones), reembolsoEfectivo: num(dev.reembolso_efectivo),
        ajusteCredito: num(dev.ajuste_credito), utilidadDevuelta: num(dev.utilidad_devuelta),
      },
      efectivoNetoVentas: num(efectivo.neto),
      nota: 'No incluye fondo inicial ni entradas/salidas de efectivo (CU13), que son del agente 4.',
    };
  }
}
