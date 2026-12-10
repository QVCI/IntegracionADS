import { mapVenta } from './mapeos.js';

const SELECT_VENTA = `
  SELECT v.*, TRIM(CONCAT(c.nombres, ' ', COALESCE(c.apellidos, ''))) AS cliente_nombre
  FROM venta v LEFT JOIN cliente c ON c.id_cliente = v.id_cliente`;

export const ventaRepository = {
  async crearTicket(db, { idSucursal, idCaja, idUsuario, nombreTicket = null }) {
    const [r] = await db.execute(
      'INSERT INTO venta (id_sucursal, id_caja, id_usuario, nombre_ticket, estado) VALUES (?, ?, ?, ?, \'PENDIENTE\')',
      [idSucursal, idCaja ?? null, idUsuario, nombreTicket],
    );
    return r.insertId;
  },

  async obtener(db, idVenta, { bloquear = false } = {}) {
    const sql = bloquear
      ? 'SELECT * FROM venta WHERE id_venta = ? FOR UPDATE'
      : `${SELECT_VENTA} WHERE v.id_venta = ?`;
    const [rows] = await db.execute(sql, [idVenta]);
    return mapVenta(rows[0]) ?? null;
  },

  async listarTickets(db, { idSucursal, idUsuario }) {
    const [rows] = await db.execute(
      `${SELECT_VENTA} WHERE v.estado = 'PENDIENTE' AND v.id_sucursal = ? AND v.id_usuario = ? ORDER BY v.id_venta`,
      [idSucursal, idUsuario],
    );
    return rows.map(mapVenta);
  },

  async actualizarCabecera(db, idVenta, { nombreTicket, idCliente, tipoPrecio, notas }) {
    const sets = []; const vals = [];
    if (nombreTicket !== undefined) { sets.push('nombre_ticket = ?'); vals.push(nombreTicket); }
    if (idCliente !== undefined) { sets.push('id_cliente = ?'); vals.push(idCliente); }
    if (tipoPrecio !== undefined) { sets.push('tipo_precio = ?'); vals.push(tipoPrecio); }
    if (notas !== undefined) { sets.push('notas = ?'); vals.push(notas); }
    if (!sets.length) return;
    sets.push('version = version + 1');
    await db.execute(`UPDATE venta SET ${sets.join(', ')} WHERE id_venta = ? AND estado = 'PENDIENTE'`, [...vals, idVenta]);
  },

  async actualizarTotales(db, idVenta, { subtotal, impuestos, total, ganancia }) {
    await db.execute(
      'UPDATE venta SET subtotal = ?, impuestos = ?, total = ?, ganancia = ?, version = version + 1 WHERE id_venta = ?',
      [subtotal, impuestos, total, ganancia, idVenta],
    );
  },

  async eliminarTicket(db, idVenta) {
    const [r] = await db.execute('DELETE FROM venta WHERE id_venta = ? AND estado = \'PENDIENTE\'', [idVenta]);
    return r.affectedRows;
  },

  async marcarCobrada(db, idVenta, d) {
    const [r] = await db.execute(
      `UPDATE venta SET estado = 'COMPLETADA', folio = ?, id_turno = ?, id_usuario_cobro = ?, id_caja = ?,
         id_cliente = ?, es_credito = ?, monto_credito = ?, cambio = ?, subtotal = ?, impuestos = ?, total = ?,
         ganancia = ?, notas = COALESCE(?, notas), fecha_hora_cobro = NOW(), version = version + 1
       WHERE id_venta = ? AND estado = 'PENDIENTE'`,
      [d.folio, d.idTurno, d.idUsuarioCobro, d.idCaja ?? null, d.idCliente ?? null, d.esCredito ? 1 : 0,
        d.montoCredito, d.cambio, d.subtotal, d.impuestos, d.total, d.ganancia, d.notas ?? null, idVenta],
    );
    return r.affectedRows;
  },

  async marcarCancelada(db, idVenta, { motivo, idUsuario }) {
    const [r] = await db.execute(
      `UPDATE venta SET estado = 'CANCELADA', motivo_cancelacion = ?, id_usuario_cancelacion = ?,
         fecha_cancelacion = NOW(), version = version + 1
       WHERE id_venta = ? AND estado = 'COMPLETADA'`,
      [motivo, idUsuario, idVenta],
    );
    return r.affectedRows;
  },

  async listarVentas(db, f) {
    const where = ['v.estado IN (\'COMPLETADA\', \'CANCELADA\')']; const vals = [];
    if (f.idSucursal) { where.push('v.id_sucursal = ?'); vals.push(f.idSucursal); }
    if (f.desde) { where.push('v.fecha_hora_cobro >= ?'); vals.push(`${f.desde} 00:00:00`); }
    if (f.hasta) { where.push('v.fecha_hora_cobro <= ?'); vals.push(`${f.hasta} 23:59:59`); }
    if (f.folio) { where.push('v.folio = ?'); vals.push(f.folio); }
    if (f.idCliente) { where.push('v.id_cliente = ?'); vals.push(f.idCliente); }
    if (f.idTurno) { where.push('v.id_turno = ?'); vals.push(f.idTurno); }
    if (f.idUsuario) { where.push('v.id_usuario_cobro = ?'); vals.push(f.idUsuario); }
    if (f.estado) { where.push('v.estado = ?'); vals.push(f.estado); }
    const limite = Math.min(Number(f.limite ?? 50), 200); const offset = Math.max(0, Number(f.offset ?? 0));
    const [rows] = await db.query(
      `${SELECT_VENTA} WHERE ${where.join(' AND ')} ORDER BY v.fecha_hora_cobro DESC, v.id_venta DESC LIMIT ? OFFSET ?`,
      [...vals, limite, offset],
    );
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM venta v WHERE ${where.join(' AND ')}`, vals);
    return { ventas: rows.map(mapVenta), total: Number(total), limite, offset };
  },
};
