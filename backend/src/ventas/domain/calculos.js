import { aCentavos, deCentavos, importeCentavos, redondear3 } from '../../shared/dinero.js';
import { Errores } from '../../shared/errores.js';

/** Precio aplicable según el tipo de precio del ticket. Sin precio de mayoreo se usa el normal. */
export function precioAplicable(producto, tipoPrecio) {
  if (tipoPrecio === 'MAYOREO' && Number(producto.precioMayoreo) > 0) return Number(producto.precioMayoreo);
  return Number(producto.precioVenta);
}

/** UNIDAD y PAQUETE se venden en enteros; GRANEL admite hasta 3 decimales. */
export function validarCantidad(cantidad, tipoVenta = 'UNIDAD') {
  const c = Number(cantidad);
  if (!Number.isFinite(c) || c <= 0) throw Errores.cantidadInvalida('La cantidad debe ser mayor a cero');
  if (c > 99999) throw Errores.cantidadInvalida('La cantidad es demasiado grande');
  if (tipoVenta !== 'GRANEL' && !Number.isInteger(c)) {
    throw Errores.cantidadInvalida('Este producto se vende por unidad; la cantidad debe ser entera');
  }
  if (redondear3(c) !== c) throw Errores.cantidadInvalida('La cantidad admite máximo 3 decimales');
  return c;
}

/** Calcula importe del renglón (DetalleVenta.importe = cantidad × precioUnitario). */
export function calcularRenglon({ cantidad, precioUnitario }) {
  return deCentavos(importeCentavos(cantidad, precioUnitario));
}

/**
 * Totales de la venta. Los precios incluyen IVA (configuracion.precios_incluyen_iva = TRUE):
 * base = importe / (1 + iva), impuestos = total − base, ganancia = base − cantidad × costo.
 */
export function calcularTotales(renglones) {
  let total = 0; let subtotal = 0; let ganancia = 0;
  for (const r of renglones) {
    const imp = aCentavos(r.importe);
    const base = Math.round(imp / (1 + Number(r.tasaIva ?? 0) / 100));
    total += imp;
    subtotal += base;
    ganancia += base - importeCentavos(r.cantidad, r.costoUnitario ?? 0);
  }
  return { total: deCentavos(total), subtotal: deCentavos(subtotal), impuestos: deCentavos(total - subtotal), ganancia: deCentavos(ganancia) };
}
