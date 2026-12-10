import { Errores } from '../shared/errores.js';
import { PERMISOS, verificarPermiso } from '../shared/permisos.js';
import { conTransaccion } from '../shared/transaccion.js';
import { aCentavos, deCentavos } from '../shared/dinero.js';
import { normalizarFormaPago, publicarSeguro } from '../integracion/puertos.js';
import { clienteRepository } from '../clientes/clienteRepository.js';
import { verificarAbono } from './domain/credito.js';
import { abonoRepository } from './abonoRepository.js';
import { movimientoCreditoRepository } from './movimientoCreditoRepository.js';

/** CU8 Registrar abono (RN9, RN11). Equivalente transaccional de sp_registrarAbono de abarrotec_v5.sql. */
export class AbonoService {
  constructor({ pool, puertos, logger = console }) { this.pool = pool; this.puertos = puertos; this.logger = logger; }

  async registrar(usuario, { idCliente, monto, idFormaPago, montoRecibido, referencia }) {
    verificarPermiso(this.puertos, usuario, PERMISOS.CLIENTES);
    const forma = (await this.puertos.configuracion.listarFormasPago()).map(normalizarFormaPago)
      .find((f) => f.idFormaPago === Number(idFormaPago));
    if (!forma || forma.esMixto || forma.tipo === 'CREDITO') throw Errores.formaPagoInvalida('Un abono no puede pagarse a crédito ni con forma mixta');
    if (!forma.habilitada) throw Errores.formaPagoDeshabilitada(`La forma de pago ${forma.nombre} no está habilitada`);
    if ((forma.tipo === 'TARJETA' || forma.tipo === 'TRANSFERENCIA') && !referencia) throw Errores.referenciaRequerida();

    const montoC = aCentavos(monto);
    const recibidoC = aCentavos(montoRecibido ?? monto);
    if (recibidoC < montoC) throw Errores.pagoInsuficiente('El importe recibido es menor al abono');
    if (recibidoC > montoC && forma.tipo !== 'EFECTIVO') throw Errores.pagoExcedeTotal();

    const turno = await this.puertos.turnos.obtenerTurnoAbierto({
      idUsuario: usuario.idUsuario, idCaja: usuario.idCaja, idSucursal: usuario.idSucursal,
    });
    if (!turno) throw Errores.turnoNoAbierto();

    const idAbono = await conTransaccion(this.pool, async (tx) => {
      const cliente = await clienteRepository.obtener(tx, idCliente, { bloquear: true });
      if (!cliente) throw Errores.clienteNoEncontrado();
      const { saldoAnterior, saldoNuevo } = verificarAbono(cliente, deCentavos(montoC));
      const id = await abonoRepository.insertar(tx, {
        idCliente, idSucursal: usuario.idSucursal, idTurno: turno.idTurno, idUsuario: usuario.idUsuario,
        idCaja: usuario.idCaja, idFormaPago: forma.idFormaPago, formaPagoNombre: forma.nombre, tipoFormaPago: forma.tipo,
        monto: deCentavos(montoC), montoRecibido: deCentavos(recibidoC), cambio: deCentavos(recibidoC - montoC),
        referencia: referencia ?? null, saldoAnterior, saldoNuevo,
      });
      await clienteRepository.actualizarSaldo(tx, idCliente, saldoNuevo, { esAbono: true });
      await movimientoCreditoRepository.insertar(tx, {
        idCliente, tipo: 'ABONO', abono: deCentavos(montoC), saldoAnterior, saldoNuevo, idAbono: id,
        idUsuario: usuario.idUsuario, idTurno: turno.idTurno,
      });
      return id;
    });
    const abono = await abonoRepository.obtener(this.pool, idAbono);
    await publicarSeguro(this.puertos, 'abono.registrado', { idAbono, idCliente, idTurno: abono.idTurno, monto: abono.monto }, this.logger);
    return abono;
  }

  async obtener(usuario, idAbono) {
    const a = await abonoRepository.obtener(this.pool, idAbono);
    if (!a) throw Errores.noEncontrado('Abono no encontrado');
    return a;
  }

  async listar(usuario, filtros) { return abonoRepository.listar(this.pool, filtros); }
}
