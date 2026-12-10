import { normalizarFormaPago } from '../../integracion/puertos.js';
import { verificarLimiteCredito } from '../../creditos/domain/credito.js';
import { validarPagos } from '../domain/cobro.js';
import { pagoVentaRepository } from '../repositorios/pagoVentaRepository.js';

/** CU5 Cobrar venta: validación de formas de pago (RN11, RN12) y registro de cada PagoVenta. */
export class PagoVentaService {
  constructor({ pool, puertos, creditoService }) {
    this.pool = pool; this.puertos = puertos; this.creditoService = creditoService;
  }

  async formasPago({ soloHabilitadas = true } = {}) {
    const formas = (await this.puertos.configuracion.listarFormasPago()).map(normalizarFormaPago).filter((f) => !f.esMixto);
    return soloHabilitadas ? formas.filter((f) => f.habilitada) : formas;
  }

  /** Valida sin persistir (lo usa el cobro antes de abrir la transacción y el modal para previsualizar). */
  async prevalidar({ total, pagos }) {
    return validarPagos({ total, pagos, formasPago: await this.formasPago({ soloHabilitadas: false }) });
  }

  /**
   * Dentro de la transacción de cobro: verifica crédito con el cliente bloqueado, registra pagos
   * y aplica el cargo a crédito. Lanza antes de escribir si algo no cuadra.
   */
  async registrarPagos(tx, { venta, cliente, resultadoPagos, idTurno, usuario, config }) {
    if (resultadoPagos.usaCredito) {
      verificarLimiteCredito(cliente, resultadoPagos.montoCredito, { ofrecerCredito: config.ofrecerCredito });
    }
    await pagoVentaRepository.insertarVarios(tx, venta.idVenta, idTurno, resultadoPagos.pagos);
    if (resultadoPagos.usaCredito) {
      await this.creditoService.cargarVentaACredito(tx, {
        cliente, monto: resultadoPagos.montoCredito, idVenta: venta.idVenta, idUsuario: usuario.idUsuario, idTurno,
      });
    }
  }
}
