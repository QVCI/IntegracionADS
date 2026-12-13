export const num = (v) => (v === null || v === undefined ? 0 : Number(v));
export const aCentavos = (v) => Math.round(num(v) * 100);
export const deCentavos = (c) => Math.round(c) / 100;
export const redondear2 = (v) => deCentavos(aCentavos(v));
export const redondear3 = (v) => Math.round(num(v) * 1000) / 1000;

export const importeCentavos = (cantidad, precio) => Math.round(redondear3(cantidad) * aCentavos(precio));
