import { ErrorNegocio } from '../shared/errores.js';

export class OrdenCompraService {
  constructor(
    pool,
    proveedorService,
    productoProveedorService,
    detalleService,
    stockService,
    configuracionPuerto,
    catalogoPuerto
  ) {
    this.pool = pool;
    this.proveedorService = proveedorService;
    this.productoProveedorService = productoProveedorService;
    this.detalleService = detalleService;
    this.stockService = stockService;
    this.configuracionPuerto = configuracionPuerto;
    this.catalogoPuerto = catalogoPuerto;
  }

  async validarModuloHabilitado() {
    const cfg = await this.configuracionPuerto.obtenerConfiguracionCompras();
    if (!cfg?.comprasHabilitadas) {
      throw new ErrorNegocio(
        'COMPRAS_DESHABILITADAS',
        'El módulo de Compras está deshabilitado en Configuración (RN16)',
        403
      );
    }
    if (!cfg?.contactoNegocioCompleto) {
      throw new ErrorNegocio(
        'DATOS_NEGOCIO_INCOMPLETOS',
        'Configure los datos de contacto del negocio antes de generar órdenes (RN16)',
        400
      );
    }
    return cfg;
  }

  async crearOrden({
    idSucursal,
    idAlmacenDestino = null,
    idProveedor,
    idUsuarioCrea,
    items,
    notas = null,
    fechaEntregaEstimada = null,
    idRecomendacionIa = null,
    estadoInicial = 'PENDIENTE',
  }) {
    await this.validarModuloHabilitado();

    if (!['BORRADOR', 'PENDIENTE'].includes(estadoInicial)) {
      throw new ErrorNegocio('ESTADO_INVALIDO', 'Estado inicial de orden no válido', 400);
    }

    const proveedor = await this.proveedorService.obtenerPorId(idProveedor);
    if (!proveedor.activo) {
      throw new ErrorNegocio('PROVEEDOR_INACTIVO', 'El proveedor se encuentra dado de baja', 400);
    }

    const idsProductos = items.map((i) => Number(i.idProducto));
    if (new Set(idsProductos).size !== idsProductos.length) {
      throw new ErrorNegocio('PRODUCTOS_DUPLICADOS', 'No repita el mismo producto en la orden', 400);
    }

    const mapaRel = await this.productoProveedorService.validarProductosDeProveedor(
      idProveedor,
      idsProductos
    );

    const { detalles, subtotal, impuestos, total } = this.detalleService.calcularLineasYTotales(
      items,
      mapaRel
    );

    const tx = await this.pool.getConnection();
    try {
      await tx.beginTransaction();

      const almacen = idAlmacenDestino
        ? { idAlmacen: idAlmacenDestino }
        : await this.stockService.obtenerOInicializarAlmacenPrincipal(idSucursal, tx);

      const folio = `OC-${idSucursal}-${Date.now()}`;

      const [ocRes] = await tx.query(
        `INSERT INTO orden_compra
           (folio, id_sucursal, id_almacen_destino, id_proveedor, id_usuario_crea,
            id_recomendacion_ia, estado, subtotal, impuestos, total, notas, fecha_entrega_estimada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          folio,
          idSucursal,
          almacen.idAlmacen,
          idProveedor,
          idUsuarioCrea,
          idRecomendacionIa,
          estadoInicial,
          subtotal,
          impuestos,
          total,
          notas?.trim() || null,
          fechaEntregaEstimada || null,
        ]
      );

      const idOrdenCompra = ocRes.insertId;

      for (const det of detalles) {
        await tx.query(
          `INSERT INTO detalle_orden_compra
             (id_orden_compra, id_producto, codigo_proveedor, cantidad_solicitada,
              costo_unitario, tasa_iva, subtotal, impuesto, total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            idOrdenCompra,
            det.idProducto,
            det.codigoProveedor,
            det.cantidadSolicitada,
            det.costoUnitario,
            det.tasaIva,
            det.subtotal,
            det.impuesto,
            det.total,
          ]
        );
      }

      await tx.commit();
      return this.obtenerPorId(idOrdenCompra);
    } catch (err) {
      await tx.rollback();
      throw err;
    } finally {
      tx.release();
    }
  }

  async listar({ idSucursal, idProveedor, estado, desde, hasta } = {}) {
    const conds = [];
    const params = [];

    if (idSucursal) {
      conds.push('oc.id_sucursal = ?');
      params.push(idSucursal);
    }
    if (idProveedor) {
      conds.push('oc.id_proveedor = ?');
      params.push(idProveedor);
    }
    if (estado) {
      conds.push('oc.estado = ?');
      params.push(estado);
    }
    if (desde) {
      conds.push('oc.fecha_creacion >= ?');
      params.push(desde);
    }
    if (hasta) {
      conds.push('oc.fecha_creacion <= ?');
      params.push(hasta);
    }

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const [rows] = await this.pool.query(
      `SELECT oc.id_orden_compra AS idOrdenCompra, oc.folio, oc.id_sucursal AS idSucursal,
              oc.id_almacen_destino AS idAlmacenDestino, oc.id_proveedor AS idProveedor,
              p.razon_social AS proveedorNombre, p.correo AS proveedorCorreo,
              oc.id_usuario_crea AS idUsuarioCrea, oc.id_recomendacion_ia AS idRecomendacionIa,
              oc.estado, oc.subtotal, oc.impuestos, oc.total,
              oc.fecha_creacion AS fechaCreacion, oc.fecha_envio AS fechaEnvio,
              oc.fecha_entrega_estimada AS fechaEntregaEstimada, oc.fecha_recepcion AS fechaRecepcion
       FROM orden_compra oc
       INNER JOIN proveedor p ON p.id_proveedor = oc.id_proveedor
       ${where}
       ORDER BY oc.fecha_creacion DESC`,
      params
    );
    return rows;
  }

  async obtenerPorId(idOrdenCompra) {
    const [rows] = await this.pool.query(
      `SELECT oc.id_orden_compra AS idOrdenCompra, oc.folio, oc.id_sucursal AS idSucursal,
              oc.id_almacen_destino AS idAlmacenDestino, a.nombre AS almacenDestinoNombre,
              oc.id_proveedor AS idProveedor, p.razon_social AS proveedorNombre,
              p.rfc AS proveedorRfc, p.correo AS proveedorCorreo, p.telefono AS proveedorTelefono,
              oc.id_usuario_crea AS idUsuarioCrea, oc.id_usuario_recibe AS idUsuarioRecibe,
              oc.id_recomendacion_ia AS idRecomendacionIa,
              oc.estado, oc.subtotal, oc.impuestos, oc.total, oc.notas,
              oc.motivo_cancelacion AS motivoCancelacion,
              oc.fecha_creacion AS fechaCreacion, oc.fecha_envio AS fechaEnvio,
              oc.fecha_entrega_estimada AS fechaEntregaEstimada, oc.fecha_recepcion AS fechaRecepcion
       FROM orden_compra oc
       INNER JOIN proveedor p ON p.id_proveedor = oc.id_proveedor
       INNER JOIN almacen a ON a.id_almacen = oc.id_almacen_destino
       WHERE oc.id_orden_compra = ?`,
      [idOrdenCompra]
    );
    if (!rows.length) {
      throw new ErrorNegocio('ORDEN_NO_ENCONTRADA', 'La orden de compra no existe', 404);
    }

    const [detalles] = await this.pool.query(
      `SELECT id_detalle_oc AS idDetalleOc, id_producto AS idProducto,
              codigo_proveedor AS codigoProveedor, cantidad_solicitada AS cantidadSolicitada,
              cantidad_recibida AS cantidadRecibida, costo_unitario AS costoUnitario,
              tasa_iva AS tasaIva, subtotal, impuesto, total
       FROM detalle_orden_compra
       WHERE id_orden_compra = ?`,
      [idOrdenCompra]
    );

    const productos = await this.catalogoPuerto.obtenerProductosPorIds(
      detalles.map((d) => d.idProducto)
    );
    const mapa = new Map(productos.map((p) => [Number(p.idProducto), p]));

    return {
      ...rows[0],
      subtotal: Number(rows[0].subtotal),
      impuestos: Number(rows[0].impuestos),
      total: Number(rows[0].total),
      detalles: detalles.map((d) => ({
        ...d,
        cantidadSolicitada: Number(d.cantidadSolicitada),
        cantidadRecibida: Number(d.cantidadRecibida),
        costoUnitario: Number(d.costoUnitario),
        subtotal: Number(d.subtotal),
        impuesto: Number(d.impuesto),
        total: Number(d.total),
        producto: mapa.get(Number(d.idProducto)) || null,
      })),
    };
  }

  async marcarComoEnviada(idOrdenCompra) {
    const orden = await this.obtenerPorId(idOrdenCompra);
    if (!['BORRADOR', 'PENDIENTE'].includes(orden.estado)) {
      throw new ErrorNegocio(
        'TRANSICION_ESTADO_INVALIDA',
        `No se puede enviar una orden en estado ${orden.estado}`,
        409
      );
    }

    await this.pool.query(
      `UPDATE orden_compra SET estado = 'ENVIADA', fecha_envio = NOW() WHERE id_orden_compra = ?`,
      [idOrdenCompra]
    );
    return this.obtenerPorId(idOrdenCompra);
  }

  async cancelarOrden(idOrdenCompra, motivo) {
    if (!motivo?.trim()) {
      throw new ErrorNegocio('MOTIVO_REQUERIDO', 'Debe indicar el motivo de cancelación', 400);
    }
    const orden = await this.obtenerPorId(idOrdenCompra);
    if (orden.estado === 'RECIBIDA') {
      throw new ErrorNegocio(
        'ORDEN_YA_RECIBIDA',
        'No se puede cancelar una orden que ya fue recibida',
        409
      );
    }
    if (orden.estado === 'CANCELADA') {
      throw new ErrorNegocio('ORDEN_YA_CANCELADA', 'La orden ya se encuentra cancelada', 409);
    }

    await this.pool.query(
      `UPDATE orden_compra SET estado = 'CANCELADA', motivo_cancelacion = ? WHERE id_orden_compra = ?`,
      [motivo.trim(), idOrdenCompra]
    );
    return this.obtenerPorId(idOrdenCompra);
  }
}
