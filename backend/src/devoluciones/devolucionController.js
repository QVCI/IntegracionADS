import { esquemas } from '../shared/esquemas.js';
import { idParam, validar } from '../shared/validacion.js';

export class DevolucionController {
  constructor({ devolucionService }) { this.servicio = devolucionService; }

  cancelar = async (req, res) => {
    const d = validar(esquemas.cancelacion, req.body);
    res.status(201).json(await this.servicio.cancelarVenta(req.usuario, idParam(req.params.id), d));
  };

  devolver = async (req, res) => {
    const d = validar(esquemas.devolucion, req.body);
    res.status(201).json(await this.servicio.registrarDevolucion(req.usuario, idParam(req.params.id), d));
  };

  listar = async (req, res) => res.json({ devoluciones: await this.servicio.listarPorVenta(req.usuario, idParam(req.params.id)) });
}
