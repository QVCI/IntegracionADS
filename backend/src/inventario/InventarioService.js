export class InventarioService {
  constructor(pool, catalogoPuerto) {
    this.pool = pool;
    this.catalogoPuerto = catalogoPuerto;
  }

  async consultarInventario({ idSucursal, idAlmacen = null, soloBajoStock = false, q = '' } = {}) {
    const conds = ['a.activo = 1'];
    const params = [];

    if (idSucursal) {
      conds.push('s.id_sucursal = ?');
      params.push(idSucursal);
    }
    if (idAlmacen) {
      conds.push('s.id_almacen = ?');
      params.push(idAlmacen);
    }
    if (soloBajoStock) {
      conds.push('s.stock_minimo > 0 AND s.existencia <= s.stock_minimo');
    }

    const [rows] = await this.pool.query(
      `SELECT s.id_inventario_stock AS idInventarioStock, s.id_sucursal AS idSucursal,
              s.id_almacen AS idAlmacen, a.nombre AS nombreAlmacen,
              s.id_producto AS idProducto, s.existencia, s.stock_minimo AS stockMinimo,
              s.stock_maximo AS stockMaximo, s.costo_promedio AS costoPromedio,
              s.ultimo_costo AS ultimoCosto, s.actualizado_en AS actualizadoEn
       FROM inventario_stock s
       INNER JOIN almacen a ON a.id_almacen = s.id_almacen
       WHERE ${conds.join(' AND ')}
       ORDER BY s.id_producto ASC`,
      params
    );

    if (!rows.length) return [];
    const productos = await this.catalogoPuerto.obtenerProductosPorIds(
      [...new Set(rows.map((r) => r.idProducto))]
    );
    const mapa = new Map(productos.map((p) => [Number(p.idProducto), p]));
    const term = q.trim().toLowerCase();

    return rows
      .filter((r) => mapa.get(Number(r.idProducto))?.activo !== false)
      .map((r) => {
        const prod = mapa.get(Number(r.idProducto)) || null;
        const existencia = Number(r.existencia);
        const stockMinimo = Number(r.stockMinimo);
        return {
          ...r,
          existencia,
          stockMinimo,
          stockMaximo: r.stockMaximo !== null ? Number(r.stockMaximo) : null,
          costoPromedio: Number(r.costoPromedio),
          ultimoCosto: Number(r.ultimoCosto),
          valorInventario: Number((existencia * Number(r.costoPromedio)).toFixed(2)),
          alertaBajoStock: prod?.usaInventario !== false && stockMinimo > 0 && existencia <= stockMinimo,
          producto: prod,
        };
      })
      .filter((item) => {
        if (!term) return true;
        const desc = item.producto?.descripcion?.toLowerCase() || '';
        const cod = item.producto?.codigoBarras?.toLowerCase() || '';
        return desc.includes(term) || cod.includes(term);
      });
  }

  async obtenerMetricasInventario({ idSucursal } = {}) {
    const params = idSucursal ? [idSucursal] : [];
    const where = idSucursal ? 'WHERE s.id_sucursal = ?' : '';

    const [rows] = await this.pool.query(
      `SELECT
         COUNT(DISTINCT s.id_producto) AS totalProductosMonitoreados,
         COALESCE(SUM(s.existencia), 0) AS unidadesTotales,
         COALESCE(SUM(s.existencia * s.costo_promedio), 0) AS valorTotalCosto,
         COALESCE(SUM(CASE WHEN s.stock_minimo > 0 AND s.existencia <= s.stock_minimo THEN 1 ELSE 0 END), 0) AS productosBajoStock,
         COALESCE(SUM(CASE WHEN s.existencia = 0 THEN 1 ELSE 0 END), 0) AS productosAgotados
       FROM inventario_stock s
       ${where}`,
      params
    );

    return {
      totalProductosMonitoreados: Number(rows[0].totalProductosMonitoreados),
      unidadesTotales: Number(rows[0].unidadesTotales),
      valorTotalCosto: Number(Number(rows[0].valorTotalCosto).toFixed(2)),
      productosBajoStock: Number(rows[0].productosBajoStock),
      productosAgotados: Number(rows[0].productosAgotados),
    };
  }
}
