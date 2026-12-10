import { esquemas } from '../shared/esquemas.js';
import { idParam, validar } from '../shared/validacion.js';

/** VentaController: tickets, artículos, cobro, consulta de productos y historial (CU4, CU5). */
export class VentaController {
  constructor({ ventaService, detalleVentaService, pagoVentaService }) {
    this.ventas = ventaService; this.detalles = detalleVentaService; this.pagos = pagoVentaService;
  }

  listarTickets = async (req, res) => res.json({ tickets: await this.ventas.listarTickets(req.usuario) });

  crearTicket = async (req, res) => {
    const d = validar(esquemas.crearTicket, req.body);
    res.status(201).json(await this.ventas.crearTicket(req.usuario, d));
  };

  obtenerTicket = async (req, res) => res.json(await this.ventas.obtenerTicket(req.usuario, idParam(req.params.id)));

  actualizarTicket = async (req, res) => {
    const d = validar(esquemas.actualizarTicket, req.body);
    res.json(await this.ventas.actualizarTicket(req.usuario, idParam(req.params.id), d));
  };

  descartarTicket = async (req, res) => res.json({ tickets: await this.ventas.descartarTicket(req.usuario, idParam(req.params.id)) });

  agregarArticulo = async (req, res) => {
    const d = validar(esquemas.agregarArticulo, req.body);
    const id = idParam(req.params.id);
    await this.detalles.agregarArticulo(req.usuario, id, d);
    res.status(201).json(await this.ventas.obtenerTicket(req.usuario, id));
  };

  modificarCantidad = async (req, res) => {
    const d = validar(esquemas.modificarCantidad, req.body);
    const id = idParam(req.params.id);
    await this.detalles.modificarCantidad(req.usuario, id, idParam(req.params.idDetalle, 'idDetalle'), d.cantidad);
    res.json(await this.ventas.obtenerTicket(req.usuario, id));
  };

  eliminarArticulo = async (req, res) => {
    const id = idParam(req.params.id);
    await this.detalles.eliminarArticulo(req.usuario, id, idParam(req.params.idDetalle, 'idDetalle'));
    res.json(await this.ventas.obtenerTicket(req.usuario, id));
  };

  prevalidarCobro = async (req, res) => {
    const d = validar(esquemas.prevalidarCobro, req.body);
    const ticket = await this.ventas.obtenerTicket(req.usuario, idParam(req.params.id));
    res.json({ total: ticket.total, ...(await this.pagos.prevalidar({ total: ticket.total, pagos: d.pagos })) });
  };

  cobrar = async (req, res) => {
    const d = validar(esquemas.cobrar, req.body);
    res.status(201).json(await this.ventas.cobrar(req.usuario, idParam(req.params.id), d));
  };

  buscarProductos = async (req, res) => res.json({ productos: await this.ventas.buscarProductos(req.usuario, req.query.q) });

  consultarProducto = async (req, res) => {
    const clave = String(req.params.clave);
    const porId = /^id:\d+$/.test(clave);
    res.json(await this.ventas.consultarProducto(req.usuario, porId ? { idProducto: Number(clave.slice(3)) } : { codigoBarras: clave }));
  };

  formasPago = async (req, res) => res.json({ formasPago: await this.pagos.formasPago() });

  listarVentas = async (req, res) => res.json(await this.ventas.listarVentas(req.usuario, validar(esquemas.filtrosVentas, req.query)));

  obtenerVenta = async (req, res) => res.json(await this.ventas.obtenerVenta(req.usuario, idParam(req.params.id)));
}
