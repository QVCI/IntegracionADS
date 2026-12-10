export class OrdenCompraController {
  constructor(ordenCompraService) {
    this.ordenCompraService = ordenCompraService;
  }

  listar = async (req, res, next) => {
    try {
      const ordenes = await this.ordenCompraService.listar({
        idSucursal: req.query.idSucursal || req.usuario.idSucursal,
        idProveedor: req.query.idProveedor,
        estado: req.query.estado,
        desde: req.query.desde,
        hasta: req.query.hasta,
      });
      res.json({ ordenes });
    } catch (e) { next(e); }
  };

  obtener = async (req, res, next) => {
    try {
      const orden = await this.ordenCompraService.obtenerPorId(req.params.id);
      res.json({ orden });
    } catch (e) { next(e); }
  };

  crear = async (req, res, next) => {
    try {
      const orden = await this.ordenCompraService.crearOrden({
        idSucursal: req.body.idSucursal || req.usuario.idSucursal,
        idAlmacenDestino: req.body.idAlmacenDestino || null,
        idProveedor: req.body.idProveedor,
        idUsuarioCrea: req.usuario.idUsuario,
        items: req.body.items,
        notas: req.body.notas,
        fechaEntregaEstimada: req.body.fechaEntregaEstimada,
        idRecomendacionIa: req.body.idRecomendacionIa || null,
        estadoInicial: req.body.estadoInicial || 'PENDIENTE',
      });
      res.status(201).json({ orden });
    } catch (e) { next(e); }
  };

  enviar = async (req, res, next) => {
    try {
      const orden = await this.ordenCompraService.marcarComoEnviada(req.params.id);
      res.json({ orden });
    } catch (e) { next(e); }
  };

  cancelar = async (req, res, next) => {
    try {
      const orden = await this.ordenCompraService.cancelarOrden(req.params.id, req.body.motivo);
      res.json({ orden });
    } catch (e) { next(e); }
  };
}
