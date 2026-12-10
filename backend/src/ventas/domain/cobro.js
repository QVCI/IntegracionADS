import { aCentavos, deCentavos } from '../../shared/dinero.js';
import { Errores } from '../../shared/errores.js';

const REQUIEREN_REFERENCIA = new Set(['TARJETA', 'TRANSFERENCIA']);

/**
 * Valida y normaliza los pagos de un cobro (CU5; RN11, RN12; restricción "no registrar ventas
 * parcialmente cobradas").
 * @param {object} p
 * @param {number} p.total                Total de la venta calculado por el servidor.
 * @param {Array}  p.pagos                [{ idFormaPago, monto, referencia }] — monto = lo entregado.
 * @param {Array}  p.formasPago           Formas normalizadas del agente 1.
 * @returns {{ pagos: Array, cambio: number, montoCredito: number, usaCredito: boolean }}
 */
export function validarPagos({ total, pagos, formasPago }) {
  if (!Array.isArray(pagos) || pagos.length === 0) throw Errores.validacion('Indique al menos una forma de pago');
  const totalC = aCentavos(total);
  if (totalC <= 0) throw Errores.ticketVacio();

  const porId = new Map(formasPago.map((f) => [f.idFormaPago, f]));
  const normalizados = pagos.map((p, i) => {
    const forma = porId.get(Number(p.idFormaPago));
    if (!forma || forma.esMixto) throw Errores.formaPagoInvalida(`Forma de pago inválida en el pago ${i + 1}`, { idFormaPago: p.idFormaPago });
    if (!forma.habilitada) throw Errores.formaPagoDeshabilitada(`La forma de pago ${forma.nombre} no está habilitada`, { idFormaPago: forma.idFormaPago });
    const recibidoC = aCentavos(p.monto);
    if (!(recibidoC > 0)) throw Errores.validacion(`El monto del pago ${i + 1} debe ser mayor a cero`);
    const referencia = p.referencia ? String(p.referencia).trim() : null;
    if (REQUIEREN_REFERENCIA.has(forma.tipo) && !referencia) {
      throw Errores.referenciaRequerida(`Capture la referencia del pago con ${forma.nombre}`, { idFormaPago: forma.idFormaPago });
    }
    return { forma, recibidoC, referencia };
  });

  const credito = normalizados.filter((p) => p.forma.tipo === 'CREDITO');
  if (credito.length > 1) throw Errores.validacion('Solo puede haber un pago a crédito por venta');

  const efectivoC = normalizados.filter((p) => p.forma.tipo === 'EFECTIVO').reduce((s, p) => s + p.recibidoC, 0);
  const noEfectivoC = normalizados.reduce((s, p) => s + p.recibidoC, 0) - efectivoC;
  if (noEfectivoC > totalC) throw Errores.pagoExcedeTotal(undefined, { total, noEfectivo: deCentavos(noEfectivoC) });

  const recibidoTotalC = efectivoC + noEfectivoC;
  if (recibidoTotalC < totalC) {
    throw Errores.pagoInsuficiente(undefined, { total, pagado: deCentavos(recibidoTotalC), faltante: deCentavos(totalC - recibidoTotalC) });
  }

  // El cambio sale del efectivo: se descuenta empezando por el último pago en efectivo.
  let cambioPendienteC = recibidoTotalC - totalC;
  const cambioTotalC = cambioPendienteC;
  const resultado = normalizados.map((p) => ({ ...p, aplicadoC: p.recibidoC, cambioC: 0 }));
  for (let i = resultado.length - 1; i >= 0 && cambioPendienteC > 0; i -= 1) {
    const p = resultado[i];
    if (p.forma.tipo !== 'EFECTIVO') continue;
    const usar = Math.min(cambioPendienteC, p.recibidoC);
    p.aplicadoC -= usar; p.cambioC += usar; cambioPendienteC -= usar;
  }
  if (resultado.some((p) => p.aplicadoC <= 0)) {
    throw Errores.pagoExcedeTotal('Hay un pago en efectivo que no se necesita para cubrir el total');
  }

  const pagosFinales = resultado.map((p) => ({
    idFormaPago: p.forma.idFormaPago,
    formaPagoNombre: p.forma.nombre,
    tipo: p.forma.tipo,
    monto: deCentavos(p.aplicadoC),
    montoRecibido: deCentavos(p.recibidoC),
    cambio: deCentavos(p.cambioC),
    comision: p.forma.comisionPct > 0 ? deCentavos(Math.round((p.aplicadoC * p.forma.comisionPct) / 100)) : 0,
    referencia: p.referencia,
  }));
  const montoCredito = pagosFinales.filter((p) => p.tipo === 'CREDITO').reduce((s, p) => s + aCentavos(p.monto), 0);
  return { pagos: pagosFinales, cambio: deCentavos(cambioTotalC), montoCredito: deCentavos(montoCredito), usaCredito: credito.length > 0 };
}
