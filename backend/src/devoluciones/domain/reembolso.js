import { aCentavos, deCentavos } from '../../shared/dinero.js';

/**
 * Reparte el monto de una devolución/cancelación entre ajuste al crédito del cliente y
 * reembolso en efectivo (CONTRATOS §6.3): primero se reduce el saldo hasta lo que la venta
 * cargó a crédito y aún no se ha revertido, sin dejar saldo negativo; el resto es efectivo.
 */
export function distribuirReembolso({ monto, montoCreditoVenta = 0, creditoYaRevertido = 0, saldoCliente = 0 }) {
  const montoC = aCentavos(monto);
  const creditoPendienteC = Math.max(0, aCentavos(montoCreditoVenta) - aCentavos(creditoYaRevertido));
  const ajusteC = Math.max(0, Math.min(montoC, creditoPendienteC, aCentavos(saldoCliente)));
  return { ajusteCredito: deCentavos(ajusteC), reembolsoEfectivo: deCentavos(montoC - ajusteC) };
}
