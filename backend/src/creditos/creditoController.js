import { esquemas } from '../shared/esquemas.js';
import { idParam, validar } from '../shared/validacion.js';

export class CreditoController {
  constructor({ creditoService }) { this.servicio = creditoService; }

  autorizar = async (req, res) => res.json(await this.servicio.autorizarCredito(req.usuario, idParam(req.params.id), validar(esquemas.autorizarCredito, req.body)));
  disponibilidad = async (req, res) => {
    const d = validar(esquemas.disponibilidadCredito, req.body);
    res.json(await this.servicio.consultarDisponibilidad(req.usuario, idParam(req.params.id), d.monto));
  };
  estadoCuenta = async (req, res) => res.json(await this.servicio.estadoCuenta(req.usuario, idParam(req.params.id), validar(esquemas.rangoFechas, req.query)));
  saldos = async (req, res) => res.json(await this.servicio.reporteSaldos(req.usuario));
}
