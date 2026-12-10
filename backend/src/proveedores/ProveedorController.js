export class ProveedorController {
  constructor(proveedorService, productoProveedorService) {
    this.proveedorService = proveedorService;
    this.productoProveedorService = productoProveedorService;
  }

  listar = async (req, res, next) => {
    try {
      const data = await this.proveedorService.listar({
        q: req.query.q,
        incluirInactivos: req.query.incluirInactivos === 'true',
      });
      res.json({ proveedores: data });
    } catch (e) { next(e); }
  };

  obtener = async (req, res, next) => {
    try {
      const proveedor = await this.proveedorService.obtenerPorId(req.params.id);
      const productos = await this.productoProveedorService.listarPorProveedor(req.params.id);
      res.json({ proveedor, productos });
    } catch (e) { next(e); }
  };

  crear = async (req, res, next) => {
    try {
      const proveedor = await this.proveedorService.crear(req.body);
      res.status(201).json({ proveedor });
    } catch (e) { next(e); }
  };

  actualizar = async (req, res, next) => {
    try {
      const proveedor = await this.proveedorService.actualizar(req.params.id, req.body);
      res.json({ proveedor });
    } catch (e) { next(e); }
  };

  darDeBaja = async (req, res, next) => {
    try {
      const resultado = await this.proveedorService.darDeBaja(req.params.id);
      res.json(resultado);
    } catch (e) { next(e); }
  };

  asociarProducto = async (req, res, next) => {
    try {
      const asociacion = await this.productoProveedorService.asociarProducto({
        idProveedor: req.params.id,
        ...req.body,
      });
      res.status(201).json({ asociacion });
    } catch (e) { next(e); }
  };

  historialCompras = async (req, res, next) => {
    try {
      const ordenes = await this.proveedorService.historialCompras(req.params.id);
      res.json({ ordenes });
    } catch (e) { next(e); }
  };
}
