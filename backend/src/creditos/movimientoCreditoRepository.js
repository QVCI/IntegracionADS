import { num } from '../shared/dinero.js';

export const movimientoCreditoRepository = {
  async insertar(db, m) {
    await db.execute(
      `INSERT INTO movimiento_credito (id_cliente, tipo, cargo, abono, saldo_anterior, saldo_nuevo, id_venta, id_abono,
         id_devolucion, id_usuario, id_turno) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [m.idCliente, m.tipo, m.cargo ?? 0, m.abono ?? 0, m.saldoAnterior, m.saldoNuevo, m.idVenta ?? null,
        m.idAbono ?? null, m.idDevolucion ?? null, m.idUsuario, m.idTurno ?? null],
    );
  },

  async listarPorCliente(db, idCliente, { desde, hasta } = {}) {
    const where = ['m.id_cliente = ?']; const vals = [idCliente];
    if (desde) { where.push('m.fecha_hora >= ?'); vals.push(`${desde} 00:00:00`); }
    if (hasta) { where.push('m.fecha_hora <= ?'); vals.push(`${hasta} 23:59:59`); }
    const [rows] = await db.execute(
      `SELECT m.*, v.folio FROM movimiento_credito m LEFT JOIN venta v ON v.id_venta = m.id_venta
       WHERE ${where.join(' AND ')} ORDER BY m.fecha_hora, m.id_movimiento_credito`, vals,
    );
    return rows.map((r) => ({
      idMovimientoCredito: r.id_movimiento_credito, tipo: r.tipo, cargo: num(r.cargo), abono: num(r.abono),
      saldoAnterior: num(r.saldo_anterior), saldoNuevo: num(r.saldo_nuevo), idVenta: r.id_venta, folioVenta: r.folio,
      idAbono: r.id_abono, idDevolucion: r.id_devolucion, idUsuario: r.id_usuario, fechaHora: r.fecha_hora,
    }));
  },
};
