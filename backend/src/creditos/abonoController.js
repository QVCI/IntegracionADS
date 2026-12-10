import { esquemas } from '../shared/esquemas.js';
import { idParam, validar } from '../shared/validacion.js';

export class AbonoController {
  constructor({ abonoService }) { this.servicio = abonoService; }

  registrar = async (req, res) => res.status(201).json(await this.servicio.registrar(req.usuario, validar(esquemas.abono, req.body)));
  listar = async (req, res) => res.json({ abonos: await this.servicio.listar(req.usuario, validar(esquemas.filtrosAbonos, req.query)) });
  obtener = async (req, res) => res.json(await this.servicio.obtener(req.usuario, idParam(req.params.id)));
}
