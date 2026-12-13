import { aCentavos, deCentavos } from '../../shared/dinero.js';

export function distribuirReembolso({ monto, montoCreditoVenta = 0, creditoYaRevertido = 0, saldoCliente = 0 }) {
  const montoC = aCentavos(monto);
  const creditoPendienteC = Math.max(0, aCentavos(montoCreditoVenta) - aCentavos(creditoYaRevertido));
  const ajusteC = Math.max(0, Math.min(montoC, creditoPendienteC, aCentavos(saldoCliente)));
  return { ajusteCredito: deCentavos(ajusteC), reembolsoEfectivo: deCentavos(montoC - ajusteC) };
}
