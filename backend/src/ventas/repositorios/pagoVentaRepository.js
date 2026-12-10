import { mapPago } from './mapeos.js';

export const pagoVentaRepository = {
  async insertarVarios(db, idVenta, idTurno, pagos) {
    for (const p of pagos) {
      await db.execute(
        `INSERT INTO pago_venta (id_venta, id_forma_pago, forma_pago_nombre, tipo, monto, monto_recibido, cambio,
           comision, referencia, id_turno) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [idVenta, p.idFormaPago, p.formaPagoNombre, p.tipo, p.monto, p.montoRecibido, p.cambio, p.comision,
          p.referencia ?? null, idTurno],
      );
    }
  },

  async listarPorVenta(db, idVenta) {
    const [rows] = await db.execute('SELECT * FROM pago_venta WHERE id_venta = ? ORDER BY id_pago_venta', [idVenta]);
    return rows.map(mapPago);
  },
};
