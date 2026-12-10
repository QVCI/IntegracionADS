export class InventarioController {
  constructor(inventarioService, stockService) {
    this.inventarioService = inventarioService;
    this.stockService = stockService;
  }

  listar = async (req, res, next) => {
    try {
      const idSucursal = req.query.idSucursal || req.usuario.idSucursal;
      const items = await this.inventarioService.consultarInventario({
        idSucursal,
        idAlmacen: req.query.idAlmacen,
        soloBajoStock: req.query.soloBajoStock === 'true',
        q: req.query.q || '',
      });
      res.json({ inventario: items });
    } catch (e) { next(e); }
  };

  bajoStock = async (req, res, next) => {
    try {
      const idSucursal = req.query.idSucursal || req.usuario.idSucursal;
      const productos = await this.stockService.listarProductosBajoStock({ idSucursal });
      res.json({ productosBajoStock: productos });
    } catch (e) { next(e); }
  };

  metricas = async (req, res, next) => {
    try {
      const idSucursal = req.query.idSucursal || req.usuario.idSucursal;
      const metricas = await this.inventarioService.obtenerMetricasInventario({ idSucursal });
      res.json({ metricas });
    } catch (e) { next(e); }
  };

  existenciaProducto = async (req, res, next) => {
    try {
      const idSucursal = req.query.idSucursal || req.usuario.idSucursal;
      const data = await this.stockService.consultarExistencia({
        idProducto: req.params.idProducto,
        idSucursal,
      });
      res.json(data);
    } catch (e) { next(e); }
  };
}
