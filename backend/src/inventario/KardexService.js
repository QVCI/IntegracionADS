import { ErrorNegocio } from '../shared/errores.js';

export class KardexService {
  constructor(pool, catalogoPuerto) {
    this.pool = pool;
    this.catalogoPuerto = catalogoPuerto;
  }

  async obtenerKardexProducto({ idProducto, idSucursal, idAlmacen = null, desde = null, hasta = null }) {
    if (!idProducto || !idSucursal) {
      throw new ErrorNegocio('VALIDACION', 'idProducto e idSucursal son obligatorios para Kardex', 400);
    }

    const producto = await this.catalogoPuerto.obtenerProducto(idProducto);
    if (!producto) {
      throw new ErrorNegocio('PRODUCTO_NO_ENCONTRADO', 'Producto no encontrado', 404);
    }

    const conds = ['m.id_producto = ?', 'm.id_sucursal = ?'];
    const params = [idProducto, idSucursal];

    if (idAlmacen) {
      conds.push('m.id_almacen = ?');
      params.push(idAlmacen);
    }
    if (desde) {
      conds.push('m.fecha_movimiento >= ?');
      params.push(desde);
    }
    if (hasta) {
      conds.push('m.fecha_movimiento <= ?');
      params.push(hasta);
    }

    const [movimientos] = await this.pool.query(
      `SELECT m.id_movimiento AS idMovimiento,
              m.fecha_movimiento AS fechaMovimiento,
              a.nombre AS almacen,
              m.tipo_movimiento AS tipoMovimiento,
              m.naturaleza,
              m.folio_referencia AS folioReferencia,
              m.motivo,
              m.id_usuario AS idUsuario,
              CASE WHEN m.naturaleza = 'ENTRADA' THEN m.cantidad ELSE 0 END AS entradaCantidad,
              CASE WHEN m.naturaleza = 'SALIDA' THEN m.cantidad ELSE 0 END AS salidaCantidad,
              m.existencia_anterior AS saldoAnterior,
              m.existencia_nueva AS saldoExistencia,
              m.costo_unitario AS costoUnitario,
              CASE WHEN m.naturaleza = 'ENTRADA' THEN m.costo_total ELSE 0 END AS entradaImporte,
              CASE WHEN m.naturaleza = 'SALIDA' THEN m.costo_total ELSE 0 END AS salidaImporte,
              ROUND(m.existencia_nueva * m.costo_unitario, 2) AS saldoValorizado
       FROM movimiento_inventario m
       INNER JOIN almacen a ON a.id_almacen = m.id_almacen
       WHERE ${conds.join(' AND ')}
       ORDER BY m.fecha_movimiento ASC, m.id_movimiento ASC`,
      params
    );

    const resumen = movimientos.reduce(
      (acc, row) => {
        acc.totalEntradas += Number(row.entradaCantidad);
        acc.totalSalidas += Number(row.salidaCantidad);
        acc.saldoFinal = Number(row.saldoExistencia);
        return acc;
      },
      {
        saldoInicial: movimientos.length ? Number(movimientos[0].saldoAnterior) : 0,
        totalEntradas: 0,
        totalSalidas: 0,
        saldoFinal: 0,
      }
    );

    return {
      producto: {
        idProducto: producto.idProducto,
        codigoBarras: producto.codigoBarras,
        descripcion: producto.descripcion,
      },
      idSucursal: Number(idSucursal),
      resumen,
      movimientos: movimientos.map((m) => ({
        ...m,
        entradaCantidad: Number(m.entradaCantidad),
        salidaCantidad: Number(m.salidaCantidad),
        saldoAnterior: Number(m.saldoAnterior),
        saldoExistencia: Number(m.saldoExistencia),
        costoUnitario: Number(m.costoUnitario),
        entradaImporte: Number(m.entradaImporte),
        salidaImporte: Number(m.salidaImporte),
        saldoValorizado: Number(m.saldoValorizado),
      })),
    };
  }
}
