import { num } from '../shared/dinero.js';

export const mapCliente = (r) => r && ({
  idCliente: r.id_cliente,
  nombres: r.nombres,
  apellidos: r.apellidos,
  nombreCompleto: [r.nombres, r.apellidos].filter(Boolean).join(' '),
  telefono: r.telefono,
  correoElectronico: r.correo_electronico,
  domicilio1: r.domicilio1,
  domicilio2: r.domicilio2,
  colonia: r.colonia,
  municipio: r.municipio,
  estadoGeografico: r.estado_geografico,
  codigoPostal: r.codigo_postal,
  notas: r.notas,
  tieneCreditoAutorizado: Boolean(r.tiene_credito_autorizado),
  limiteCredito: num(r.limite_credito),
  saldoActual: num(r.saldo_actual),
  fechaUltimoPago: r.fecha_ultimo_pago,
  fechaRegistro: r.fecha_registro,
  activo: Boolean(r.activo),
});

const COLUMNAS = {
  nombres: 'nombres', apellidos: 'apellidos', telefono: 'telefono', correoElectronico: 'correo_electronico',
  domicilio1: 'domicilio1', domicilio2: 'domicilio2', colonia: 'colonia', municipio: 'municipio',
  estadoGeografico: 'estado_geografico', codigoPostal: 'codigo_postal', notas: 'notas',
};

export const clienteRepository = {
  async insertar(db, datos, idUsuario) {
    const cols = Object.keys(COLUMNAS).filter((k) => datos[k] !== undefined);
    const [r] = await db.execute(
      `INSERT INTO cliente (${cols.map((k) => COLUMNAS[k]).join(', ')}, id_usuario_registro)
       VALUES (${cols.map(() => '?').join(', ')}, ?)`,
      [...cols.map((k) => datos[k]), idUsuario],
    );
    return r.insertId;
  },

  async actualizar(db, idCliente, datos) {
    const cols = Object.keys(COLUMNAS).filter((k) => datos[k] !== undefined);
    if (!cols.length) return;
    await db.execute(
      `UPDATE cliente SET ${cols.map((k) => `${COLUMNAS[k]} = ?`).join(', ')} WHERE id_cliente = ?`,
      [...cols.map((k) => datos[k]), idCliente],
    );
  },

  async obtener(db, idCliente, { bloquear = false } = {}) {
    const [rows] = await db.execute(`SELECT * FROM cliente WHERE id_cliente = ?${bloquear ? ' FOR UPDATE' : ''}`, [idCliente]);
    return mapCliente(rows[0]) ?? null;
  },

  async listar(db, { q, soloConCredito, incluirInactivos, limite = 50, offset = 0 }) {
    const where = []; const vals = [];
    if (!incluirInactivos) where.push('activo = TRUE');
    if (soloConCredito) where.push('tiene_credito_autorizado = TRUE');
    if (q) {
      where.push('(CONCAT(nombres, \' \', COALESCE(apellidos, \'\')) LIKE ? OR telefono LIKE ? OR id_cliente = ?)');
      vals.push(`%${q}%`, `%${q}%`, Number(q) || 0);
    }
    const [rows] = await db.query(
      `SELECT * FROM cliente ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY nombres, apellidos LIMIT ? OFFSET ?`,
      [...vals, Math.min(Number(limite), 200), Number(offset)],
    );
    return rows.map(mapCliente);
  },

  async actualizarCredito(db, idCliente, { tieneCreditoAutorizado, limiteCredito }) {
    await db.execute('UPDATE cliente SET tiene_credito_autorizado = ?, limite_credito = ? WHERE id_cliente = ?',
      [tieneCreditoAutorizado ? 1 : 0, limiteCredito, idCliente]);
  },

  async actualizarSaldo(db, idCliente, saldoNuevo, { esAbono = false } = {}) {
    await db.execute(
      `UPDATE cliente SET saldo_actual = ?${esAbono ? ', fecha_ultimo_pago = NOW()' : ''} WHERE id_cliente = ?`,
      [saldoNuevo, idCliente],
    );
  },

  async desactivar(db, idCliente) {
    await db.execute('UPDATE cliente SET activo = FALSE WHERE id_cliente = ?', [idCliente]);
  },

  async insertarHistorialCredito(db, h) {
    await db.execute(
      `INSERT INTO historial_credito_cliente (id_cliente, id_usuario, autorizado_anterior, autorizado_nuevo,
         limite_anterior, limite_nuevo, motivo) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [h.idCliente, h.idUsuario, h.autorizadoAnterior ? 1 : 0, h.autorizadoNuevo ? 1 : 0, h.limiteAnterior,
        h.limiteNuevo, h.motivo ?? null],
    );
  },

  async listarHistorialCredito(db, idCliente) {
    const [rows] = await db.execute(
      'SELECT * FROM historial_credito_cliente WHERE id_cliente = ? ORDER BY fecha_hora DESC, id_historial DESC', [idCliente],
    );
    return rows.map((r) => ({
      fechaHora: r.fecha_hora, idUsuario: r.id_usuario, autorizadoAnterior: Boolean(r.autorizado_anterior),
      autorizadoNuevo: Boolean(r.autorizado_nuevo), limiteAnterior: num(r.limite_anterior), limiteNuevo: num(r.limite_nuevo),
      motivo: r.motivo,
    }));
  },
};
