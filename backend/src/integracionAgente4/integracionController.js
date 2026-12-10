import { esquemas } from '../shared/esquemas.js';
import { idParam, validar } from '../shared/validacion.js';

export class IntegracionController {
  constructor({ integracionAgente4Service }) { this.servicio = integracionAgente4Service; }

  ventas = async (req, res) => res.json({ ventas: await this.servicio.listarVentas(validar(esquemas.filtrosIntegracion, req.query)) });
  movimientosTurno = async (req, res) => res.json({ movimientos: await this.servicio.movimientosTurno(idParam(req.params.idTurno, 'idTurno')) });
  resumenTurno = async (req, res) => res.json(await this.servicio.resumenTurno(idParam(req.params.idTurno, 'idTurno')));
}
