const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export const dinero = (v) => moneda.format(Number(v ?? 0));
export const cantidad = (v) => Number(v).toLocaleString('es-MX', { maximumFractionDigits: 3 });
export const fechaHora = (v) => (v ? new Date(v.replace(' ', 'T')).toLocaleString('es-MX') : '');
