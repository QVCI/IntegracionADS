import { num } from '../shared/dinero.js';

export const mapAbono = (r) => r && ({
  idAbono: r.id_abono, idCliente: r.id_cliente, clienteNombre: r.cliente_nombre ?? undefined,
  idSucursal: r.id_sucursal, idTurno: r.id_turno, idUsuario: r.id_usuario, idCaja: r.id_caja,
  idFormaPago: r.id_forma_pago, formaPagoNombre: r.forma_pago_nombre, tipoFormaPago: r.tipo_forma_pago,
  monto: num(r.monto), montoRecibido: num(r.monto_recibido), cambio: num(r.cambio), referencia: r.referencia,
  saldoAnterior: num(r.saldo_anterior), saldoNuevo: num(r.saldo_nuevo), fechaAbono: r.fecha_abono,
});

const SELECT = `SELECT a.*, TRIM(CONCAT(c.nombres, ' ', COALESCE(c.apellidos, ''))) AS cliente_nombre
                FROM abono a JOIN cliente c ON c.id_cliente = a.id_cliente`;

export const abonoRepository = {
  async insertar(db, a) {
    const [r] = await db.execute(
      `INSERT INTO abono (id_cliente, id_sucursal, id_turno, id_usuario, id_caja, id_forma_pago, forma_pago_nombre,
         tipo_forma_pago, monto, monto_recibido, cambio, referencia, saldo_anterior, saldo_nuevo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [a.idCliente, a.idSucursal, a.idTurno, a.idUsuario, a.idCaja ?? null, a.idFormaPago, a.formaPagoNombre,
        a.tipoFormaPago, a.monto, a.montoRecibido, a.cambio, a.referencia ?? null, a.saldoAnterior, a.saldoNuevo],
    );
    return r.insertId;
  },
  async obtener(db, idAbono) {
    const [rows] = await db.execute(`${SELECT} WHERE a.id_abono = ?`, [idAbono]);
    return mapAbono(rows[0]) ?? null;
  },
  async listar(db, { idCliente, idTurno, limite = 100 }) {
    const where = []; const vals = [];
    if (idCliente) { where.push('a.id_cliente = ?'); vals.push(idCliente); }
    if (idTurno) { where.push('a.id_turno = ?'); vals.push(idTurno); }
    const [rows] = await db.query(
      `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.fecha_abono DESC, a.id_abono DESC LIMIT ?`,
      [...vals, Math.min(Number(limite), 500)],
    );
    return rows.map(mapAbono);
  },
};
