/**
 * Aritmética monetaria en centavos enteros para evitar errores de punto flotante.
 * MySQL DECIMAL llega como string desde mysql2; num() lo normaliza.
 */
export const num = (v) => (v === null || v === undefined ? 0 : Number(v));
export const aCentavos = (v) => Math.round(num(v) * 100);
export const deCentavos = (c) => Math.round(c) / 100;
export const redondear2 = (v) => deCentavos(aCentavos(v));
export const redondear3 = (v) => Math.round(num(v) * 1000) / 1000;

/** importe = cantidad × precio, redondeado a centavos. */
export const importeCentavos = (cantidad, precio) => Math.round(redondear3(cantidad) * aCentavos(precio));
