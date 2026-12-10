import { num } from '../shared/dinero.js';

const mapDevolucion = (r) => r && ({
  idDevolucion: r.id_devolucion, idVenta: r.id_venta, tipo: r.tipo, idSucursal: r.id_sucursal, idTurno: r.id_turno,
  idUsuario: r.id_usuario, fechaHora: r.fecha_hora, motivo: r.motivo, monto: num(r.monto),
  costoDevuelto: num(r.costo_devuelto), montoReembolsoEfectivo: num(r.monto_reembolso_efectivo),
  montoAjusteCredito: num(r.monto_ajuste_credito),
});

export const devolucionRepository = {
  async insertar(db, d) {
    const [r] = await db.execute(
      `INSERT INTO devolucion (id_venta, tipo, id_sucursal, id_turno, id_usuario, motivo, monto, costo_devuelto,
         monto_reembolso_efectivo, monto_ajuste_credito) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.idVenta, d.tipo, d.idSucursal, d.idTurno, d.idUsuario, d.motivo, d.monto, d.costoDevuelto,
        d.montoReembolsoEfectivo, d.montoAjusteCredito],
    );
    return r.insertId;
  },
  async insertarDetalle(db, idDevolucion, l) {
    await db.execute(
      `INSERT INTO detalle_devolucion (id_devolucion, id_detalle_venta, id_producto, cantidad, precio_unitario,
         costo_unitario, importe) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [idDevolucion, l.idDetalleVenta, l.idProducto ?? null, l.cantidad, l.precioUnitario, l.costoUnitario, l.importe],
    );
  },
  async creditoRevertido(db, idVenta) {
    const [[r]] = await db.execute('SELECT COALESCE(SUM(monto_ajuste_credito), 0) AS t FROM devolucion WHERE id_venta = ?', [idVenta]);
    return num(r.t);
  },
  async listarPorVenta(db, idVenta) {
    const [rows] = await db.execute('SELECT * FROM devolucion WHERE id_venta = ? ORDER BY id_devolucion', [idVenta]);
    const [det] = await db.execute(
      `SELECT dd.*, dv.descripcion FROM detalle_devolucion dd
       JOIN devolucion d ON d.id_devolucion = dd.id_devolucion
       JOIN detalle_venta dv ON dv.id_detalle_venta = dd.id_detalle_venta
       WHERE d.id_venta = ? ORDER BY dd.id_detalle_devolucion`, [idVenta],
    );
    return rows.map((r) => ({
      ...mapDevolucion(r),
      articulos: det.filter((x) => x.id_devolucion === r.id_devolucion).map((x) => ({
        idDetalleVenta: x.id_detalle_venta, idProducto: x.id_producto, descripcion: x.descripcion,
        cantidad: num(x.cantidad), precioUnitario: num(x.precio_unitario), importe: num(x.importe),
      })),
    }));
  },
};
