import { ErrorNegocio } from '../shared/errores.js';

export class RecepcionMercanciaService {
  constructor(pool, ordenCompraService, movimientoService, catalogoPuerto) {
    this.pool = pool;
    this.ordenCompraService = ordenCompraService;
    this.movimientoService = movimientoService;
    this.catalogoPuerto = catalogoPuerto;
  }

  async listarOrdenesPendientesRecepcion({ idSucursal } = {}) {
    const params = [];
    const filtro = idSucursal ? 'AND oc.id_sucursal = ?' : '';
    if (idSucursal) params.push(idSucursal);

    const [rows] = await this.pool.query(
      `SELECT oc.id_orden_compra AS idOrdenCompra, oc.folio, oc.id_sucursal AS idSucursal,
              oc.id_proveedor AS idProveedor, p.razon_social AS proveedorNombre,
              oc.estado, oc.total, oc.fecha_creacion AS fechaCreacion,
              oc.fecha_entrega_estimada AS fechaEntregaEstimada
       FROM orden_compra oc
       INNER JOIN proveedor p ON p.id_proveedor = oc.id_proveedor
       WHERE oc.estado IN ('PENDIENTE', 'ENVIADA') ${filtro}
       ORDER BY oc.fecha_creacion ASC`,
      params
    );
    return rows;
  }

  async recibirMercancia({ idOrdenCompra, idUsuarioRecibe, partidasRecibidas, notasRecepcion = null }) {
    if (!Array.isArray(partidasRecibidas) || !partidasRecibidas.length) {
      throw new ErrorNegocio('VALIDACION', 'Debe especificar las cantidades recibidas', 400);
    }

    const tx = await this.pool.getConnection();
    try {
      await tx.beginTransaction();

      const [ocRows] = await tx.query(
        `SELECT id_orden_compra, folio, id_sucursal, id_almacen_destino, id_proveedor, estado
         FROM orden_compra
         WHERE id_orden_compra = ?
         FOR UPDATE`,
        [idOrdenCompra]
      );

      if (!ocRows.length) {
        throw new ErrorNegocio('ORDEN_NO_ENCONTRADA', 'La orden de compra no existe', 404);
      }

      const orden = ocRows[0];

      if (orden.estado === 'CANCELADA') {
        throw new ErrorNegocio(
          'ORDEN_CANCELADA_NO_RECIBIBLE',
          'No se puede recibir una orden de compra cancelada (RN17)',
          409
        );
      }
      if (orden.estado === 'RECIBIDA') {
        throw new ErrorNegocio(
          'ORDEN_YA_RECIBIDA',
          'Esta orden de compra ya fue recibida previamente; no se permiten recepciones duplicadas (RN17)',
          409
        );
      }
      if (orden.estado === 'BORRADOR') {
        throw new ErrorNegocio(
          'ORDEN_EN_BORRADOR',
          'Confirme la orden a estado PENDIENTE antes de recibir mercancía',
          409
        );
      }

      const [detallesRows] = await tx.query(
        `SELECT id_detalle_oc, id_producto, cantidad_solicitada, costo_unitario
         FROM detalle_orden_compra
         WHERE id_orden_compra = ?
         FOR UPDATE`,
        [idOrdenCompra]
      );
      const mapaDetalles = new Map(detallesRows.map((d) => [Number(d.id_producto), d]));

      for (const partida of partidasRecibidas) {
        const idProducto = Number(partida.idProducto);
        const det = mapaDetalles.get(idProducto);
        if (!det) {
          throw new ErrorNegocio(
            'PRODUCTO_NO_EN_ORDEN',
            `El producto ${idProducto} no pertenece a la orden ${orden.folio}`,
            400
          );
        }

        const cantRecibida = Number(partida.cantidadRecibida);
        if (cantRecibida < 0) {
          throw new ErrorNegocio('CANTIDAD_INVALIDA', 'La cantidad recibida no puede ser negativa', 400);
        }

        const costoReal =
          partida.costoUnitarioReal !== undefined && partida.costoUnitarioReal !== null
            ? Number(partida.costoUnitarioReal)
            : Number(det.costo_unitario);

        if (costoReal < 0) {
          throw new ErrorNegocio('VALIDACION', 'El costo real no puede ser negativo', 400);
        }

        await tx.query(
          `UPDATE detalle_orden_compra
           SET cantidad_recibida = ?, costo_unitario = ?
           WHERE id_detalle_oc = ?`,
          [cantRecibida, costoReal, det.id_detalle_oc]
        );

        if (cantRecibida > 0) {
          await this.movimientoService.aplicarMovimientoEnConexion(tx, {
            idSucursal: orden.id_sucursal,
            idAlmacen: orden.id_almacen_destino,
            idProducto,
            idUsuario: idUsuarioRecibe,
            tipoMovimiento: 'ENTRADA_COMPRA',
            naturaleza: 'ENTRADA',
            cantidad: cantRecibida,
            costoUnitario: costoReal,
            actualizarCostoPromedio: true,
            referenciaTipo: 'ORDEN_COMPRA',
            referenciaId: orden.id_orden_compra,
            folioReferencia: orden.folio,
            motivo: `Recepción de orden de compra ${orden.folio}`,
          });

          await tx.query(
            `UPDATE producto_proveedor
             SET ultimo_costo = ?, fecha_ultima_compra = NOW()
             WHERE id_proveedor = ? AND id_producto = ?`,
            [costoReal, orden.id_proveedor, idProducto]
          );

          await this.catalogoPuerto.actualizarCostoProducto({
            tx,
            idProducto,
            nuevoCosto: costoReal,
            idUsuario: idUsuarioRecibe,
          });
        }
      }

      await tx.query(
        `UPDATE orden_compra
         SET estado = 'RECIBIDA',
             id_usuario_recibe = ?,
             fecha_recepcion = NOW(),
             notas = COALESCE(CONCAT(IFNULL(notas, ''), IF(notas IS NULL OR notas = '', '', ' | '), ?), notas)
         WHERE id_orden_compra = ?`,
        [idUsuarioRecibe, notasRecepcion?.trim() || null, idOrdenCompra]
      );

      await tx.commit();
      return this.ordenCompraService.obtenerPorId(idOrdenCompra);
    } catch (err) {
      await tx.rollback();
      throw err;
    } finally {
      tx.release();
    }
  }
}
