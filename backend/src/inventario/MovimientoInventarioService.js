import { ErrorNegocio } from '../shared/errores.js';

export class MovimientoInventarioService {
  constructor(pool, stockService, catalogoPuerto) {
    this.pool = pool;
    this.stockService = stockService;
    this.catalogoPuerto = catalogoPuerto;
  }

  async aplicarMovimientoEnConexion(tx, {
    idSucursal,
    idAlmacen = null,
    idProducto,
    idUsuario,
    tipoMovimiento,
    naturaleza,
    cantidad,
    costoUnitario = null,
    actualizarCostoPromedio = false,
    referenciaTipo = null,
    referenciaId = null,
    folioReferencia = null,
    motivo,
    idLote = null,
  }) {
    if (!motivo || !motivo.trim()) {
      throw new ErrorNegocio('MOTIVO_REQUERIDO', 'Todo movimiento de inventario requiere motivo (RNF18)', 400);
    }
    const cant = Number(cantidad);
    if (!(cant > 0)) {
      throw new ErrorNegocio('CANTIDAD_INVALIDA', 'La cantidad del movimiento debe ser mayor a cero', 400);
    }

    const producto = await this.catalogoPuerto.obtenerProducto(idProducto);
    if (!producto) {
      throw new ErrorNegocio('PRODUCTO_NO_ENCONTRADO', `Producto ${idProducto} no encontrado`, 404);
    }
    if (!producto.usaInventario) {
      return null;
    }

    const almacen = idAlmacen
      ? { idAlmacen }
      : await this.stockService.obtenerOInicializarAlmacenPrincipal(idSucursal, tx);

    await tx.query(
      `INSERT IGNORE INTO inventario_stock
         (id_sucursal, id_almacen, id_producto, existencia, stock_minimo, costo_promedio, ultimo_costo)
       VALUES (?, ?, ?, 0, ?, ?, ?)`,
      [
        idSucursal,
        almacen.idAlmacen,
        idProducto,
        Number(producto.stockMinimo ?? 0),
        Number(producto.costo ?? 0),
        Number(producto.costo ?? 0),
      ]
    );

    const [stockRows] = await tx.query(
      `SELECT id_inventario_stock, existencia, costo_promedio, ultimo_costo
       FROM inventario_stock
       WHERE id_sucursal = ? AND id_almacen = ? AND id_producto = ?
       FOR UPDATE`,
      [idSucursal, almacen.idAlmacen, idProducto]
    );

    const stock = stockRows[0];
    const existenciaAnterior = Number(stock.existencia);
    const existenciaNueva =
      naturaleza === 'ENTRADA' ? existenciaAnterior + cant : existenciaAnterior - cant;

    if (existenciaNueva < 0) {
      throw new ErrorNegocio(
        'EXISTENCIA_INSUFICIENTE',
        `Existencia insuficiente para el producto "${producto.descripcion}" (disponible: ${existenciaAnterior}, requerido: ${cant})`,
        409,
        { idProducto, disponible: existenciaAnterior, solicitado: cant }
      );
    }

    const costoAplicado =
      costoUnitario !== null && costoUnitario !== undefined
        ? Number(costoUnitario)
        : Number(stock.costo_promedio || producto.costo || 0);

    let nuevoCostoPromedio = Number(stock.costo_promedio);
    let nuevoUltimoCosto = Number(stock.ultimo_costo);

    if (naturaleza === 'ENTRADA' && actualizarCostoPromedio && typeof costoAplicado === 'number' && costoAplicado >= 0) {
      const valorActual = existenciaAnterior * nuevoCostoPromedio;
      const valorEntrada = cant * costoAplicado;
      nuevoCostoPromedio =
        existenciaNueva > 0 ? (valorActual + valorEntrada) / existenciaNueva : costoAplicado;
      nuevoUltimoCosto = costoAplicado;
    }

    await tx.query(
      `UPDATE inventario_stock
       SET existencia = ?, costo_promedio = ?, ultimo_costo = ?
       WHERE id_inventario_stock = ?`,
      [existenciaNueva, nuevoCostoPromedio, nuevoUltimoCosto, stock.id_inventario_stock]
    );

    const costoTotal = Number((cant * costoAplicado).toFixed(4));

    const [movRes] = await tx.query(
      `INSERT INTO movimiento_inventario
         (id_sucursal, id_almacen, id_producto, id_lote, id_usuario, tipo_movimiento, naturaleza,
          cantidad, existencia_anterior, existencia_nueva, costo_unitario, costo_total,
          referencia_tipo, referencia_id, folio_referencia, motivo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idSucursal,
        almacen.idAlmacen,
        idProducto,
        idLote,
        idUsuario,
        tipoMovimiento,
        naturaleza,
        cant,
        existenciaAnterior,
        existenciaNueva,
        costoAplicado,
        costoTotal,
        referenciaTipo,
        referenciaId,
        folioReferencia,
        motivo.trim(),
      ]
    );

    return {
      idMovimiento: movRes.insertId,
      idProducto: Number(idProducto),
      existenciaAnterior,
      existenciaNueva,
      costoAplicado,
    };
  }

  async registrarSalidaVenta({ tx, idSucursal, idUsuario, idVenta, folio, lineas }) {
    const resultados = [];
    for (const linea of lineas) {
      if (!linea.idProducto) continue;
      const res = await this.aplicarMovimientoEnConexion(tx, {
        idSucursal,
        idProducto: linea.idProducto,
        idUsuario,
        tipoMovimiento: 'SALIDA_VENTA',
        naturaleza: 'SALIDA',
        cantidad: linea.cantidad,
        costoUnitario: linea.costo ?? null,
        referenciaTipo: 'VENTA',
        referenciaId: idVenta,
        folioReferencia: folio,
        motivo: `Venta cobrada folio ${folio}`,
      });
      if (res) resultados.push(res);
    }
    return resultados;
  }

  async registrarEntradaDevolucion({
    tx,
    idSucursal,
    idUsuario,
    idVenta,
    idDevolucion,
    tipo = 'DEVOLUCION',
    lineas,
  }) {
    const resultados = [];
    for (const linea of lineas) {
      if (!linea.idProducto) continue;
      const res = await this.aplicarMovimientoEnConexion(tx, {
        idSucursal,
        idProducto: linea.idProducto,
        idUsuario,
        tipoMovimiento: 'ENTRADA_DEVOLUCION',
        naturaleza: 'ENTRADA',
        cantidad: linea.cantidad,
        referenciaTipo: tipo,
        referenciaId: idDevolucion || idVenta,
        folioReferencia: `DEV-${idDevolucion || idVenta}`,
        motivo: `${tipo === 'CANCELACION' ? 'Cancelación' : 'Devolución'} de venta #${idVenta}`,
      });
      if (res) resultados.push(res);
    }
    return resultados;
  }

  async registrarAjusteOMerma({
    idSucursal,
    idAlmacen = null,
    idProducto,
    idUsuario,
    tipo,
    cantidad,
    motivo,
    costoUnitario = null,
  }) {
    if (!['INCREMENTO', 'DECREMENTO', 'MERMA'].includes(tipo)) {
      throw new ErrorNegocio('VALIDACION', 'Tipo de ajuste inválido', 400);
    }

    const naturaleza = tipo === 'INCREMENTO' ? 'ENTRADA' : 'SALIDA';
    const tipoMovimiento =
      tipo === 'INCREMENTO'
        ? 'ENTRADA_AJUSTE'
        : tipo === 'MERMA'
          ? 'SALIDA_MERMA'
          : 'SALIDA_AJUSTE';

    const tx = await this.pool.getConnection();
    try {
      await tx.beginTransaction();

      const mov = await this.aplicarMovimientoEnConexion(tx, {
        idSucursal,
        idAlmacen,
        idProducto,
        idUsuario,
        tipoMovimiento,
        naturaleza,
        cantidad,
        costoUnitario,
        referenciaTipo: 'AJUSTE_INVENTARIO',
        motivo,
      });

      if (!mov) {
        throw new ErrorNegocio(
          'PRODUCTO_SIN_INVENTARIO',
          'Este producto no tiene control de inventario activado',
          400
        );
      }

      const almacen = idAlmacen
        ? { idAlmacen }
        : await this.stockService.obtenerOInicializarAlmacenPrincipal(idSucursal, tx);

      const [ajRes] = await tx.query(
        `INSERT INTO ajuste_merma_inventario
           (id_sucursal, id_almacen, id_producto, id_usuario, id_movimiento, tipo, cantidad, motivo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [idSucursal, almacen.idAlmacen, idProducto, idUsuario, mov.idMovimiento, tipo, cantidad, motivo.trim()]
      );

      await tx.commit();
      return { idAjuste: ajRes.insertId, movimiento: mov };
    } catch (err) {
      await tx.rollback();
      throw err;
    } finally {
      tx.release();
    }
  }

  async listarMovimientos({ idSucursal, idProducto, tipoMovimiento, desde, hasta, limite = 100 } = {}) {
    const conds = [];
    const params = [];

    if (idSucursal) {
      conds.push('m.id_sucursal = ?');
      params.push(idSucursal);
    }
    if (idProducto) {
      conds.push('m.id_producto = ?');
      params.push(idProducto);
    }
    if (tipoMovimiento) {
      conds.push('m.tipo_movimiento = ?');
      params.push(tipoMovimiento);
    }
    if (desde) {
      conds.push('m.fecha_movimiento >= ?');
      params.push(desde);
    }
    if (hasta) {
      conds.push('m.fecha_movimiento <= ?');
      params.push(hasta);
    }

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const [rows] = await this.pool.query(
      `SELECT m.id_movimiento AS idMovimiento, m.id_sucursal AS idSucursal,
              m.id_almacen AS idAlmacen, a.nombre AS nombreAlmacen,
              m.id_producto AS idProducto, m.id_usuario AS idUsuario,
              m.tipo_movimiento AS tipoMovimiento, m.naturaleza,
              m.cantidad, m.existencia_anterior AS existenciaAnterior,
              m.existencia_nueva AS existenciaNueva, m.costo_unitario AS costoUnitario,
              m.costo_total AS costoTotal, m.folio_referencia AS folioReferencia,
              m.motivo, m.fecha_movimiento AS fechaMovimiento
       FROM movimiento_inventario m
       INNER JOIN almacen a ON a.id_almacen = m.id_almacen
       ${where}
       ORDER BY m.fecha_movimiento DESC, m.id_movimiento DESC
       LIMIT ?`,
      [...params, Math.min(Number(limite) || 100, 500)]
    );
    return rows;
  }
}
