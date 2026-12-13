import { ErrorNegocio } from '../shared/errores.js';

export class ProductoProveedorService {
  constructor(pool, catalogoPuerto) {
    this.pool = pool;
    this.catalogoPuerto = catalogoPuerto;
  }

  async listarPorProveedor(idProveedor) {
    const [rows] = await this.pool.query(
      `SELECT id_producto_proveedor AS idProductoProveedor, id_producto AS idProducto,
              id_proveedor AS idProveedor, codigo_proveedor AS codigoProveedor,
              ultimo_costo AS ultimoCosto, tiempo_entrega_dias AS tiempoEntregaDias,
              es_principal AS esPrincipal, fecha_ultima_compra AS fechaUltimaCompra
       FROM producto_proveedor
       WHERE id_proveedor = ? AND activo = 1`,
      [idProveedor]
    );

    if (!rows.length) return [];
    const productos = await this.catalogoPuerto.obtenerProductosPorIds(
      rows.map((r) => r.idProducto)
    );
    const mapa = new Map(productos.map((p) => [Number(p.idProducto), p]));

    return rows
      .filter((r) => mapa.get(Number(r.idProducto))?.activo !== false)
      .map((r) => ({
      ...r,
      ultimoCosto: Number(r.ultimoCosto),
      esPrincipal: Boolean(r.esPrincipal),
      producto: mapa.get(Number(r.idProducto)) || null,
      }));
  }

  async asociarProducto({
    idProveedor,
    idProducto,
    codigoProveedor = null,
    ultimoCosto = null,
    tiempoEntregaDias = 1,
    esPrincipal = false,
  }) {
    const producto = await this.catalogoPuerto.obtenerProducto(idProducto);
    if (!producto) {
      throw new ErrorNegocio('PRODUCTO_NO_ENCONTRADO', 'El producto no existe en el catálogo', 404);
    }
    if (producto.activo === false) {
      throw new ErrorNegocio('PRODUCTO_INACTIVO', 'El producto está dado de baja', 409);
    }
    const [prov] = await this.pool.query('SELECT activo FROM proveedor WHERE id_proveedor = ?', [idProveedor]);
    if (!prov.length || !prov[0].activo) {
      throw new ErrorNegocio('PROVEEDOR_NO_ENCONTRADO', 'El proveedor no existe o está dado de baja', 404);
    }
    if (ultimoCosto === null || ultimoCosto === undefined || ultimoCosto === '') ultimoCosto = producto.precioCosto ?? 0;
    if (Number(ultimoCosto) < 0) {
      throw new ErrorNegocio('VALIDACION', 'El costo no puede ser negativo', 400);
    }

    const tx = await this.pool.getConnection();
    try {
      await tx.beginTransaction();

      if (esPrincipal) {
        await tx.query('UPDATE producto_proveedor SET es_principal = 0 WHERE id_producto = ?', [
          idProducto,
        ]);
      }

      await tx.query(
        `INSERT INTO producto_proveedor
           (id_producto, id_proveedor, codigo_proveedor, ultimo_costo, tiempo_entrega_dias, es_principal, activo)
         VALUES (?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE
           codigo_proveedor = VALUES(codigo_proveedor),
           ultimo_costo = VALUES(ultimo_costo),
           tiempo_entrega_dias = VALUES(tiempo_entrega_dias),
           es_principal = VALUES(es_principal),
           activo = 1`,
        [
          idProducto,
          idProveedor,
          codigoProveedor?.trim() || null,
          Number(ultimoCosto),
          Number(tiempoEntregaDias),
          esPrincipal ? 1 : 0,
        ]
      );

      await tx.commit();
      return { idProveedor: Number(idProveedor), idProducto: Number(idProducto), esPrincipal: Boolean(esPrincipal) };
    } catch (err) {
      await tx.rollback();
      throw err;
    } finally {
      tx.release();
    }
  }

  async validarProductosDeProveedor(idProveedor, idsProductos, conn = this.pool) {
    if (!idsProductos.length) return new Map();
    const placeholders = idsProductos.map(() => '?').join(',');
    const [rows] = await conn.query(
      `SELECT id_producto AS idProducto, codigo_proveedor AS codigoProveedor, ultimo_costo AS ultimoCosto
       FROM producto_proveedor
       WHERE id_proveedor = ? AND activo = 1 AND id_producto IN (${placeholders})`,
      [idProveedor, ...idsProductos]
    );
    const mapa = new Map(rows.map((r) => [Number(r.idProducto), r]));
    for (const idProd of idsProductos) {
      if (!mapa.has(Number(idProd))) {
        throw new ErrorNegocio(
          'PRODUCTO_NO_ASOCIADO_PROVEEDOR',
          `El producto ${idProd} no está asociado al proveedor seleccionado (RN14)`,
          400,
          { idProducto: idProd, idProveedor }
        );
      }
    }
    return mapa;
  }
}
