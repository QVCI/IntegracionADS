export class RecepcionController {
  constructor(recepcionService) {
    this.recepcionService = recepcionService;
  }

  listarPendientes = async (req, res, next) => {
    try {
      const ordenes = await this.recepcionService.listarOrdenesPendientesRecepcion({
        idSucursal: req.query.idSucursal || req.usuario.idSucursal,
      });
      res.json({ ordenesPendientes: ordenes });
    } catch (e) { next(e); }
  };

  recibir = async (req, res, next) => {
    try {
      const orden = await this.recepcionService.recibirMercancia({
        idOrdenCompra: req.params.idOrdenCompra,
        idUsuarioRecibe: req.usuario.idUsuario,
        partidasRecibidas: req.body.partidasRecibidas,
        notasRecepcion: req.body.notasRecepcion,
      });
      res.json({ orden });
    } catch (e) { next(e); }
  };
}
