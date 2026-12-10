export class KardexController {
  constructor(kardexService) {
    this.kardexService = kardexService;
  }

  consultar = async (req, res, next) => {
    try {
      const kardex = await this.kardexService.obtenerKardexProducto({
        idProducto: req.params.idProducto,
        idSucursal: req.query.idSucursal || req.usuario.idSucursal,
        idAlmacen: req.query.idAlmacen || null,
        desde: req.query.desde || null,
        hasta: req.query.hasta || null,
      });
      res.json({ kardex });
    } catch (e) { next(e); }
  };
}
