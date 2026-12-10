import { mapDetalle } from './mapeos.js';

export const detalleVentaRepository = {
  async listarPorVenta(db, idVenta, { bloquear = false } = {}) {
    const [rows] = await db.execute(
      `SELECT * FROM detalle_venta WHERE id_venta = ? ORDER BY id_detalle_venta${bloquear ? ' FOR UPDATE' : ''}`,
      [idVenta],
    );
    return rows.map(mapDetalle);
  },

  async insertar(db, idVenta, d) {
    const [r] = await db.execute(
      `INSERT INTO detalle_venta (id_venta, id_producto, codigo_barras, descripcion, id_departamento, usa_inventario,
         es_producto_comun, cantidad, precio_unitario, costo_unitario, tasa_iva, importe)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [idVenta, d.idProducto ?? null, d.codigoBarras ?? null, d.descripcion, d.idDepartamento ?? null,
        d.usaInventario ? 1 : 0, d.esProductoComun ? 1 : 0, d.cantidad, d.precioUnitario, d.costoUnitario ?? 0,
        d.tasaIva ?? 0, d.importe],
    );
    return r.insertId;
  },

  async actualizarRenglon(db, idDetalle, { cantidad, precioUnitario, costoUnitario, tasaIva, importe }) {
    await db.execute(
      `UPDATE detalle_venta SET cantidad = ?, precio_unitario = ?, costo_unitario = ?, tasa_iva = ?, importe = ?
       WHERE id_detalle_venta = ?`,
      [cantidad, precioUnitario, costoUnitario, tasaIva, importe, idDetalle],
    );
  },

  async eliminar(db, idDetalle) {
    await db.execute('DELETE FROM detalle_venta WHERE id_detalle_venta = ?', [idDetalle]);
  },

  async sumarDevuelta(db, idDetalle, cantidad) {
    const [r] = await db.execute(
      'UPDATE detalle_venta SET cantidad_devuelta = cantidad_devuelta + ? WHERE id_detalle_venta = ? AND cantidad_devuelta + ? <= cantidad',
      [cantidad, idDetalle, cantidad],
    );
    return r.affectedRows;
  },
};
