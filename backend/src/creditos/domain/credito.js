import { aCentavos, deCentavos } from '../../shared/dinero.js';
import { Errores } from '../../shared/errores.js';

export function creditoDisponible(cliente) {
  if (!cliente.tieneCreditoAutorizado) return 0;
  return deCentavos(Math.max(0, aCentavos(cliente.limiteCredito) - aCentavos(cliente.saldoActual)));
}

/**
 * verificarLimiteCredito(idCliente, montoVenta) del diagrama de secuencia de cobro a crédito:
 * saldoProyectado = saldo_actual + montoVenta; si excede el límite → LimiteCreditoExcedido (RN8, RN9).
 */
export function verificarLimiteCredito(cliente, monto, { ofrecerCredito = true } = {}) {
  if (!ofrecerCredito) throw Errores.creditoDeshabilitado();
  if (!cliente) throw Errores.clienteRequeridoCredito();
  if (!cliente.activo) throw Errores.clienteInactivo();
  if (!cliente.tieneCreditoAutorizado) throw Errores.clienteSinCredito();
  const saldoProyectadoC = aCentavos(cliente.saldoActual) + aCentavos(monto);
  if (saldoProyectadoC > aCentavos(cliente.limiteCredito)) {
    throw Errores.limiteCreditoExcedido(undefined, {
      saldoActual: Number(cliente.saldoActual), limiteCredito: Number(cliente.limiteCredito),
      monto: Number(monto), disponible: creditoDisponible(cliente),
    });
  }
  return { saldoAnterior: Number(cliente.saldoActual), saldoNuevo: deCentavos(saldoProyectadoC) };
}

/** RN9: un abono no puede superar el saldo pendiente. */
export function verificarAbono(cliente, monto) {
  if (!cliente.activo) throw Errores.clienteInactivo();
  const montoC = aCentavos(monto);
  if (montoC <= 0) throw Errores.validacion('El monto del abono debe ser mayor a cero');
  const saldoC = aCentavos(cliente.saldoActual);
  if (montoC > saldoC) {
    throw Errores.abonoExcedeSaldo(undefined, { saldoActual: deCentavos(saldoC), monto: deCentavos(montoC) });
  }
  return { saldoAnterior: deCentavos(saldoC), saldoNuevo: deCentavos(saldoC - montoC) };
}
