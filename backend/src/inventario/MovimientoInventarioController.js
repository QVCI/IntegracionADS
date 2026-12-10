export class MovimientoInventarioController {
  constructor(movimientoService) {
    this.movimientoService = movimientoService;
  }

  listar = async (req, res, next) => {
    try {
      const movimientos = await this.movimientoService.listarMovimientos({
        idSucursal: req.query.idSucursal || req.usuario.idSucursal,
        idProducto: req.query.idProducto,
        tipoMovimiento: req.query.tipoMovimiento,
        desde: req.query.desde,
        hasta: req.query.hasta,
        limite: req.query.limite,
      });
      res.json({ movimientos });
    } catch (e) { next(e); }
  };

  registrarAjuste = async (req, res, next) => {
    try {
      const resultado = await this.movimientoService.registrarAjusteOMerma({
        idSucursal: req.body.idSucursal || req.usuario.idSucursal,
        idAlmacen: req.body.idAlmacen || null,
        idProducto: req.body.idProducto,
        idUsuario: req.usuario.idUsuario,
        tipo: req.body.tipo,
        cantidad: req.body.cantidad,
        motivo: req.body.motivo,
        costoUnitario: req.body.costoUnitario ?? null,
      });
      res.status(201).json(resultado);
    } catch (e) { next(e); }
  };
}
