import { ErrorNegocio } from '../shared/errores.js';

export class StockService {
  constructor(pool, catalogoPuerto) {
    this.pool = pool;
    this.catalogoPuerto = catalogoPuerto;
  }

  async obtenerOInicializarAlmacenPrincipal(idSucursal, conn = this.pool) {
    const [rows] = await conn.query(
      `SELECT id_almacen AS idAlmacen, nombre FROM almacen
       WHERE id_sucursal = ? AND activo = 1
       ORDER BY es_principal DESC, id_almacen ASC LIMIT 1`,
      [idSucursal]
    );
    if (rows.length) return rows[0];

    const [ins] = await conn.query(
      `INSERT INTO almacen (id_sucursal, codigo, nombre, es_principal, activo)
       VALUES (?, 'ALM-PRIN', 'Almacén Principal', 1, 1)`,
      [idSucursal]
    );
    return { idAlmacen: ins.insertId, nombre: 'Almacén Principal' };
  }

  async consultarExistencia({ idProducto, idSucursal }) {
    const producto = await this.catalogoPuerto.obtenerProducto(idProducto);
    if (!producto) {
      throw new ErrorNegocio('PRODUCTO_NO_ENCONTRADO', 'Producto no encontrado', 404);
    }

    if (!producto.usaInventario) {
      return {
        idProducto: Number(idProducto),
        idSucursal: Number(idSucursal),
        controlaInventario: false,
        existencia: null,
        stockMinimo: 0,
        alertaBajoStock: false,
      };
    }

    const [rows] = await this.pool.query(
      `SELECT COALESCE(SUM(existencia), 0) AS existencia,
              COALESCE(MAX(stock_minimo), ?) AS stockMinimo
       FROM inventario_stock
       WHERE id_producto = ? AND id_sucursal = ?`,
      [Number(producto.stockMinimo ?? 0), idProducto, idSucursal]
    );

    const existencia = Number(rows[0].existencia);
    const stockMinimo = Number(rows[0].stockMinimo);
    const alertaBajoStock = stockMinimo > 0 && existencia <= stockMinimo;

    return {
      idProducto: Number(idProducto),
      idSucursal: Number(idSucursal),
      controlaInventario: true,
      existencia,
      stockMinimo,
      alertaBajoStock,
    };
  }

  async validarDisponibilidad({ idSucursal, lineas }) {
    if (!Array.isArray(lineas) || !lineas.length) return { disponible: true };

    const requeridoPorProducto = new Map();
    for (const l of lineas) {
      if (!l.idProducto) continue;
      const actual = requeridoPorProducto.get(Number(l.idProducto)) || 0;
      requeridoPorProducto.set(Number(l.idProducto), actual + Number(l.cantidad));
    }

    for (const [idProducto, cantidadRequerida] of requeridoPorProducto.entries()) {
      const info = await this.consultarExistencia({ idProducto, idSucursal });
      if (!info.controlaInventario) continue;

      if (info.existencia < cantidadRequerida) {
        throw new ErrorNegocio(
          'EXISTENCIA_INSUFICIENTE',
          `Existencia insuficiente para el producto ${idProducto} (disponible: ${info.existencia}, solicitado: ${cantidadRequerida})`,
          409,
          { idProducto, disponible: info.existencia, solicitado: cantidadRequerida }
        );
      }
    }
    return { disponible: true };
  }

  async listarProductosBajoStock({ idSucursal } = {}) {
    const params = [];
    let filtroSucursal = '';
    if (idSucursal) {
      filtroSucursal = 'AND s.id_sucursal = ?';
      params.push(idSucursal);
    }

    const [rows] = await this.pool.query(
      `SELECT s.id_sucursal AS idSucursal, s.id_almacen AS idAlmacen, a.nombre AS nombreAlmacen,
              s.id_producto AS idProducto, s.existencia, s.stock_minimo AS stockMinimo,
              s.stock_maximo AS stockMaximo, s.ultimo_costo AS ultimoCosto
       FROM inventario_stock s
       INNER JOIN almacen a ON a.id_almacen = s.id_almacen
       WHERE a.activo = 1 AND s.stock_minimo > 0 AND s.existencia <= s.stock_minimo ${filtroSucursal}
       ORDER BY (s.stock_minimo - s.existencia) DESC`,
      params
    );

    if (!rows.length) return [];
    const productos = await this.catalogoPuerto.obtenerProductosPorIds(
      [...new Set(rows.map((r) => r.idProducto))]
    );
    const mapa = new Map(productos.map((p) => [Number(p.idProducto), p]));

    return rows
      .filter((r) => mapa.get(Number(r.idProducto))?.usaInventario !== false && mapa.get(Number(r.idProducto))?.activo !== false)
      .map((r) => ({
        ...r,
        existencia: Number(r.existencia),
        stockMinimo: Number(r.stockMinimo),
        deficit: Number((Number(r.stockMinimo) - Number(r.existencia)).toFixed(4)),
        producto: mapa.get(Number(r.idProducto)) || null,
      }));
  }
}
