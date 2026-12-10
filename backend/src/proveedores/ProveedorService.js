import { ErrorNegocio } from '../shared/errores.js';

export class ProveedorService {
  constructor(pool) {
    this.pool = pool;
  }

  async listar({ q = '', incluirInactivos = false } = {}) {
    const filtros = [];
    const params = [];

    if (!incluirInactivos) {
      filtros.push('activo = 1');
    }
    if (q.trim()) {
      filtros.push('(razon_social LIKE ? OR nombre_comercial LIKE ? OR rfc LIKE ?)');
      const term = `%${q.trim()}%`;
      params.push(term, term, term);
    }

    const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
    const [rows] = await this.pool.query(
      `SELECT id_proveedor AS idProveedor, rfc, razon_social AS razonSocial,
              nombre_comercial AS nombreComercial, contacto_nombre AS contactoNombre,
              telefono, correo, direccion, dias_credito AS diasCredito, activo, creado_en AS creadoEn
       FROM proveedor ${where} ORDER BY razon_social ASC`,
      params
    );
    return rows;
  }

  async obtenerPorId(idProveedor) {
    const [rows] = await this.pool.query(
      `SELECT id_proveedor AS idProveedor, rfc, razon_social AS razonSocial,
              nombre_comercial AS nombreComercial, contacto_nombre AS contactoNombre,
              telefono, correo, direccion, dias_credito AS diasCredito, activo
       FROM proveedor WHERE id_proveedor = ?`,
      [idProveedor]
    );
    if (!rows.length) {
      throw new ErrorNegocio('PROVEEDOR_NO_ENCONTRADO', 'El proveedor solicitado no existe', 404);
    }
    return rows[0];
  }

  async crear(datos) {
    if (!datos?.razonSocial?.trim()) {
      throw new ErrorNegocio('VALIDACION', 'La razón social del proveedor es obligatoria', 400, {
        campos: ['razonSocial'],
      });
    }

    const [res] = await this.pool.query(
      `INSERT INTO proveedor (rfc, razon_social, nombre_comercial, contacto_nombre, telefono, correo, direccion, dias_credito)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        datos.rfc?.trim().toUpperCase() || null,
        datos.razonSocial.trim(),
        datos.nombreComercial?.trim() || null,
        datos.contactoNombre?.trim() || null,
        datos.telefono?.trim() || null,
        datos.correo?.trim() || null,
        datos.direccion?.trim() || null,
        Number(datos.diasCredito ?? 0),
      ]
    );
    return this.obtenerPorId(res.insertId);
  }

  async actualizar(idProveedor, datos) {
    await this.obtenerPorId(idProveedor);
    if (!datos?.razonSocial?.trim()) {
      throw new ErrorNegocio('VALIDACION', 'La razón social es obligatoria', 400);
    }

    await this.pool.query(
      `UPDATE proveedor
       SET rfc = ?, razon_social = ?, nombre_comercial = ?, contacto_nombre = ?,
           telefono = ?, correo = ?, direccion = ?, dias_credito = ?
       WHERE id_proveedor = ?`,
      [
        datos.rfc?.trim().toUpperCase() || null,
        datos.razonSocial.trim(),
        datos.nombreComercial?.trim() || null,
        datos.contactoNombre?.trim() || null,
        datos.telefono?.trim() || null,
        datos.correo?.trim() || null,
        datos.direccion?.trim() || null,
        Number(datos.diasCredito ?? 0),
        idProveedor,
      ]
    );
    return this.obtenerPorId(idProveedor);
  }

  async darDeBaja(idProveedor) {
    await this.obtenerPorId(idProveedor);
    const [pendientes] = await this.pool.query(
      `SELECT COUNT(*) AS total FROM orden_compra
       WHERE id_proveedor = ? AND estado IN ('BORRADOR', 'PENDIENTE', 'ENVIADA')`,
      [idProveedor]
    );
    if (pendientes[0].total > 0) {
      throw new ErrorNegocio(
        'PROVEEDOR_CON_ORDENES_ACTIVAS',
        'No se puede dar de baja un proveedor con órdenes de compra activas',
        409
      );
    }

    await this.pool.query('UPDATE proveedor SET activo = 0 WHERE id_proveedor = ?', [idProveedor]);
    return { idProveedor: Number(idProveedor), activo: 0 };
  }

  async historialCompras(idProveedor) {
    await this.obtenerPorId(idProveedor);
    const [rows] = await this.pool.query(
      `SELECT id_orden_compra AS idOrdenCompra, folio, id_sucursal AS idSucursal,
              estado, subtotal, impuestos, total, fecha_creacion AS fechaCreacion,
              fecha_recepcion AS fechaRecepcion
       FROM orden_compra
       WHERE id_proveedor = ?
       ORDER BY fecha_creacion DESC`,
      [idProveedor]
    );
    return rows;
  }
}
