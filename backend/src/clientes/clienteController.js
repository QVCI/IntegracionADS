import { esquemas } from '../shared/esquemas.js';
import { idParam, validar } from '../shared/validacion.js';

export class ClienteController {
  constructor({ clienteService }) { this.servicio = clienteService; }

  listar = async (req, res) => res.json({ clientes: await this.servicio.listar(req.usuario, validar(esquemas.filtrosClientes, req.query)) });
  obtener = async (req, res) => res.json(await this.servicio.obtener(req.usuario, idParam(req.params.id)));
  registrar = async (req, res) => res.status(201).json(await this.servicio.registrar(req.usuario, validar(esquemas.cliente, req.body)));
  actualizar = async (req, res) => res.json(await this.servicio.actualizar(req.usuario, idParam(req.params.id), validar(esquemas.cliente.partial(), req.body)));
  darDeBaja = async (req, res) => res.json(await this.servicio.darDeBaja(req.usuario, idParam(req.params.id)));
}
